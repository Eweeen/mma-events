import { getFightCard } from "@/lib/fight-card";
import type { FightCard, MmaEvent } from "@/types/event";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { RefreshCw, X } from "lucide-react";
import Image from "next/image";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import FightItem from "./FightItem";

interface FightCardModalProps {
  event: MmaEvent;
  onClose: () => void;
}

const REFRESH_INTERVAL_MS = 30_000;
const AUTO_REFRESH_DURATION_MS = 12 * 60 * 60 * 1000;
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

function getRefreshWindow(event: MmaEvent, card: FightCard | null) {
  if (!card) return {};

  const sectionTimes = card.sections
    .flatMap(({ date }) => (date ? [date.getTime()] : []))
    .filter(Number.isFinite);
  if (!sectionTimes.length && !event.calendarDate) {
    sectionTimes.push(event.date.getTime());
  }
  if (sectionTimes.length) {
    return {
      startsAt: Math.min(...sectionTimes),
      endsAt: Math.max(...sectionTimes) + AUTO_REFRESH_DURATION_MS,
    };
  }

  return {
    startsAt: event.calendarDate
      ? parseISO(event.calendarDate).getTime()
      : undefined,
  };
}

export default function FightCardModal({
  event,
  onClose,
}: FightCardModalProps) {
  const titleId = useId();
  const closeButton = useRef<HTMLButtonElement>(null);
  const inFlight = useRef(false);
  const [fightCardData, setFightCardData] = useState<FightCard | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const [failed, setFailed] = useState(false);
  const [isRefreshing, startTransition] = useTransition();
  const poster = "fightCardImage" in event ? event.fightCardImage : undefined;
  const url = event.url || poster;
  const hasResultsSource = !!url && url !== poster;
  const fights = fightCardData?.sections.flatMap(({ fights }) => fights) ?? [];
  const isComplete = fights.length > 0 && fights.every(({ result }) => result);
  const canRefresh = hasResultsSource && !isComplete;
  const { startsAt, endsAt } = getRefreshWindow(event, fightCardData);
  const hasStarted = startsAt !== undefined && clock >= startsAt;
  const showRefresh = canRefresh && hasStarted;
  const autoRefresh = showRefresh && endsAt !== undefined && clock < endsAt;
  const canRetry = hasResultsSource && failed && !fightCardData;

  const refresh = useCallback(() => {
    if (!url || inFlight.current) return;
    inFlight.current = true;
    startTransition(async () => {
      try {
        const card = await getFightCard(event.organizer, url);
        if (card.unavailable) {
          setFailed(true);
          return;
        }
        const checkedAt = new Date();
        setFightCardData(card);
        setLastCheckedAt(checkedAt);
        setClock(checkedAt.getTime());
        setFailed(false);
      } catch {
        setFailed(true);
      } finally {
        inFlight.current = false;
      }
    });
  }, [event.organizer, url]);

  useEffect(() => {
    const trigger = document.activeElement;
    closeButton.current?.focus({ preventScroll: true });
    return () => {
      if (trigger instanceof HTMLElement)
        trigger.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!canRefresh || startsAt === undefined) return;
    let timer: number | undefined;

    const tick = () => {
      const now = Date.now();
      setClock(now);
      if (
        !document.hidden &&
        now >= startsAt &&
        endsAt !== undefined &&
        now < endsAt
      ) {
        refresh();
      }
      scheduleNext(now);
    };

    const scheduleNext = (now: number) => {
      const next =
        now < startsAt
          ? startsAt
          : Math.min(now + REFRESH_INTERVAL_MS, endsAt ?? now);
      if (next > now) {
        timer = window.setTimeout(tick, Math.min(next - now, MAX_TIMEOUT_MS));
      }
    };

    const now = Date.now();
    if (!hasStarted && now >= startsAt) {
      timer = window.setTimeout(tick, 0);
    } else {
      scheduleNext(now);
    }
    return () => window.clearTimeout(timer);
  }, [canRefresh, startsAt, endsAt, hasStarted, refresh]);

  const sourceUrl =
    fightCardData?.sourceUrl ?? (url?.startsWith("https://") ? url : undefined);

  return (
    <div
      data-fight-card-modal
      className="z-10 fixed inset-0 bg-background/70 flex items-end justify-center"
    >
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
          <h2 id={titleId} className="text-xl font-bold mb-2">
            {event.name}
          </h2>
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            aria-label="Fermer la fight card"
          >
            <X className="inline-block size-6" />
          </button>
        </header>

        {(showRefresh || canRetry) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-4">
            <button
              type="button"
              onClick={refresh}
              disabled={isRefreshing}
              className="flex items-center gap-2 rounded-xl bg-foreground/10 px-3 py-2 disabled:opacity-50"
            >
              <RefreshCw
                aria-hidden="true"
                className={`size-4 ${isRefreshing ? "animate-spin" : ""}`}
              />
              {canRetry ? "Réessayer" : "Actualiser les résultats"}
            </button>
            <p role="status" className="text-sm">
              {isRefreshing
                ? "Actualisation…"
                : lastCheckedAt
                  ? `Vérifié à ${format(lastCheckedAt, "HH:mm:ss")}`
                  : ""}
            </p>
            {autoRefresh && (
              <p className="basis-full text-sm">
                Actualisation automatique toutes les 30 s
              </p>
            )}
          </div>
        )}

        {url && !fightCardData && !failed && (
          <p role="status">Chargement des combats…</p>
        )}
        {failed && (
          <p role="status">
            {fightCardData
              ? "Actualisation impossible. Les derniers résultats reçus restent affichés."
              : "Impossible de charger la carte des combats pour le moment."}
          </p>
        )}

        {fightCardData?.sections.map(
          ({ title, date, schedule, fights }, index) => (
            <section key={`${title}-${index}`} className="mt-4">
              <h3 className="text-lg text-center font-semibold mb-2">
                {title}
              </h3>
              {date && !Number.isNaN(date.getTime()) ? (
                <time
                  dateTime={date.toISOString()}
                  className="block text-sm text-center mb-2"
                >
                  {format(date, "EEEE dd MMM yyyy, HH:mm", { locale: fr })}
                </time>
              ) : (
                schedule && (
                  <p className="text-sm text-center mb-2">{schedule}</p>
                )
              )}
              {fights.map((fight) => (
                <FightItem key={fight.order} fight={fight} />
              ))}
            </section>
          ),
        )}

        {fightCardData?.imageUrl && (
          <a
            href={fightCardData.imageUrl}
            target="_blank"
            rel="noreferrer"
            className="block mx-auto max-w-3xl"
          >
            <Image
              src={fightCardData.imageUrl}
              alt="Affiche officielle de la carte des combats"
              width={1000}
              height={1000}
              unoptimized
              className="w-full h-auto rounded-lg"
            />
            <span className="block mt-2 text-center text-blue underline">
              Ouvrir l’affiche en grand
            </span>
          </a>
        )}

        {!failed &&
          (!url ||
            (fightCardData &&
              !fightCardData.imageUrl &&
              fightCardData.sections.length === 0)) && (
            <p role="status">Aucun combat disponible pour cet événement.</p>
          )}
        {sourceUrl && hasResultsSource && (
          <a
            href={sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-block mt-4 text-blue underline"
          >
            {sourceUrl.startsWith("https://www.sherdog.com/")
              ? "Voir l’événement sur Sherdog"
              : "Voir l’événement sur le site officiel"}
          </a>
        )}
      </div>
    </div>
  );
}
