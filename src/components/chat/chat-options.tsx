import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { ChatHeader } from "@/lib/chat";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

const HOUR = 3600 * 1000;
export const MUTE_CHOICES = [
  { label: "Off", until: null },
  { label: "8 hours", until: () => new Date(Date.now() + 8 * HOUR).toISOString() },
  { label: "1 week", until: () => new Date(Date.now() + 7 * 24 * HOUR).toISOString() },
  { label: "Always", until: () => "infinity" },
] as const;
export const DISAPPEAR_CHOICES = [
  { label: "Off", seconds: null },
  { label: "24 hours", seconds: 86400 },
  { label: "7 days", seconds: 604800 },
  { label: "90 days", seconds: 7776000 },
] as const;

type Props = {
  header: ChatHeader;
  busy: boolean;
  now: number;
  onMute: (until: string | null) => void;
  onPin: (on: boolean) => void;
  onFavorite: (on: boolean) => void;
  onArchive: (on: boolean) => void;
  onLock: (on: boolean) => void;
  onReceipts: (on: boolean | null) => void;
  onDisappear: (seconds: number | null) => void;
};

// The chat's settings on its details page. Mute, pin, favourite, archive,
// lock and read receipts are only for you; disappearing messages are shared.
export function ChatOptions(p: Props) {
  const h = p.header;
  const mutedNow = !!h.muted_until && (h.muted_until === "infinity" || new Date(h.muted_until).getTime() > p.now);
  const muteIndex = !mutedNow ? 0 : h.muted_until === "infinity" ? 3 : -1; // -1 = a timed mute
  return (
    <View style={styles.wrap}>
      <Label
        icon={mutedNow ? "bell-off-outline" : "bell-outline"}
        text={mutedNow ? (h.muted_until === "infinity" ? "Muted" : "Muted for now") : "Mute"}
      />
      <Segments
        items={MUTE_CHOICES.map((c) => c.label)}
        selected={muteIndex >= 0 ? muteIndex : null}
        disabled={p.busy}
        onPick={(i) => {
          const c = MUTE_CHOICES[i];
          p.onMute(c.until ? c.until() : null);
        }}
      />

      <Row icon="pin-outline" text="Pin to the top of Chats" value={h.pinned} disabled={p.busy} onChange={p.onPin} />
      <Row icon="star-outline" text="Favourite" value={h.favorite} disabled={p.busy} onChange={p.onFavorite} />
      <Row icon="archive-outline" text="Archive" value={h.archived} disabled={p.busy} onChange={p.onArchive} />
      <Row icon="lock-outline" text="Lock this chat" value={h.locked} disabled={p.busy} onChange={p.onLock} />

      <Label icon="check-all" text={`Read receipts${h.receipts_shown ? "" : " (off in this chat)"}`} />
      <Segments
        items={["Default", "On", "Off"]}
        selected={h.my_receipts === null ? 0 : h.my_receipts ? 1 : 2}
        disabled={p.busy}
        onPick={(i) => p.onReceipts(i === 0 ? null : i === 1)}
      />

      <Label icon="timer-sand" text="Disappearing messages (both of you)" />
      <Segments
        items={DISAPPEAR_CHOICES.map((c) => c.label)}
        selected={DISAPPEAR_CHOICES.findIndex((c) => c.seconds === h.disappear_seconds)}
        disabled={p.busy}
        onPick={(i) => p.onDisappear(DISAPPEAR_CHOICES[i].seconds)}
      />
      <Text style={styles.hint}>New messages vanish after that time for both of you. Pitch Reports keep their own timer.</Text>
    </View>
  );
}

function Label({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.label}>
      <MaterialCommunityIcons name={icon} size={18} color={colors.accent} />
      <Text style={styles.labelText}>{text}</Text>
    </View>
  );
}

function Row({
  icon,
  text,
  value,
  disabled,
  onChange,
}: {
  icon: IconName;
  text: string;
  value: boolean;
  disabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      <MaterialCommunityIcons name={icon} size={18} color={colors.accent} />
      <Text style={[styles.labelText, styles.flex1]}>{text}</Text>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ false: colors.border, true: colors.accent }}
        thumbColor={colors.text}
      />
    </View>
  );
}

// A compact sliding-bar style choice.
function Segments({
  items,
  selected,
  disabled,
  onPick,
}: {
  items: readonly string[];
  selected: number | null;
  disabled: boolean;
  onPick: (i: number) => void;
}) {
  return (
    <View style={styles.segments}>
      {items.map((label, i) => (
        <Pressable key={label} disabled={disabled} onPress={() => onPick(i)} style={[styles.segment, selected === i && styles.segmentOn]}>
          <Text style={[styles.segmentText, selected === i && styles.segmentTextOn]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  label: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  labelText: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  flex1: {
    flex: 1,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  segments: {
    flexDirection: "row",
    backgroundColor: colors.background,
    borderRadius: radius.pill,
    padding: 3,
  },
  segment: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  segmentOn: {
    backgroundColor: colors.accent,
  },
  segmentText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "800",
  },
  segmentTextOn: {
    color: colors.onAccent,
  },
  hint: {
    color: colors.textMuted,
    fontSize: 11,
  },
});
