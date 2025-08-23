import { Merriweather_400Regular, Merriweather_700Bold, useFonts } from "@expo-google-fonts/merriweather";
import { addDays, compareAsc, isWithinInterval } from "date-fns";
import { format as tzFormat, utcToZonedTime, zonedTimeToUtc } from "date-fns-tz";
import { useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

/** ====== SETTINGS YOU CAN CHANGE LATER ====== */
const TIMEZONE = "Australia/Sydney"; // lock app logic to Sydney
const MISSING_TEXT = "no entry found — just chill today";
const JSON_URLS = {
  stoic:  "https://cdn.jsdelivr.net/gh/w3v3/wisdomApp@main/readings/stoic_readings.json",
  dad:    "https://cdn.jsdelivr.net/gh/w3v3/wisdomApp@main/readings/dad_readings.json",
  thought:"https://cdn.jsdelivr.net/gh/w3v3/wisdomApp@main/readings/thought_readings.json",
  week:   "https://cdn.jsdelivr.net/gh/w3v3/wisdomApp@main/readings/week_readings.json",
};
/** =========================================== */

function zonedNow() {
  return utcToZonedTime(new Date(), TIMEZONE);
}
function mmddKey(dateLike) {
  const z = utcToZonedTime(dateLike, TIMEZONE);
  return tzFormat(z, "MM-dd", { timeZone: TIMEZONE }); // keys like "08-23"
}
function ymd(dateLike) {
  const z = utcToZonedTime(dateLike, TIMEZONE);
  return tzFormat(z, "yyyy-MM-dd", { timeZone: TIMEZONE });
}

/** Fetch JSON safely (no crash on network) */
async function fetchJsonOrEmpty(url) {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch {
    return []; // fall back to empty
  }
}

/** Normalize possible shapes:
 * - [{ date, title?, text?/content? }]
 * - { "MM-DD": "...string..." } or { "MM-DD": { title?, text?/content? } }
 */
function normalizeEntries(raw) {
  if (Array.isArray(raw)) {
    return raw
      .map((e) => ({
        date: e?.date ?? e?.key ?? e?.MMDD ?? e?.mmdd,
        title: e?.title ?? "",
        text: e?.text ?? e?.content ?? "",
      }))
      .filter((e) => typeof e.date === "string");
  }
  if (raw && typeof raw === "object") {
    return Object.entries(raw).map(([k, v]) => {
      if (typeof v === "string") return { date: k, title: "", text: v };
      if (v && typeof v === "object")
        return { date: v.date ?? k, title: v.title ?? "", text: v.text ?? v.content ?? "" };
      return { date: k, title: "", text: String(v) };
    });
  }
  return [];
}

/** Find a daily entry by MM-DD key */
function findDaily(entries, key) {
  const hit = entries.find((e) => e.date === key || e.date?.slice(0, 5) === key);
  return hit ?? null;
}

/** Weekly logic:
 * Each weekly entry has an anchor date (MM-DD) that isn’t always Monday.
 * The entry is *current* for 7 days from its anchor, inclusive.
 * We consider anchors from either the current year or the previous year
 * to handle year-change (late Dec → early Jan) cleanly.
 */
function currentWeeklyEntry(weeklyEntries, selectedDateUTC) {
  const selectedZKey = mmddKey(selectedDateUTC);
  const selectedYear = Number(ymd(selectedDateUTC).slice(0, 4));

  const candidates = [];

  for (const w of weeklyEntries) {
    const key = w.date?.slice(0, 5);
    if (!key) continue;

    // make two candidate anchors: current year & previous year, at midnight Sydney
    const anchorUTC_thisYear = zonedTimeToUtc(`${selectedYear}-${key} 00:00:00`, TIMEZONE);
    const anchorUTC_prevYear = zonedTimeToUtc(`${selectedYear - 1}-${key} 00:00:00`, TIMEZONE);

    const intervals = [
      { start: anchorUTC_prevYear, end: addDays(anchorUTC_prevYear, 6), entry: w, anchorKey: key },
      { start: anchorUTC_thisYear, end: addDays(anchorUTC_thisYear, 6), entry: w, anchorKey: key },
    ];

    for (const iv of intervals) {
      if (isWithinInterval(selectedDateUTC, iv)) {
        candidates.push(iv);
      }
    }
  }

  if (candidates.length === 0) return { entry: null, isNewToday: false };

  // pick the most recent interval (max start)
  const chosen = candidates.reduce((a, b) => (compareAsc(a.start, b.start) >= 0 ? a : b));
  const isNewToday = mmddKey(chosen.start) === selectedZKey;
  return { entry: chosen.entry, isNewToday };
}

/** Small pretty tab button */
function TabButton({ active, onPress, label, showDot }) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.tabBtn, active && styles.tabBtnActive]}>
      <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
      {showDot ? <View style={styles.dot} /> : null}
    </TouchableOpacity>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    Merriweather_400Regular,
    Merriweather_700Bold,
  });

  const [loading, setLoading] = useState(true);
  const [all, setAll] = useState({ stoic: [], dad: [], thought: [], week: [] });

  // Selected “view” + “date”
  const [view, setView] = useState("week"); // "week" | "stoic" | "dad" | "thought"
  const [selectedDateUTC, setSelectedDateUTC] = useState(() =>
    // store *UTC* moment that corresponds to Sydney "now"
    zonedTimeToUtc(`${ymd(new Date())} 12:00:00`, TIMEZONE)
  );

  // Load all JSON once
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const [s, d, t, w] = await Promise.all([
        fetchJsonOrEmpty(JSON_URLS.stoic),
        fetchJsonOrEmpty(JSON_URLS.dad),
        fetchJsonOrEmpty(JSON_URLS.thought),
        fetchJsonOrEmpty(JSON_URLS.week),
      ]);
      if (!cancelled) {
        setAll({
          stoic: normalizeEntries(s),
          dad: normalizeEntries(d),
          thought: normalizeEntries(t),
          week: normalizeEntries(w),
        });
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const selKey = mmddKey(selectedDateUTC);

  const dailyStoic = useMemo(() => findDaily(all.stoic, selKey), [all.stoic, selKey]);
  const dailyDad = useMemo(() => findDaily(all.dad, selKey), [all.dad, selKey]);
  const dailyThought = useMemo(() => findDaily(all.thought, selKey), [all.thought, selKey]);

  const { entry: weekly, isNewToday } = useMemo(
    () => currentWeeklyEntry(all.week, selectedDateUTC),
    [all.week, selectedDateUTC]
  );

  function changeDay(delta) {
    const next = addDays(selectedDateUTC, delta);
    setSelectedDateUTC(next);
  }

  function renderCard(title, body) {
    return (
      <View style={styles.card}>
        {!!title && <Text style={styles.cardTitle}>{title}</Text>}
        <Text style={styles.cardBody}>{body || MISSING_TEXT}</Text>
      </View>
    );
  }

  if (!fontsLoaded || loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={{ marginTop: 12 }}>Loading…</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      {/* Tabs */}
      <View style={styles.tabsRow}>
        {/* weekly tab is far left, with a “new” dot if today hits anchor */}
        <TabButton label="Weekly" active={view === "week"} onPress={() => setView("week")} showDot={isNewToday} />
        <TabButton label="Stoic" active={view === "stoic"} onPress={() => setView("stoic")} />
        <TabButton label="Dad" active={view === "dad"} onPress={() => setView("dad")} />
        <TabButton label="Thought" active={view === "thought"} onPress={() => setView("thought")} />
      </View>

      {/* Date controls */}
      <View style={styles.dateRow}>
        <TouchableOpacity onPress={() => changeDay(-1)} style={styles.bumpBtn}>
          <Text style={styles.bumpText}>◀︎</Text>
        </TouchableOpacity>
        <View style={styles.datePill}>
          <Text style={styles.dateText}>{ymd(selectedDateUTC)} (Sydney)</Text>
        </View>
        <TouchableOpacity onPress={() => changeDay(+1)} style={styles.bumpBtn}>
          <Text style={styles.bumpText}>▶︎</Text>
        </TouchableOpacity>
      </View>

      {/* Content */}
      <ScrollView contentContainerStyle={styles.scrollPad}>
        {view === "week" &&
          renderCard(weekly?.title || "Weekly Entry", weekly?.text)}
        {view === "stoic" &&
          renderCard(dailyStoic?.title || "Daily Stoic", dailyStoic?.text)}
        {view === "dad" &&
          renderCard(dailyDad?.title || "Daily Dad", dailyDad?.text)}
        {view === "thought" &&
          renderCard(dailyThought?.title || "Journal Prompt", dailyThought?.text)}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#F7F5F1",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  tabsRow: {
    flexDirection: "row",
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 8,
  },
  tabBtn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: "#E7E2DA",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  tabBtnActive: {
    backgroundColor: "#3D2F23",
  },
  tabText: {
    fontFamily: "Merriweather_400Regular",
    fontSize: 14,
    color: "#3D2F23",
  },
  tabTextActive: {
    fontFamily: "Merriweather_700Bold",
    color: "white",
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#F97316",
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 12,
  },
  bumpBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#E7E2DA",
  },
  bumpText: {
    fontFamily: "Merriweather_700Bold",
    fontSize: 16,
    color: "#3D2F23",
  },
  datePill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#DED7CE",
  },
  dateText: {
    fontFamily: "Merriweather_700Bold",
    fontSize: 14,
    color: "#3D2F23",
  },
  scrollPad: {
    padding: 16,
    paddingBottom: 48,
  },
  card: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 18,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  cardTitle: {
    fontFamily: "Merriweather_700Bold",
    fontSize: 18,
    marginBottom: 8,
    color: "#2D241B",
  },
  cardBody: {
    fontFamily: "Merriweather_400Regular",
    fontSize: 16,
    lineHeight: 24,
    color: "#2D241B",
  },
});
