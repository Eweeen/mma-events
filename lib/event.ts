import { type EventResponse, type MmaEvent, Organizer } from "@/types/event";
import { format } from "date-fns";
import { getUfcEvents } from "./organizations/ufc";
import { getPflEvents } from "./organizations/pfl";
import { getKswEvents } from "./organizations/ksw";
import { getHexagoneEvents } from "./organizations/hexagone";
import { getCageWarriorsUpcomingEvents } from "./organizations/cage-warriors";
import { getAresPastEvents, getAresUpcomingEvents } from "./organizations/ares";

export { getFightCard } from "./fight-card";

const emptyLists = { upcoming: [], past: [] };

async function load<T>(source: Organizer, fetchEvents: () => Promise<T>, fallback: T) {
  try {
    return await fetchEvents();
  } catch (error) {
    console.error(`Events unavailable for ${source}`, error);
    return fallback;
  }
}

function withCalendarDates<T extends MmaEvent>(events: T[]): T[] {
  return events.map((event) => ({
    ...event,
    calendarDate: format(event.date, "yyyy-MM-dd"),
  }));
}

export async function getEventSchedule(): Promise<{
  upcoming: EventResponse;
  past: MmaEvent[];
}> {
  const [ufc, pfl, ksw, hexagone, cageWarriors, aresUpcoming, aresPast] = await Promise.all([
    load(Organizer.UFC, getUfcEvents, emptyLists),
    load(Organizer.PFL, getPflEvents, emptyLists),
    load(Organizer.KSW, getKswEvents, emptyLists),
    load(Organizer.HEXAGONE, getHexagoneEvents, emptyLists),
    load(Organizer.CAGE_WARRIORS, getCageWarriorsUpcomingEvents, []),
    load(Organizer.ARES, getAresUpcomingEvents, []),
    load(Organizer.ARES, getAresPastEvents, []),
  ]);

  return {
    upcoming: {
      ufcEvents: ufc.upcoming,
      pflEvents: withCalendarDates(pfl.upcoming),
      kswEvents: withCalendarDates(ksw.upcoming),
      hexagoneEvents: withCalendarDates(hexagone.upcoming),
      cageWarriorsEvents: withCalendarDates(cageWarriors),
      aresEvents: withCalendarDates(aresUpcoming),
    },
    past: [
      ...ufc.past,
      ...withCalendarDates(pfl.past),
      ...withCalendarDates(ksw.past),
      ...withCalendarDates(hexagone.past),
      ...withCalendarDates(aresPast),
    ],
  };
}
