import { Event, type FightCardSection, Organizer } from "@/types/event";
import * as cheerio from "cheerio";
import { parseLongEnglishDate } from "../date";
import { EARLY_PRELIMS, FIGHT_CARD, MAIN_CARD, PRELIMS, fetchCardPage, fetchEventList, webUrl } from "./fight-card-source";
import {
  getSherdogCageWarriorsFightCard,
  getSherdogCageWarriorsUpcomingEvents,
  isCageWarriorsSherdogEvent,
} from "./cage-warriors-sherdog";

const CAGE_WARRIORS_URL = "https://cagewarriors.com/cage-warriors-events/";

export async function getCageWarriorsUpcomingEvents() {
  try {
    return parseFights(await fetchEventList(CAGE_WARRIORS_URL));
  } catch (officialError) {
    try {
      return await getSherdogCageWarriorsUpcomingEvents();
    } catch (fallbackError) {
      throw new AggregateError(
        [officialError, fallbackError],
        "Cage Warriors event sources unavailable",
      );
    }
  }
}

export async function getCageWarriorsFightCard(url: string): Promise<FightCardSection[]> {
  if (isCageWarriorsSherdogEvent(new URL(url))) {
    return getSherdogCageWarriorsFightCard(url);
  }

  const $ = cheerio.load(await (await fetchCardPage(url)).text());
  const sections: FightCardSection[] = [{ title: FIGHT_CARD, fights: [] }];
  let section = sections[0];
  let weightClass: string | undefined;

  $("#main-content .et_pb_row, .et-l--post .et_pb_row").each((_, element) => {
    const row = $(element);
    const text = row.find(".et_pb_text_inner > :is(p, h2, h3, h4, h5, div)")
      .map((_, block) => $(block).text().replace(/\s+/g, " ").trim()).get().filter(Boolean);
    const heading = row.find("h2, h3").map((_, label) => $(label).text().trim()).get()
      .find((label) => /^(fight card|main card|(?:early )?prelim(?:inary)?s?(?: card)?|(?:adult|junior|youth) amateurs?)$/i.test(label));
    if (heading) {
      const title = /^main/i.test(heading) ? MAIN_CARD
        : /^early/i.test(heading) ? EARLY_PRELIMS
        : /^prelim/i.test(heading) ? PRELIMS
        : /^fight card$/i.test(heading) ? FIGHT_CARD : heading;
      section = { title, fights: [] };
      sections.push(section);
      weightClass = undefined;
    }

    const versus = text.findIndex((label) => /^vs\.?$/i.test(label));
    if (versus < 0) {
      const times = text.filter((label) => /\b\d{1,2}(?::\d{2})?\s*[ap]m\b/i.test(label));
      if (times.length && section.title !== FIGHT_CARD && !section.fights.length) {
        section.schedule = [section.schedule, ...times].filter(Boolean).join(" · ");
      }
      const label = text.find((line) => /(?:\bbout\b|\btitle fight\b)/i.test(line));
      if (label) weightClass = label;
      return;
    }

    const images = row.find(".et_pb_image img");
    const red = images.first();
    const blue = images.eq(1);
    const redName = text[versus - 1] || red.attr("alt")?.trim();
    const blueName = text[versus + 1] || blue.attr("alt")?.trim();
    if (!redName || !blueName) return;

    section.fights.push({
      order: section.fights.length,
      weightClass: text[versus - 2] ?? weightClass,
      redCorner: { name: redName, imageUrl: webUrl(red.attr("data-src") ?? red.attr("src"), url) },
      blueCorner: { name: blueName, imageUrl: webUrl(blue.attr("data-src") ?? blue.attr("src"), url) },
    });
    weightClass = undefined;
  });

  return sections.filter(({ fights }) => fights.length);
}

function parseFights(html: string): Event[] {
  const $ = cheerio.load(html);
  const fights: Event[] = [];

  const $container = $("#upcoming").next();

  if ($container.length === 0) {
    return fights;
  }

  $container.find(".et_pb_row").each((_, articleEl) => {
    const $article = $(articleEl);

    const name = $article.find(".et_pb_text_inner h3").text().trim();
    const rawDate = $article.find(".et_pb_text_inner p").first().text().trim();
    const parsedDate = parseLongEnglishDate(rawDate);
    if (!name || !parsedDate) return;
    const $locationEl = $article.find(".et_pb_text_inner p").eq(1).clone();
    $locationEl.find(".et-pb-icon").remove(); // retire l'icône avant d'extraire le texte
    const location = $locationEl.text().trim();
    const url = webUrl(
      $article.find(".et_pb_button_alignment_right a").attr("href"),
      CAGE_WARRIORS_URL,
    ) ?? "";
    const imageUrl = webUrl($article.find("img").attr("src"), CAGE_WARRIORS_URL) ?? "";

    fights.push({
      id: parsedDate.getTime(),
      name,
      url,
      imageUrl,
      date: parsedDate,
      location,
      organizer: Organizer.CAGE_WARRIORS,
    });
  });

  return fights;
}
