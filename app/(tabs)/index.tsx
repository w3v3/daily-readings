import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  fetchBundle,
  findDaily,
  findWeekly,
  inSydney,
  todaySydneyIso,
  type Bundle,
  type DailyEntry,
  type WeeklyEntry,
} from "../../lib/readings";

type TabKey = "weekly" | "stoic" | "dad" | "journal";

export default function DailyReadings() {
  const [tab, setTab] = useState<TabKey>("weekly"); // weekly at far left
  const [dateIso, setDateIso] = useState<string>(todaySydneyIso());
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [usingSamples, setUsingSamples] = useState<string[]>([]); // list of sources using samples
  const [newWeekly, setNewWeekly] = useState<boolean>(false);

  // Load data from remote (or samples)
  useEffect(() => {
    (async () => {
      const { data, sampleFor } = await fetchBundle();
      setBundle(data);
      setUsingSamples(sampleFor);
    })();
  }, []);

  // Compute entries for the chosen date
  const entry = useMemo(() => {
    if (!bundle) return null;
    switch (tab) {
      case "stoic":
        return findDaily(bundle.stoic, dateIso);
      case "dad":
        return findDaily(bundle.dad, dateIso);
      case "journal":
        return findDaily(bundle.journal, dateIso);
      case "weekly":
      default:
        return findWeekly(bundle.weekly, dateIso);
    }
  }, [bundle, tab, dateIso]);

  // "NEW" dot for weekly tab: show only when viewing *today* and
  // today's week start !== lastSeenWeekStart in storage.
  useEffect(() => {
    if (!bundle) return;
    const todayIso = todaySydneyIso();
    const todaysWeekly = findWeekly(bundle.weekly, todayIso) as WeeklyEntry | null;
    if (!todaysWeekly) {
      setNewWeekly(false);
      return;
    }
    (async () => {
      const last = await AsyncStorage.getItem("lastSeenWeeklyStart");
      setNewWeekly(last !== todaysWeekly.start);
    })();
  }, [bundle]);

  // When user switches to Weekly *on today's date*, mark as seen.
  useEffect(() => {
    (async () => {
      if (!bundle || tab !== "weekly") return;
      const todayIso = todaySydneyIso();
      if (dateIso !== todayIso) return;
      const current = findWeekly(bundle.weekly, todayIso) as WeeklyEntry | null;
      if (!current) return;
      await AsyncStorage.setItem("lastSeenWeeklyStart", current.start);
      setNewWeekly(false);
    })();
  }, [tab, dateIso, bundle]);

  const changeDay = (delta: number) => {
    const d = new Date(dateIso + "T00:00:00");
    d.setDate(d.getDate() + delta);
    const { iso } = inSydney(d);
    setDateIso(iso);
  };

  // Simple “pick date” helper for web; native can be added later with DateTimePicker
  const pickDateWeb = async () => {
    if (Platform.OS !== "web") return;
    // eslint-disable-next-line no-alert
    const s = window.prompt("Enter date (YYYY-MM-DD)", dateIso);
    if (!s) return;
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) setDateIso(s);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Daily Readings</Text>
      </View>

      {/* Tabs (Weekly far left) */}
      <View style={styles.tabs}>
        <Tab label="Weekly" active={tab === "weekly"} onPress={() => setTab("weekly")} dot={newWeekly} />
        <Tab label="Daily Stoic" active={tab === "stoic"} onPress={() => setTab("stoic")} />
        <Tab label="Daily Dad" active={tab === "dad"} onPress={() => setTab("dad")} />
        <Tab label="Journal" active={tab === "journal"} onPress={() => setTab("journal")} />
      </View>

      {/* Date selector */}
      <View style={styles.dateRow}>
        <Pressable onPress={() => changeDay(-1)} style={styles.navBtn}>
          <Text style={styles.navBtnText}>◀</Text>
        </Pressable>
        <Pressable onPress={pickDateWeb} style={styles.dateChip}>
          <Text style={styles.dateChipText}>
            {new Intl.DateTimeFormat("en-AU", {
              weekday: "long",
              year: "numeric",
              month: "long",
              day: "numeric",
              timeZone: "Australia/Sydney",
            }).format(new Date(dateIso + "T00:00:00"))}
          </Text>
          {Platform.OS === "web" && <Text style={styles.dateHelp}>(click to change)</Text>}
        </Pressable>
        <Pressable onPress={() => changeDay(1)} style={styles.navBtn}>
          <Text style={styles.navBtnText}>▶</Text>
        </Pressable>
      </View>

      {/* “Using samples” notice (only if any source fell back) */}
      {usingSamples.length > 0 && (
        <View style={styles.cardWarn}>
          <Text style={styles.cardTitle}>Using sample content</Text>
          <Text style={styles.body}>
            We couldn’t load: {usingSamples.join(", ")}. Showing built-in samples so you can keep testing.
          </Text>
        </View>
      )}

      {/* Content */}
      <ScrollView style={styles.card}>
        {entry ? (
          <>
            {"title" in entry && entry.title ? (
              <Text style={styles.entryTitle}>{(entry as DailyEntry | WeeklyEntry).title}</Text>
            ) : null}
            <Text style={styles.entryBody}>{entry.text}</Text>
          </>
        ) : (
          <>
            <Text style={styles.cardTitle}>No entry found — just chill today</Text>
            <Text style={styles.body}>
              Try another date, or check your JSON format. Daily items can be "YYYY-MM-DD" or "MM-DD". Weekly items
              should have a{" "}
              <Text style={{ fontFamily: "Merriweather_700Bold" }}>'start'</Text> date "YYYY-MM-DD". We lock to the
              Australia/Sydney timezone.
            </Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Tab({
  label,
  active,
  onPress,
  dot,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  dot?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.tab, active && styles.tabActive]}>
      <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
      {dot ? <View style={styles.newDot} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#faf7f2" },
  headerRow: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  title: { fontFamily: "Merriweather_700Bold", fontSize: 22, color: "#2c2a28" },
  tabs: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  tab: {
    position: "relative",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: "#ebe5dd",
  },
  tabActive: { backgroundColor: "#d9cfc2" },
  tabText: { fontFamily: "Merriweather_400Regular", color: "#453f38" },
  tabTextActive: { fontFamily: "Merriweather_700Bold" },
  newDot: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: "#d23",
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
  },
  navBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: "#eee5dc",
  },
  navBtnText: { fontSize: 16, fontFamily: "Merriweather_700Bold" },
  dateChip: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#efe7dd",
  },
  dateChipText: { textAlign: "center", fontFamily: "Merriweather_700Bold" },
  dateHelp: { textAlign: "center", fontSize: 12, marginTop: 2, fontFamily: "Merriweather_400Regular", color: "#6b6259" },
  card: {
    margin: 12,
    borderRadius: 16,
    backgroundColor: "#fff",
    padding: 16,
    borderWidth: 1,
    borderColor: "#efe7dd",
  },
  cardWarn: {
    marginHorizontal: 12,
    marginTop: 12,
    borderRadius: 16,
    backgroundColor: "#fff5f4",
    padding: 16,
    borderWidth: 1,
    borderColor: "#f1d1cd",
  },
  cardTitle: { fontFamily: "Merriweather_700Bold", fontSize: 16, marginBottom: 6 },
  body: { fontFamily: "Merriweather_400Regular", color: "#403a33" },
  entryTitle: { fontFamily: "Merriweather_700Bold", fontSize: 18, marginBottom: 10 },
  entryBody: { fontFamily: "Merriweather_400Regular", lineHeight: 24, fontSize: 16, color: "#26221e" },
});
