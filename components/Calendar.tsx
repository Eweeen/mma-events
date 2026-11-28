"use client";

import { type MmaEvent, organizations } from "@/types/event";
import { format } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { JSX } from "react";
import Calendar from "react-calendar";
import "react-calendar/dist/Calendar.css";

type ValuePiece = Date | null;
type Value = ValuePiece | [ValuePiece, ValuePiece];

interface CalendarComponentProps {
  eventsByDate: ReadonlyMap<string, ReadonlyMap<string, MmaEvent>>;
  value: Value;
  onDateSelect: (date: Date) => void;
}

export default function CalendarComponent({
  eventsByDate,
  value,
  onDateSelect,
}: CalendarComponentProps): JSX.Element {
  return (
    <div className="flex flex-col items-center justify-center">
      <Calendar
        onChange={(nextValue) => {
          if (nextValue instanceof Date) {
            onDateSelect(nextValue);
          }
        }}
        value={value}
        locale="fr-FR"
        minDetail="decade"
        nextLabel={<ChevronRight className="w-6 h-6" />}
        prevLabel={<ChevronLeft className="w-6 h-6" />}
        next2Label={null}
        prev2Label={null}
        className="bg-foreground/10! rounded-2xl! border-none! py-4 px-2 w-full! md:w-auto! grid-cols-2"
        tileClassName={({ view }) => view === "month"
          ? "text-base! rounded-2xl! aspect-square hover:bg-inherit! flex! flex-col-reverse justify-start items-center p-0!"
          : "rounded-2xl!"}
        tileContent={({ date, view }) => {
          if (view !== "month") return null;
          const events = eventsByDate.get(format(date, "yyyy-MM-dd"));
          if (!events) return null;
          const organizerNames = new Set([...events.values()].map(({ organizer }) => organizer));
          const organizationsForDate = organizations.filter(({ name }) => organizerNames.has(name));

          if (organizationsForDate.length === 0) {
            return null;
          }

          const visibleOrganizations =
            organizationsForDate.length > 2
              ? [organizationsForDate[0]]
              : organizationsForDate;

          const extraOrganizationCount = Math.max(
            0,
            organizationsForDate.length - visibleOrganizations.length,
          );

          return (
            <div className="flex gap-0.5">
              {visibleOrganizations.map(({ name, logo }) => (
                <div
                  key={name}
                  className="size-5 bg-foreground/20 rounded-full flex items-center justify-center overflow-hidden"
                >
                  <Image
                    src={logo}
                    alt={name}
                    width={16}
                    height={16}
                  />
                </div>
              ))}
              {extraOrganizationCount > 0 ? (
                <div className="size-5 bg-foreground/20 rounded-full text-xs flex items-center justify-center">
                  +{extraOrganizationCount}
                </div>
              ) : null}
            </div>
          );
        }}
      />
    </div>
  );
}
