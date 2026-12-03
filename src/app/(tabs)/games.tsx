import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import Animated, { SlideInLeft, SlideInRight } from "react-native-reanimated";

import { IconTabs } from "@/components/feed/posts-section";
import { MyGamesView } from "@/components/games/my-games-view";
import { TournamentsView } from "@/components/tournaments/tournaments-view";
import { colors, spacing } from "@/constants/theme";

type Half = "mine" | "tournaments";

// Player tab "Games": My games | Tournaments on one slim bar. The choice
// lives in the link (?view=tournaments), so other screens can open either
// half. Switching slides the new half in from its side.
export default function GamesTab() {
  const params = useLocalSearchParams<{ view?: string }>();
  const view: Half = params.view === "tournaments" ? "tournaments" : "mine";
  const show = (v: Half) => router.setParams({ view: v === "tournaments" ? "tournaments" : undefined });

  return (
    <View style={styles.screen}>
      <View style={styles.bar}>
        <IconTabs
          value={view}
          onChange={show}
          options={[
            { value: "mine", icon: "calendar-check-outline", label: "My games" },
            { value: "tournaments", icon: "trophy-outline", label: "Tournaments" },
          ]}
        />
      </View>
      <Animated.View key={view} entering={(view === "tournaments" ? SlideInRight : SlideInLeft).duration(240)} style={styles.flex1}>
        {view === "mine" ? <MyGamesView onTournaments={() => show("tournaments")} /> : <TournamentsView />}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    overflow: "hidden", // the sliding half stays inside the screen
  },
  bar: {
    paddingHorizontal: spacing.lg,
  },
  flex1: {
    flex: 1,
  },
});
