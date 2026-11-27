export const MAIN_CARD = "Carte principale";
export const PRELIMS = "Carte préliminaire";
export const EARLY_PRELIMS = "Premiers préliminaires";
export const FIGHT_CARD = "Combats";

export function webUrl(value: string | undefined, base: string) {
  if (!value?.trim()) return undefined;

  try {
    const url = new URL(value, base);
    if (url.protocol === "https:" && !url.username && !url.password) {
      return url.href;
    }
  } catch {
    return undefined;
  }
}

export async function fetchCardPage(url: string, options?: RequestInit) {
  const response = await fetch(url, {
    next: options?.cache === "no-store" ? undefined : { revalidate: 60 },
    ...options,
    redirect: "error",
  });
  if (!response.ok) {
    throw new Error(`Fight card source returned ${response.status}`);
  }
  return response;
}

export function validDate(value: string | undefined) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

const countries = new Intl.DisplayNames("fr", { type: "region", fallback: "none" });

export function flagCountry(url: string | undefined) {
  const code = url?.match(/\/([a-z]{2})\.(?:png|svg|jpe?g)(?:\?|$)/i)?.[1];
  return code ? countries.of(code.toUpperCase()) : undefined;
}
