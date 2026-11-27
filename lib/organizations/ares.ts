import { Event, type Fight, type FightCardSection, type Fighter, Organizer } from "@/types/event";
import * as cheerio from "cheerio";
import { parseAresDate } from "../date";
import { FIGHT_CARD, MAIN_CARD, PRELIMS, fetchCardPage, flagCountry, webUrl } from "./fight-card-source";

const ARES_URL = "https://www.aresfighting.com/fr/events/";
const ARES_UPCOMING_URL = `${ARES_URL}?filter=upcoming`;
const ARES_PAST_URL = `${ARES_URL}?filter=past`;

export async function getAresUpcomingEvents() {
  const res = await fetch(ARES_UPCOMING_URL, { next: { revalidate: 60 } });
  const html = await res.text();
  return parseFights(html);
}

export async function getAresPastEvents() {
  const res = await fetch(ARES_PAST_URL, { next: { revalidate: 60 } });
  const html = await res.text();
  return parseFights(html);
}

export async function getAresFightCard(url: string): Promise<FightCardSection[]> {
  const $ = cheerio.load(await (await fetchCardPage(url)).text());
  const time = $(".competition-resume .date").first().text().match(/\b(\d{2}:\d{2}):\d{2}\b/)?.[1];
  const main = $("#main-card");
  const sections = [
    {
      title: main.children("h2").length ? MAIN_CARD : FIGHT_CARD,
      schedule: time && `${time} (heure locale)`,
      fights: parseCardFights($, "#main-card .fighter-line", url),
    },
    { title: PRELIMS, fights: parseCardFights($, "section.other-cards .fighter-line", url) },
  ];
  return sections.filter(({ fights }) => fights.length);
}

function parseCardFights($: cheerio.CheerioAPI, selector: string, url: string): Fight[] {
  const fights: Fight[] = [];

  $(selector).each((order, element) => {
    const row = $(element);
    const corners = row.children(".fighter-one, .fighter-two").map((_, corner) => {
      const fighter = $(corner);
      const image = fighter.find("img").first().attr("src");
      const flag = fighter.find(".flag").attr("style")?.match(/url\((['"]?)(.*?)\1\)/)?.[2];
      const countryFlagUrl = webUrl(flag, url);
      return {
        name: fighter.find("h4").first().text().trim(),
        imageUrl: image?.includes("fighter-temp.png") ? undefined : webUrl(image, url),
        country: flagCountry(countryFlagUrl),
        countryFlagUrl,
      } satisfies Fighter;
    }).get();
    const [redCorner, blueCorner] = corners;
    if (!redCorner?.name || !blueCorner?.name) return;

    const winner = row.find(".winner-left").length ? "red"
      : row.find(".winner-right").length ? "blue" : undefined;
    const stats = Object.fromEntries(row.find(".combat-single").map((_, element) => {
      const stat = $(element);
      const label = stat.find(".combat-round-title").text().trim().toLowerCase();
      const value = stat.find(".combat-round-value").text().trim();
      return [[label, value]];
    }).get());
    const round = Number(stats.round) || undefined;
    fights.push({
      order,
      redCorner,
      blueCorner,
      weightClass: row.find(".fight-name h3, .fight-combat-stats h3").first().text().trim(),
      result: winner || stats.method || round || stats.time
        ? { winner, method: stats.method, round, time: stats.time }
        : undefined,
    });
  });

  return fights;
}

function parseFights(html: string): Event[] {
  const $ = cheerio.load(html);
  const fights: Event[] = [];

  const $container = $(".events-block").first();

  if ($container.length === 0) {
    return fights;
  }

  $container.find(".competition-resume").each((_, divEl) => {
    const $div = $(divEl);

    const name = $div.attr("title") ?? "";
    const rawUrl = $div.attr("href") ?? $div.find('a[href*="competition="]').attr("href");
    const url = webUrl(rawUrl, ARES_URL) ?? "";

    const style = $div.find("div.inner").attr("style") ?? "";
    const match = style.match(/url\((['"]?)(.*?)\1\)/);
    const imageUrl = match ? match[2] : "";

    const dateDiv = $div.find(".date").first();
    const date = parseAresDate(dateDiv.text()) ?? new Date();

    fights.push({
      id: date.getTime() + Math.floor(Math.random() * 1000),
      name,
      url,
      imageUrl,
      date,
      location: "",
      organizer: Organizer.ARES,
    });
  });

  return fights;
}
