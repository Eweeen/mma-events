import {
  Fight,
  Fighter,
  Organizer,
  UfcEvent,
  UfcFightCard,
} from "@/types/event";
import * as cheerio from "cheerio";
import { fetchCardPage, fetchEventList, validDate, webUrl } from "./fight-card-source";

const UFC_URL = "https://www.ufc.com";

export async function getUfcEvents() {
  const $ = cheerio.load(await fetchEventList(`${UFC_URL}/events`));
  return { upcoming: parseFights($, false), past: parseFights($, true) };
}

export async function getUfcFightCard(url: string) {
  const res = await fetchCardPage(new URL(url, UFC_URL).href);
  const html = await res.text();
  return parseCard(html);
}

function parseFights($: cheerio.CheerioAPI, isPast: boolean): UfcEvent[] {
  const fights: UfcEvent[] = [];

  const $container = isPast
    ? $(".view-display-id-past").first()
    : $(".view-display-id-upcoming").first();

  if ($container.length === 0) {
    return fights;
  }

  $container.find("article.c-card-event--result").each((_, articleEl) => {
    const $article = $(articleEl);

    const $headlineLink = $article
      .find(".c-card-event--result__headline a")
      .first();
    const url = $headlineLink.attr("href") ?? "";
    const name = $headlineLink.text().trim();

    const $svgEl = $article.find(".c-card-event--result__logo svg").first();
    const svg = $svgEl.length ? $.html($svgEl) : "";

    const $dateEl = $article.find(".c-card-event--result__date").first();
    const timestamp = $dateEl.attr("data-main-card-timestamp");
    const date = timestamp
      ? new Date(parseInt(timestamp, 10) * 1000)
      : new Date(NaN);
    if (!name || !url || Number.isNaN(date.getTime())) return;

    const place = $article
      .find(".c-card-event--result__location h5")
      .first()
      .text()
      .trim();

    const $addr = $article
      .find(".c-card-event--result__location p.address")
      .first();
    const address = $addr
      .find("span")
      .map((_, s) => $(s).text().trim())
      .get()
      .join(", ");

    // Combat principal affiché par défaut (premier fight-card-tickets trouvé)
    const $fight = $article.find(".fight-card-tickets").first();

    // On exclut les événements dont le combat principal n'est pas encore annoncé
    // (ex. "TBD vs TBD" dans l'attribut data-fight-label)
    const fightLabel = $fight.attr("data-fight-label") ?? "";
    if (!isPast && /TBD/i.test(fightLabel)) {
      return;
    }

    const redCornerImage =
      $fight.find(".field--name-red-corner img").first().attr("src") ?? "";
    const blueCornerImage =
      $fight.find(".field--name-blue-corner img").first().attr("src") ?? "";

    fights.push({
      id: date.getTime(),
      url,
      name,
      svg,
      redCornerImage,
      blueCornerImage,
      date,
      location: place && address && `${place}, ${address}`,
      organizer: Organizer.UFC,
    });
  });

  return fights;
}

function parseCard(html: string): UfcFightCard {
  const $ = cheerio.load(html);

  const mainCard = parseFightCard($, "#main-card");
  const prelims = parseFightCard($, "#prelims-card");
  const earlyPrelims = parseFightCard($, "#early-prelims");

  return { mainCard, prelims, earlyPrelims };
}

function parseFightCard(
  $: cheerio.CheerioAPI,
  selector: string,
): { date?: Date; fights: Fight[] } {
  const fights: Fight[] = [];

  const $container = $(selector).first();

  const date = validDate($container.find("time").first().attr("datetime"));

  $container.find(".l-listing__item").each((index, fightEl) => {
    const $fight = $(fightEl);

    const weightClass = $fight.find(".c-listing-fight__class-text").first();

    const $redCornerRank = $fight
      .find(".js-listing-fight__corner-rank.c-listing-fight__corner-rank span")
      .first();
    const $blueCornerRank = $fight
      .find(".js-listing-fight__corner-rank.c-listing-fight__corner-rank span")
      .last();

    const parseName = (corner: "red" | "blue") => {
      const name = $fight.find(`.c-listing-fight__corner-name--${corner}`);
      const parts = name.find("a span");
      return parts.length
        ? parts.map((_, part) => $(part).text().trim()).get().join(" ")
        : name.text().trim();
    };

    const $redCorner = $fight
      .find(".c-listing-fight__corner-image--red")
      .first();
    const $blueCorner = $fight
      .find(".c-listing-fight__corner-image--blue")
      .first();

    const $redCountry = $fight
      .find(".c-listing-fight__country.c-listing-fight__country--red")
      .first();
    const $blueCountry = $fight
      .find(".c-listing-fight__country.c-listing-fight__country--blue")
      .first();

    const redCorner: Fighter = {
      name: parseName("red"),
      rank: $redCornerRank.text(),
      url: webUrl($redCorner.find("a").attr("href"), UFC_URL),
      imageUrl: webUrl($redCorner.find("img").attr("src"), UFC_URL),
      country: $redCountry.find(".c-listing-fight__country-text").text(),
      countryFlagUrl: webUrl($redCountry.find("img").attr("src"), UFC_URL),
    };

    const blueCorner: Fighter = {
      name: parseName("blue"),
      rank: $blueCornerRank.text(),
      url: webUrl($blueCorner.find("a").attr("href"), UFC_URL),
      imageUrl: webUrl($blueCorner.find("img").attr("src"), UFC_URL),
      country: $blueCountry.find(".c-listing-fight__country-text").text(),
      countryFlagUrl: webUrl($blueCountry.find("img").attr("src"), UFC_URL),
    };

    const wins = $fight.find(".c-listing-fight__outcome--win");
    const winner = wins.closest(".c-listing-fight__corner--red").length ? "red"
      : wins.closest(".c-listing-fight__corner--blue").length ? "blue" : undefined;
    const round = Number($fight.find(".c-listing-fight__result-text.round").first().text()) || undefined;
    const rawTime = $fight.find(".c-listing-fight__result-text.time").first().text().trim();
    const time = /^\d+:\d{2}$/.test(rawTime) ? rawTime : undefined;
    const rawMethod = $fight.find(".c-listing-fight__result-text.method").first().text().trim();
    const method = /[\p{L}]/u.test(rawMethod) ? rawMethod : undefined;
    const summary = $fight.find(".c-listing-fight__outcome--draw, .c-listing-fight__outcome--nc")
      .first().text().trim() || undefined;

    fights.push({
      order: index,
      weightClass: weightClass.text(),
      redCorner,
      blueCorner,
      result: winner || method || summary ? { winner, method, round, time, summary } : undefined,
    });
  });

  return { date, fights };
}
