import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";

import { Avatar } from "@/components/avatar";
import { PressableScale } from "@/components/pressable-scale";
import { StoryRing, useStoryRing } from "@/components/stories/story-ring";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { fetchOwnerProfile, type OwnerProfile } from "@/lib/owner-profile";

// "Owned by Ravi Kumar ›" on a turf page: opens the owner's public profile.
export function OwnerLink({ ownerId }: { ownerId: string }) {
  const [owner, setOwner] = useState<OwnerProfile | null>(null);

  useEffect(() => {
    fetchOwnerProfile(ownerId)
      .then(setOwner)
      .catch(() => setOwner(null));
  }, [ownerId]);

  const story = useStoryRing({ userId: ownerId });

  if (!owner) return null;
  return (
    <PressableScale style={styles.row} onPress={() => router.push({ pathname: "/owner/[id]", params: { id: owner.id } })}>
      <StoryRing row={story} size={26}>
        <Avatar path={owner.avatar_path} name={owner.name} size={26} />
      </StoryRing>
      <Text style={styles.text} numberOfLines={1}>
        Owned by <Text style={styles.name}>{owner.name}</Text>
      </Text>
      <MaterialCommunityIcons name="chevron-right" size={18} color={colors.textMuted} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    alignSelf: "flex-start",
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: spacing.md,
    marginTop: spacing.xs,
  },
  text: {
    flexShrink: 1,
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  name: {
    color: colors.text,
    fontWeight: "800",
  },
});
