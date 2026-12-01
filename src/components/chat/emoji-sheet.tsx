import EmojiPicker from "rn-emoji-keyboard";

import { colors } from "@/constants/theme";

// Every emoji (all categories, search, skin tones, recently used), in the
// app's theme. Used for reactions ("+" on the long-press bar).
export function EmojiSheet({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (emoji: string) => void }) {
  return (
    <EmojiPicker
      open={open}
      onClose={onClose}
      onEmojiSelected={(e) => onPick(e.emoji)}
      enableSearchBar
      enableRecentlyUsed
      categoryPosition="top"
      theme={{
        backdrop: "#00000088",
        knob: colors.border,
        container: colors.card,
        header: colors.text,
        skinTonesContainer: colors.background,
        category: { icon: colors.textMuted, iconActive: colors.onAccent, container: colors.background, containerActive: colors.accent },
        search: { background: colors.background, text: colors.text, placeholder: colors.textMuted, icon: colors.textMuted },
        emoji: { selected: colors.accentSurface },
      }}
    />
  );
}
