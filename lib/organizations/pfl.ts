import { Event, type Fight, type FightCardSection, type Fighter, Organizer } from "@/types/event";
import * as cheerio from "cheerio";
import { parseEventDate } from "../date";
import { MAIN_CARD, PRELIMS, fetchCardPage, fetchEventList, flagCountry, validDate, webUrl } from "./fight-card-source";

const PFL_URL = "https://pflmma.com/events";

export async function getPflEvents() {
  const $ = cheerio.load(await fetchEventList(PFL_URL));
  return { upcoming: parseFights($, false), past: parseFights($, true) };
}

export async function getPflFightCard(url: string): Promise<FightCardSection[]> {
  const response = await fetchCardPage(url);
  const html = await response.text();
  const fallback = parsePflStructuredCard(cheerio.load(html), url);
  const eventTag = html.match(/\bvar event_tag = ['"]([\w-]+)['"]/)?.[1];
  const token = html.match(/['"]X-CSRF-TOKEN['"]\s*:\s*['"]([^'"]+)['"]/i)?.[1];
  const cookies = response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ");
  if (!eventTag || !token || !cookies) return fallback;

  try {
    const origin = new URL(url).origin;
    const fragment = await fetchCardPage(`${origin}/ajax/get_fight_card_component`, {
      method: "POST",
      headers: {
        Cookie: cookies,
        Origin: origin,
        Referer: url,
        "X-CSRF-TOKEN": token,
        "X-Requested-With": "XMLHttpRequest",
      },
      body: new URLSearchParams({ event_tag: eventTag, is_mobile: "0" }),
    });
    const sections = parsePflCardFragment(cheerio.load(await fragment.text()), url);
    const structuredFights = fallback.flatMap(({ fights }) => fights);
    return sections.length ? sections.map((section) => ({
      ...section,
      date: fallback.find(({ title }) => title === section.title)?.date,
      fights: section.fights.map((fight) => {
        const matched = structuredFights.find((candidate) =>
          fighterPair(candidate) === fighterPair(fight));
        if (!matched?.result) return fight;

        const { winner, ...result } = matched.result;
        const winningName = winner === "red" ? matched.redCorner.name
          : winner === "blue" ? matched.blueCorner.name : undefined;
        return {
          ...fight,
          result: {
            ...fight.result,
            ...result,
            winner: winningName
              ? normalizeName(winningName) === normalizeName(fight.redCorner.name) ? "red" : "blue"
              : fight.result?.winner,
          },
        };
      }),
    })) : fallback;
  } catch (error) {
    if (fallback.length) return fallback;
    throw error;
  }
}

function normalizeName(name: string) {
  return name.normalize("NFD").toLowerCase().replace(/[^\p{L}]/gu, "");
}

function fighterPair({ redCorner, blueCorner }: Fight) {
  return [normalizeName(redCorner.name), normalizeName(blueCorner.name)].sort().join("/");
}

function parsePflCardFragment($: cheerio.CheerioAPI, url: string): FightCardSection[] {
  const main = $("#main-tab");
  const prelims = $("#prelim-tab");
  const groups = [
    { title: MAIN_CARD, heading: main, rows: main.nextUntil("#prelim-tab", ".matchupRow") },
    { title: PRELIMS, heading: prelims, rows: prelims.nextAll(".matchupRow") },
  ];

  return groups.flatMap(({ title, heading, rows }) => {
    const fights = rows.toArray().flatMap((element, order) => {
      const row = $(element);
      const expanded = row.find('[id^="fightCardModal"]').first();
      const collapsed = row.find('[id^="fightCardRow"]').first();
      const names = (expanded.length ? expanded : collapsed).find("h4").slice(0, 2);
      const images = expanded.find('img[alt="Fighter Bodyshot"]');
      const headshots = collapsed.find("img.fightcard-headshot");
      const flags = collapsed.find("img.fighter-country-flag");
      const countries = expanded.find(".fightcard-stats-flag").next("h6");
      const corners = names.map((index, nameElement) => {
        const name = $(nameElement).clone();
        name.find("br").replaceWith(" ");
        const flag = webUrl(flags.eq(index).attr("src"), url);
        return {
          name: name.text().replace(/\s+/g, " ").trim(),
          url: webUrl($(nameElement).next('a[href*="/fighter/"]').attr("href"), url),
          imageUrl: webUrl(images.eq(index).attr("src") ?? headshots.eq(index).attr("src"), url),
          country: countries.eq(index).text().trim() || flagCountry(flag),
          countryFlagUrl: flag,
        } satisfies Fighter;
      }).get();
      const [redCorner, blueCorner] = corners;
      if (!redCorner?.name || !blueCorner?.name) return [];

      const method = collapsed.find(".winBy").first().text().trim();
      const roundTime = collapsed.find(".roundTime").first().text().trim();
      const round = Number(roundTime.match(/\bR(?:d|ound)?\.?\s*(\d+)\b/i)?.[1]) || undefined;
      const time = roundTime.match(/\b\d+:[0-5]\d\b/)?.[0];
      return [{
        order,
        redCorner,
        blueCorner,
        weightClass: collapsed.find("h5").first().text().trim(),
        result: method || round || time ? { method: method || undefined, round, time } : undefined,
      } satisfies Fight];
    });

    const schedule = heading.find(".card-date").text().replace(/^\s*(?:Main|Early|Preliminary) Card:\s*/i, "").trim();
    return fights.length ? [{ title, schedule, fights }] : [];
  });
}

interface PflSportsEvent {
  "@graph"?: PflSportsEvent[];
  name?: string;
  description?: string;
  startDate?: string;
  subEvent?: PflSportsEvent[];
  competitor?: { name?: string; url?: string }[];
}

function parsePflStructuredCard($: cheerio.CheerioAPI, url: string): FightCardSection[] {
  for (const script of $('script[type="application/ld+json"]').toArray()) {
    try {
      const data = JSON.parse($(script).text()) as PflSportsEvent;
      const card = (data["@graph"] ?? [data]).find((entry) => Array.isArray(entry.subEvent));
      if (!card?.subEvent?.length) continue;

      const main: FightCardSection = { title: MAIN_CARD, date: validDate(card.startDate), fights: [] };
      const prelims: FightCardSection = { title: PRELIMS, fights: [] };
      card.subEvent.forEach((fight, order) => {
        const [red, blue] = fight.competitor ?? [];
        if (!red?.name || !blue?.name) return;
        const date = validDate(fight.startDate);
        const section = date && main.date && date < main.date ? prelims : main;
        section.date ??= date;
        const outcome = fight.description?.match(/^Winner:\s+(.+?)\s+by\s+(.+)$/i);
        const winnerName = outcome && normalizeName(outcome[1]);
        const winner = winnerName === normalizeName(red.name) ? "red"
          : winnerName === normalizeName(blue.name) ? "blue" : undefined;
        section.fights.push({
          order,
          redCorner: { name: red.name, url: webUrl(red.url, url) },
          blueCorner: { name: blue.name, url: webUrl(blue.url, url) },
          weightClass: outcome ? undefined : fight.description?.split(" - ").slice(1).join(" - "),
          result: outcome ? { winner, method: outcome[2] } : undefined,
        });
      });
      return [main, prelims].filter(({ fights }) => fights.length);
    } catch {
      // Other JSON-LD blocks on the page may still contain the card.
    }
  }
  return [];
}

function parseFights($: cheerio.CheerioAPI, isPast: boolean): Event[] {
  const fights: Event[] = [];
  let pastReference = new Date();

  const $container = isPast ? $("#nav-past") : $("#nav-upcoming");

  if ($container.length === 0) {
    return fights;
  }

  $container.find(".event-hub").each((_, articleEl) => {
    const $article = $(articleEl);

    const rawDate = $article.find("h6").first().text().trim();
    const name = $article.find("h3").first().text().trim();
    const location = $article.find("p").first().text().trim();
    const imageUrl =
      $article.find("img.event-hub-bg").attr("src")?.trim() ?? "";
    const url = webUrl($article.find('a[href*="/event/"]').attr("href"), PFL_URL) ?? "";
    const year = url.match(/(?:[-/])(20\d{2})(?=-|$)/)?.[1];
    // The archive is ordered newest first. Explicit years in links anchor the sequence.
    const date = isPast
      ? parseEventDate(rawDate, "past", year ? new Date(Number(year), 11, 31) : pastReference)
      : parseEventDate(rawDate, "future");
    if (!name || !date) return;
    if (isPast) pastReference = date;

    fights.push({
      id: date.getTime(),
      name,
      location,
      date,
      url,
      imageUrl,
      organizer: Organizer.PFL,
    });
  });

  return fights;
}
