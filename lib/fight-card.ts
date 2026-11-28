"use server";

import { Organizer, type FightCard } from "@/types/event";
import { getAresFightCard } from "./organizations/ares";
import { getCageWarriorsFightCard } from "./organizations/cage-warriors";
import { isCageWarriorsSherdogEvent } from "./organizations/cage-warriors-sherdog";
import { getHexagoneFightCard } from "./organizations/hexagone";
import { EARLY_PRELIMS, MAIN_CARD, PRELIMS, webUrl } from "./organizations/fight-card-source";
import { getKswFightCard } from "./organizations/ksw";
import { getPflFightCard } from "./organizations/pfl";
import { getUfcFightCard } from "./organizations/ufc";

const sources: Record<Organizer, { origin: string; path: RegExp }> = {
  [Organizer.UFC]: { origin: "https://www.ufc.com", path: /^\/event\/[^/]+\/?$/ },
  [Organizer.PFL]: { origin: "https://pflmma.com", path: /^\/event\/[^/]+\/?$/ },
  [Organizer.KSW]: { origin: "https://www.kswmma.com", path: /^\/en\/event\/[^/]+\/?$/ },
  [Organizer.HEXAGONE]: {
    origin: "https://hexagonemma.fr",
    path: /^(?:\/event\/[a-z0-9-]+\/?|\/wp-content\/uploads\/.+\.(?:jpe?g|png|webp|avif))$/i,
  },
  [Organizer.CAGE_WARRIORS]: { origin: "https://cagewarriors.com", path: /^\/[a-z0-9-]+\/?$/i },
  [Organizer.ARES]: {
    origin: "https://www.aresfighting.com",
    path: /^\/fr\/(?:events|ares-\d+(?:-fighting)?|\d+-\d+)\/?$/,
  },
};

export async function getFightCard(organizer: Organizer, eventUrl: string): Promise<FightCard> {
  if (typeof eventUrl !== "string" || typeof organizer !== "string" || !Object.hasOwn(sources, organizer)) {
    return { sections: [] };
  }
  const source = sources[organizer];
  const base = organizer === Organizer.ARES ? `${source.origin}/fr/events/` : source.origin;
  const resolved = webUrl(eventUrl, base);
  if (!resolved) return { sections: [] };

  const url = new URL(resolved);
  const matchesSource = url.origin === source.origin && source.path.test(url.pathname);
  const matchesFallback = organizer === Organizer.CAGE_WARRIORS && isCageWarriorsSherdogEvent(url);
  if (!matchesSource && !matchesFallback) return { sections: [] };
  if (organizer === Organizer.ARES && /^\/fr\/events\/?$/.test(url.pathname)
    && !/^\d+$/.test(url.searchParams.get("competition") ?? "")) {
    return { sections: [] };
  }

  const sourceUrl = url.href;
  try {
    switch (organizer) {
      case Organizer.UFC: {
        const { mainCard, prelims, earlyPrelims } = await getUfcFightCard(sourceUrl);
        const sections = [
          { title: MAIN_CARD, ...mainCard },
          { title: PRELIMS, ...prelims },
          ...(earlyPrelims ? [{ title: EARLY_PRELIMS, ...earlyPrelims }] : []),
        ];
        return { sections: sections.filter(({ fights }) => fights.length), sourceUrl };
      }
      case Organizer.PFL:
        return { sections: await getPflFightCard(sourceUrl), sourceUrl };
      case Organizer.KSW:
        return { sections: await getKswFightCard(sourceUrl), sourceUrl };
      case Organizer.ARES:
        return { sections: await getAresFightCard(sourceUrl), sourceUrl };
      case Organizer.CAGE_WARRIORS:
        return { sections: await getCageWarriorsFightCard(sourceUrl), sourceUrl };
      case Organizer.HEXAGONE:
        return url.pathname.startsWith("/wp-content/uploads/")
          ? { sections: [], imageUrl: sourceUrl, sourceUrl }
          : { sections: await getHexagoneFightCard(sourceUrl), sourceUrl };
    }
  } catch (error) {
    console.error(`Fight card unavailable for ${organizer}`, error);
    return { sections: [], sourceUrl, unavailable: true };
  }
}
