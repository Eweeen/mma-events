"use client";

import type { EventResponse, MmaEvent } from "@/types/event";
import { format } from "date-fns";
import { JSX, useMemo } from "react";
import EventItem from "./EventItem";
import CalendarComponent from "./Calendar";

interface CalendarViewProps {
  events: EventResponse;
  pastEvents: MmaEvent[];
  selectedDate: Date;
  onDateSelect: (date: Date) => void;
}

const formatDateKey = (date: Date) => format(date, "yyyy-MM-dd");

export default function CalendarView({
  events,
  pastEvents,
  selectedDate,
  onDateSelect,
}: CalendarViewProps): JSX.Element {
  const eventsByDate = useMemo(() => {
    const days = new Map<string, Map<string, MmaEvent>>();
    for (const event of [...Object.values(events).flat(), ...pastEvents]) {
      const date = event.calendarDate ?? formatDateKey(event.date);
      const day = days.get(date) ?? new Map();
      day.set(`${event.organizer}:${event.name}`, event);
      days.set(date, day);
    }
    return days;
  }, [events, pastEvents]);
  const selectedEvents = [...(eventsByDate.get(formatDateKey(selectedDate)) ?? [])];

  return (
    <div className="flex flex-col gap-4">
      <CalendarComponent
        eventsByDate={eventsByDate}
        value={selectedDate}
        onDateSelect={onDateSelect}
      />

      <div className="flex flex-col gap-4">
        {selectedEvents.length === 0 && (
          <p className="text-center">Aucun événement ce jour-là.</p>
        )}
        {selectedEvents.map(([key, event]) => (
          <div
            key={key}
            className="relative w-full flex flex-col gap-2 items-center"
          >
            <EventItem event={event} />
          </div>
        ))}
      </div>
    </div>
  );
}
