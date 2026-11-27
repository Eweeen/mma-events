import type { FightCard } from "@/types/event";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { X } from "lucide-react";
import Image from "next/image";
import { useEffect, useId, useRef } from "react";
import FightItem from "./FightItem";

interface FightCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  fightCardData: FightCard | null;
}

export default function FightCardModal({
  isOpen,
  onClose,
  fightCardData,
}: FightCardModalProps) {
  const titleId = useId();
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const trigger = document.activeElement;
    closeButton.current?.focus({ preventScroll: true });
    return () => {
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div data-fight-card-modal className="z-10 fixed inset-0 bg-background/70 flex items-end justify-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full h-full max-h-[95dvh] bg-background p-4 rounded-t-lg overflow-y-auto overflow-x-hidden overscroll-contain"
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
      >
        <header className="flex justify-between items-start">
          <h2 id={titleId} className="text-xl font-bold mb-2">Fight Card</h2>
          <button ref={closeButton} type="button" onClick={onClose} aria-label="Fermer la fight card">
            <X className="inline-block size-6" />
          </button>
        </header>

        {!fightCardData && <p role="status">Chargement des combats…</p>}

        {fightCardData?.sections.map(({ title, date, schedule, fights }, index) => (
          <section key={`${title}-${index}`} className="mt-4">
            <h3 className="text-lg text-center font-semibold mb-2">{title}</h3>
            {date && !Number.isNaN(date.getTime()) ? (
              <time dateTime={date.toISOString()} className="block text-sm text-center mb-2">
                {format(date, "EEEE dd MMM yyyy, HH:mm", { locale: fr })}
              </time>
            ) : schedule && <p className="text-sm text-center mb-2">{schedule}</p>}
            {fights.map((fight) => <FightItem key={fight.order} fight={fight} />)}
          </section>
        ))}

        {fightCardData?.imageUrl && (
          <a href={fightCardData.imageUrl} target="_blank" rel="noreferrer" className="block mx-auto max-w-3xl">
            <Image
              src={fightCardData.imageUrl}
              alt="Affiche officielle de la carte des combats"
              width={1000}
              height={1000}
              unoptimized
              className="w-full h-auto rounded-lg"
            />
            <span className="block mt-2 text-center text-blue underline">Ouvrir l’affiche en grand</span>
          </a>
        )}

        {fightCardData && !fightCardData.imageUrl && fightCardData.sections.length === 0 && (
          <div>
            <p role="status">
              {fightCardData.unavailable
                ? "Impossible de charger la carte des combats pour le moment."
                : "Aucun combat disponible pour cet événement."}
            </p>
            {fightCardData.sourceUrl && (
              <a href={fightCardData.sourceUrl} target="_blank" rel="noreferrer" className="text-blue underline">
                Voir l’événement sur le site officiel
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
