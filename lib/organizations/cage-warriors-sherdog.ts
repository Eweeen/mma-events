import { type Event, type Fight, type FightCardSection, Organizer } from "@/types/event";
import * as cheerio from "cheerio";
import { parseISO } from "date-fns";
import { FIGHT_CARD, fetchCardPage, fetchEventList, webUrl } from "./fight-card-source";

const SHERDOG_ORIGIN = "https://www.sherdog.com";
const ORGANIZATION_PATH = "/organizations/Cage-Warriors-186";

export function isCageWarriorsSherdogEvent(url: URL) {
  return url.origin === SHERDOG_ORIGIN && /^\/events\/[a-z0-9-]+-\d+\/?$/i.test(url.pathname);
}

export async function getSherdogCageWarriorsUpcomingEvents(): Promise<Event[]> {
  const $ = cheerio.load(await fetchEventList(SHERDOG_ORIGIN + ORGANIZATION_PATH));
  return $("#upcoming_tab tr[itemscope]").toArray().flatMap((element) => {
    const row = $(element);
    const dateText = row.find('[itemprop="startDate"]').attr("content")?.match(/^\d{4}-\d{2}-\d{2}(?=T|$)/)?.[0];
    const name = row.find('[itemprop="name"]').text().trim();
    const url = webUrl(row.find('a[itemprop="url"]').attr("href"), SHERDOG_ORIGIN);
    if (!dateText || !name || !url || !isCageWarriorsSherdogEvent(new URL(url))) return [];

    const date = parseISO(dateText);
    if (Number.isNaN(date.getTime())) return [];

    return [{
      id: Number(new URL(url).pathname.match(/\d+\/?$/)?.[0].replace(/\/$/, "")),
      name,
      date,
      calendarDate: dateText,
      location: row.find('[itemprop="location"]').text().trim(),
      url,
      imageUrl: "",
      organizer: Organizer.CAGE_WARRIORS,
    }];
  });
}

export async function getSherdogCageWarriorsFightCard(
  url: string,
): Promise<FightCardSection[]> {
  const $ = cheerio.load(await (await fetchCardPage(url)).text());
  if (!$(".organization a").is(`a[href="${ORGANIZATION_PATH}"]`)) return [];

  const fights = $('[itemprop="subEvent"]').toArray().flatMap((element, order) => {
    const fight = $(element);
    const sides = fight.find('[itemprop="performer"]').toArray();
    if (sides.length !== 2) return [];

    const [redCorner, blueCorner] = sides.map((side) => {
      const fighter = $(side);
      const name = fighter.find('[itemprop="name"]').first().clone();
      name.find("br").replaceWith(" ");
      return {
        name: name.text().replace(/\s+/g, " ").trim(),
        url: webUrl(fighter.find("a[href]").first().attr("href"), url),
        imageUrl: webUrl(fighter.find("img").first().attr("src"), url),
      };
    });
    if (!redCorner.name || !blueCorner.name) return [];

    const left = $(sides[0]).find(".final_result").text().trim().toLowerCase();
    const right = $(sides[1]).find(".final_result").text().trim().toLowerCase();
    const winner = left === "win" ? "red" : right === "win" ? "blue" : undefined;
    const cells = fight.children("td");
    const stats = fight.find(".fight_card_resume td");
    const mainEventStat = (label: string) => stats
      .filter((_, cell) => $(cell).children("em").text().trim() === label)
      .text().trim().slice(label.length).trim();
    const method = fight.find(".winby b").first().text().trim() || mainEventStat("Method");
    const round = Number(cells.eq(5).text().trim() || mainEventStat("Round")) || undefined;
    const timeText = cells.eq(6).text().trim() || mainEventStat("Time");
    const time = /^\d+:\d{2}$/.test(timeText) ? timeText : undefined;
    const summary = !method && [left, right].find((result) => /^(draw|nc)$/i.test(result));

    return [{
      order,
      redCorner,
      blueCorner,
      weightClass: fight.find(".weight_class").first().text().trim(),
      result: winner || method || summary
        ? { winner, method: method || undefined, round, time, summary: summary || undefined }
        : undefined,
    } satisfies Fight];
  });

  return fights.length ? [{ title: FIGHT_CARD, fights }] : [];
}
