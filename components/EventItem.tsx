import { type MmaEvent, organizations } from "@/types/event";
import Image from "next/image";
import { JSX, useState } from "react";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import FightCardModal from "./FightCardModal";

interface EventItemProps {
  event: MmaEvent;
}

export default function EventItem({ event }: EventItemProps): JSX.Element {
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const date = event.calendarDate ? parseISO(event.calendarDate) : event.date;
  const logo = organizations.find(({ name }) => name === event.organizer)?.logo;

  return (
    <>
      <button
        type="button"
        className="relative w-full flex flex-col gap-2 items-center"
        onClick={() => setIsModalOpen(true)}
        aria-haspopup="dialog"
      >
        {"imageUrl" in event ? (
          <>
            <Image
              src={event.imageUrl || logo || "/logo.png"}
              alt={event.name}
              width={400}
              height={200}
              loading="lazy"
              className="rounded-lg"
            />

            <div className="w-full flex flex-col">
              <h2 className="text-xl font-bold text-center">{event.name}</h2>
              {"title" in event && event.title && (
                <h3 className="text-lg font-semibold text-center">
                  {event.title}
                </h3>
              )}
              <p className="text-center">
                {format(date, "EEEE dd MMM yyyy", { locale: fr })}
              </p>
              <p className="text-center">{event.location}</p>
            </div>
          </>
        ) : (
          <>
            <div className="relative flex h-32 w-full">
              {/* SVG */}
              <div
                dangerouslySetInnerHTML={{ __html: event.svg }}
                className="logo-svg absolute top-6 left-1/2 -translate-x-1/2 w-20 h-auto fill-current text-white dark:text-black"
              ></div>
              {event.redCornerImage && <Image
                src={event.redCornerImage}
                alt="Red Corner"
                width="205"
                height="128"
                loading="lazy"
                className="absolute w-auto h-32 top-0 right-1/2 translate-x-1/6"
              />}
              {event.blueCornerImage && <Image
                src={event.blueCornerImage}
                alt="Blue Corner"
                width="205"
                height="128"
                loading="lazy"
                className="absolute w-auto h-32 top-0 left-1/2 -translate-x-1/6"
              />}
            </div>

            <div className="w-full flex flex-col">
              <h2 className="text-xl font-bold text-center">{event.name}</h2>
              <p className="text-center">
                {format(event.date, "EEEE dd MMM yyyy, 'à' HH:mm", {
                  locale: fr,
                })}
              </p>
              <p className="text-center">{event.location}</p>
            </div>
          </>
        )}
      </button>

      {isModalOpen && (
        <FightCardModal event={event} onClose={() => setIsModalOpen(false)} />
      )}
    </>
  );
}
