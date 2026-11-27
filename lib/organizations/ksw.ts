import { type Fight, type FightCardSection, type Fighter, KswEvent, Organizer } from "@/types/event";
import * as cheerio from "cheerio";
import { parseKswDate } from "../date";
import { FIGHT_CARD, fetchCardPage, flagCountry, webUrl } from "./fight-card-source";

const BASE_URL = "https://www.kswmma.com";
const KSW_URL = "https://www.kswmma.com/en/events";

export async function getKswUpcomingEvents() {
  const res = await fetch(KSW_URL, { next: { revalidate: 60 } });
  const html = await res.text();
  const fights = parseFights(html);
  return fights.filter((fight) => fight.date >= new Date());
}

export async function getKswPastEvents() {
  const res = await fetch(KSW_URL, { next: { revalidate: 60 } });
  const html = await res.text();
  const fights = parseFights(html);
  return fights.filter((fight) => fight.date < new Date());
}

export async function getKswFightCard(url: string): Promise<FightCardSection[]> {
  const page = await (await fetchCardPage(url)).text();
  const eventId = page.match(/\bgetEvent\((\d+)\)/)?.[1];
  if (!eventId) return [];

  const response = await fetchCardPage(`${BASE_URL}/en/event-home/${eventId}`, {
    headers: { "X-Requested-With": "XMLHttpRequest" },
  });
  const $ = cheerio.load(await response.text());
  const fights: Fight[] = [];

  $(".fightcard-center-block").each((order, element) => {
    const center = $(element);
    const names = center.find(".fightcard-player-name");
    const sides = center.siblings(".col-5");
    if (names.length < 2 || sides.length < 2) return;

    const corners = sides.map((index, side) => {
      const fighter = $(side);
      const name = names.eq(index).text().trim();
      const image = fighter.find("img.resize");
      const imageAlt = image.attr("alt")?.trim();
      const flag = fighter.find("img.flag");
      const countryFlagUrl = webUrl(flag.attr("src"), url);
      return {
        name: imageAlt && imageAlt !== "Image description" ? imageAlt : name,
        url: webUrl(fighter.find('a[href*="/fighter/"]').attr("href"), url),
        rank: fighter.find(".win-block-new").text().trim(),
        imageUrl: webUrl(image.attr("src"), url),
        country: flagCountry(countryFlagUrl) ?? flag.attr("alt"),
        countryFlagUrl,
      } satisfies Fighter;
    }).get();
    const [redCorner, blueCorner] = corners;
    if (!redCorner.name || !blueCorner.name) return;

    const winner = sides.first().find(".win-info").length ? "red"
      : sides.last().find(".win-info").length ? "blue" : undefined;
    const summary = center.parent().siblings(".row").find(".fs-4").first().text().trim();
    const weight = center.find(".fightcard-center-block-weight span").text().trim();
    fights.push({
      order,
      redCorner,
      blueCorner,
      weightClass: [weight, center.find(".fight-belt img").length ? "Combat pour le titre" : ""].filter(Boolean).join(" · "),
      result: winner || summary ? { winner, summary } : undefined,
    });
  });

  const time = page.match(/countdown\(new Date\("[\d/]+ (\d{2}:\d{2}):\d{2}"\)/)?.[1];
  return fights.length ? [{ title: FIGHT_CARD, schedule: time && `${time} (heure locale)`, fights }] : [];
}

function parseFights(html: string): KswEvent[] {
  const $ = cheerio.load(html);
  const fights: KswEvent[] = [];

  const $container = $("#events-page-content");

  if ($container.length === 0) {
    return fights;
  }

  $container.find(".col-md-6").each((_, articleEl) => {
    const $article = $(articleEl);
    const $link = $article.find("a").first();

    const id = extractEventId($link.attr("onclick"));
    const url = $link.attr("href") ?? "";

    const name = $article
      .find(".row")
      .eq(0)
      .find(".col-sm-6")
      .first()
      .text()
      .trim();

    const rawDate = $article
      .find(".row")
      .eq(0)
      .find(".col-sm-6")
      .eq(1)
      .text()
      .trim();

    const title = $article
      .find(".row")
      .eq(1)
      .find("h2")
      .first()
      .text()
      .replace(/\s+/g, " ")
      .trim();

    const location = $article
      .find(".row")
      .eq(2)
      .find(".col-sm-12")
      .first()
      .text()
      .trim();

    const rawImageUrl = $article.find("img.swipper-img").attr("src");
    const date = parseKswDate(rawDate);

    // On exclut la carte si une donnée essentielle manque ou est invalide,
    // puisque KswFight n'accepte pas null pour id / date / imageUrl.
    if (id === null || !name || !date || !rawImageUrl) {
      return;
    }

    const imageUrl = rawImageUrl.startsWith("http")
      ? rawImageUrl
      : `${BASE_URL}${rawImageUrl}`;

    fights.push({
      id,
      name,
      title,
      url,
      location,
      date,
      imageUrl,
      organizer: Organizer.KSW,
    });
  });

  return fights;
}

/**
 * Extrait l'id numérique depuis un attribut onclick="getEvent(132)".
 */
function extractEventId(onclick: string | undefined): number | null {
  if (!onclick) return null;

  const match = onclick.match(/getEvent\((\d+)\)/);
  if (!match) return null;

  return Number(match[1]);
}
