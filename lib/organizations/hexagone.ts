import { type FightCardSection, type Fighter, HexagoneEvent, Organizer } from "@/types/event";
import * as cheerio from "cheerio";
import { parseFrenchDate } from "../date";
import { FIGHT_CARD, MAIN_CARD, PRELIMS, fetchCardPage, fetchEventList, webUrl } from "./fight-card-source";

const HEXAGONE_URL = "https://hexagonemma.fr/evenements";

export async function getHexagoneEvents() {
  const $ = cheerio.load(await fetchEventList(HEXAGONE_URL));
  return { upcoming: parseFights($, false), past: parseFights($, true) };
}

export async function getHexagoneFightCard(url: string): Promise<FightCardSection[]> {
  const $ = cheerio.load(await (await fetchCardPage(url)).text());
  const sections = new Map<string, FightCardSection>();
  const rows = new Set($(".hexmma-fighter-link").map((_, link) =>
    $(link).closest(".bde-columns").get(0),
  ).get());

  for (const element of rows) {
    const row = $(element);
    const columns = row.children(".bde-column");
    if (columns.length !== 3) continue;

    const corners = [columns.first(), columns.last()];
    const [redCorner, blueCorner] = corners.map((corner) => {
      const link = corner.find(".hexmma-fighter-link").first();
      return {
        name: link.text().trim(),
        url: webUrl(link.attr("href"), url),
        imageUrl: webUrl(corner.find("img.wp-post-image").attr("src"), url),
        countryFlagUrl: webUrl(corner.find('img[alt="Drapeau"]').attr("src"), url),
      } satisfies Fighter;
    });
    if (!redCorner.name || !blueCorner.name) continue;

    const winners = corners.map((corner) => corner.find(".bde-text").toArray()
      .some((label) => /^(winner|vainqueur)$/i.test($(label).text().trim())));
    const winner = winners[0] === winners[1] ? undefined : winners[0] ? "red" : "blue";
    const details = columns.eq(1);
    const stats = details.find(".bde-grid .bde-text").map((_, element) =>
      $(element).clone().find("br").replaceWith(" ").end().text().trim(),
    ).get();
    const method = stats.find((stat) => /^method(?:e|é)?\s/i.test(stat))
      ?.replace(/^method(?:e|é)?\s+/i, "").trim() || undefined;
    const round = Number(stats.find((stat) => /^round\s/i.test(stat))
      ?.replace(/^round\s+/i, "")) || undefined;
    const time = stats.find((stat) => /^(time|temps)\s/i.test(stat))
      ?.match(/\b\d+:\d{2}\b/)?.[0];
    const heading = row.parent().prevAll(".bde-text").first().text().trim();
    const title = /^main card$/i.test(heading) ? MAIN_CARD
      : /^(undercard|prelims)$/i.test(heading) ? PRELIMS : FIGHT_CARD;
    const section = sections.get(title) ?? { title, fights: [] };
    section.fights.push({
      order: section.fights.length,
      redCorner,
      blueCorner,
      weightClass: details.children(".bde-text").eq(1).text().trim(),
      result: winner || method ? { winner, method, round, time } : undefined,
    });
    sections.set(title, section);
  }

  return [...sections.values()];
}

function parseFights($: cheerio.CheerioAPI, isPast: boolean): HexagoneEvent[] {
  const fights: HexagoneEvent[] = [];

  const $container = isPast
    ? $(".bde-tabs__panel-content").last()
    : $(".bde-tabs__panel-content").first();

  if ($container.length === 0) {
    return fights;
  }

  $container.find(".bde-loop-item").each((_, articleEl) => {
    const $article = $(articleEl);

    const name = $article.find(".bde-heading").text().trim();
    const imageUrl = webUrl($article.find("img").attr("src"), HEXAGONE_URL) ?? "";
    const fightCardImage = webUrl(
      $article.find("a[data-type='lightbox']").attr("href"),
      HEXAGONE_URL,
    ) ?? "";
    const text = $article.find(".bde-text").text().trim();
    const rawDate = text.match(/^\d{1,2}\/\d{1,2}\/\d{2,4}\b/)?.[0];
    const date = rawDate && parseFrenchDate(rawDate);
    if (!name || !date) return;
    const location = text.slice(rawDate.length).replace(/^[\s,–—-]+/, "");
    const resultsUrl = webUrl(
      $article.find('a[href*="/event/"]').first().attr("href"),
      HEXAGONE_URL,
    );

    fights.push({
      id: date.getTime(),
      name,
      url: resultsUrl ?? fightCardImage,
      fightCardImage,
      imageUrl,
      date,
      location,
      organizer: Organizer.HEXAGONE,
    });
  });

  return fights;
}
