export type DailyEntry = { date: string; title?: string; text: string };
export type WeeklyEntry = { start: string; title?: string; text: string };
export type Bundle = {
  stoic: DailyEntry[];
  dad: DailyEntry[];
  journal: DailyEntry[];
  weekly: WeeklyEntry[];
};

const SAMPLE: Bundle = {
  stoic: [
    { date: "06-20", title: "Sample Stoic", text: "Courage is grace under pressure." },
    { date: "2025-06-21", title: "Sample Stoic 2", text: "Control what you can, accept what you can’t." },
  ],
  dad: [
    { date: "06-20", title: "Sample Dad", text: "Show up today. That’s most of parenting." },
    { date: "2025-06-21", title: "Sample Dad 2", text: "Be kind. They notice." },
  ],
  journal: [
    { date: "06-20", title: "Prompt", text: "What small act of bravery can I do today?" },
    { date: "2025-06-21", title: "Prompt", text: "What am I grateful for right now?" },
  ],
  weekly: [
    {
      start: "2025-06-16",
      title: "Sample Week",
      text: "Theme: Patience. Practice one slow thing every day.",
    },
    {
      start: "2025-06-23",
      title: "Another Week",
      text: "Theme: Attention. Notice your breathing three times daily.",
    },
  ],
};

// Util: format a JS Date as Sydney calendar fields
export function inSydney(date = new Date(), tz = "Australia/Sydney") {
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")!.value;
  const m = parts.find((p) => p.type === "month")!.value;
  const d = parts.find((p) => p.type === "day")!.value;
  return { iso: `${y}-${m}-${d}`, md: `${m}-${d}`, y, m, d };
}

export const todaySydneyIso = () => inSydney(new Date()).iso;

// Try to fetch remote JSON; fall back to samples when missing
export async function fetchBundle(): Promise<{ data: Bundle; sampleFor: string[] }> {
  const urls = {
    stoic: process.env.EXPO_PUBLIC_STOIC_URL,
    dad: process.env.EXPO_PUBLIC_DAD_URL,
    journal: process.env.EXPO_PUBLIC_JOURNAL_URL,
    weekly: process.env.EXPO_PUBLIC_WEEKLY_URL,
  } as const;

  const sampleFor: string[] = [];
  async function fetchJsonOr<T>(name: keyof Bundle, sample: T): Promise<T> {
    const url = urls[name];
    if (!url) {
      sampleFor.push(name);
      return sample as T;
    }
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    } catch (_e) {
      sampleFor.push(name);
      return sample as T;
    }
  }

  const [stoic, dad, journal, weekly] = await Promise.all([
    fetchJsonOr("stoic", SAMPLE.stoic),
    fetchJsonOr("dad", SAMPLE.dad),
    fetchJsonOr("journal", SAMPLE.journal),
    fetchJsonOr("weekly", SAMPLE.weekly),
  ]);

  return { data: { stoic, dad, journal, weekly }, sampleFor };
}

// Finders
export function findDaily(list: DailyEntry[], dateIso: string): DailyEntry | null {
  // Accept "YYYY-MM-DD" or "MM-DD" formats in source data.
  const { md } = inSydney(new Date(dateIso + "T00:00:00"));
  const byIso = list.find((e) => e.date === dateIso);
  if (byIso) return byIso;
  const byMd = list.find((e) => e.date === md);
  return byMd ?? null;
}

// Normalize any incoming weekly structure to an array of { start, ... }
function toWeeklyArray(input: any): any[] {
  if (Array.isArray(input)) return input;

  if (input && typeof input === "object") {
    // { weeks: [...] }
    if (Array.isArray((input as any).weeks)) return (input as any).weeks as any[];

    // { "YYYY-MM-DD": {...}, "YYYY-MM-DD": {...} }
    const keys = Object.keys(input).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k));
    if (keys.length) return keys.map(k => ({ start: k, ...(input as any)[k] }));
  }

  return [];
}

// Picks the last weekly entry whose `start` <= selected date (no “week starts Monday” assumption)
export function findWeekly(listLike: any, dateIso: string): WeeklyEntry | null {
  const list: WeeklyEntry[] = toWeeklyArray(listLike)
    .filter((w: any) => typeof w?.start === "string" && /^\d{4}-\d{2}-\d{2}$/.test(w.start))
    .sort((a: any, b: any) => a.start.localeCompare(b.start));

  let best: WeeklyEntry | null = null;
  for (const w of list) {
    if (w.start <= dateIso) best = w;
  }
  return best;
}


  let best: WeeklyEntry | null = null;
  for (const w of candidates) {
    if (w.start <= dateIso) best = w;
  }
  return best;
}

