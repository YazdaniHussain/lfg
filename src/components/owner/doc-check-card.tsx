import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { PrimaryButton } from "@/components/form/primary-button";
import { DocCheckPill } from "@/components/owner/docs-badge";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { docCheckMessage, isPhotoLicence, PDF_HINT, PENDING_HINT, runDocCheck } from "@/lib/doc-check";
import { replaceLicence, type MyTurf } from "@/lib/owner";

type Props = {
  turf: MyTurf;
  ownerId: string;
  onChanged: () => void; // reload the turf after a check or a new upload
};

// The owner's "Document check" card: the result, what to fix, Re-check
// (max 3 a day) and "Upload new licence" (e.g. a sharper photo).
export function DocCheckCard({ turf, ownerId, onChanged }: Props) {
  const [busy, setBusy] = useState<"check" | "upload" | null>(null);
  const [note, setNote] = useState<string | null>(null); // the last action's message
  const [pending, setPending] = useState(false);

  const photo = isPhotoLicence(turf.licence_path);
  const pillStatus = busy === "check" ? "checking" : pending ? "pending" : turf.doc_check_status;

  async function check() {
    setBusy("check");
    setNote(null);
    setPending(false);
    try {
      const result = await runDocCheck(turf.id);
      if (result.status === "pending") {
        setPending(true);
        setNote(PENDING_HINT);
      } else if (result.status === "needs_photo") {
        setNote(PDF_HINT);
      } else {
        onChanged();
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't run the check.");
    } finally {
      setBusy(null);
    }
  }

  async function upload() {
    setNote(null);
    const picked = await DocumentPicker.getDocumentAsync({
      type: ["image/jpeg", "image/png", "application/pdf"],
      copyToCacheDirectory: true,
    });
    if (picked.canceled) return;
    const file = picked.assets[0];
    setBusy("upload");
    try {
      const path = await replaceLicence(ownerId, turf.id, {
        uri: file.uri,
        mimeType: file.mimeType,
        size: file.size,
        name: file.name,
      });
      onChanged();
      if (isPhotoLicence(path)) {
        await check(); // check the new photo straight away
      } else {
        setNote(PDF_HINT);
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy((b) => (b === "upload" ? null : b));
    }
  }

  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <MaterialCommunityIcons name="text-box-search-outline" size={20} color={colors.accent} />
        <Text style={[styles.title, styles.flex1]}>Document check</Text>
        <DocCheckPill status={pillStatus} />
      </View>

      <Text
        style={[
          styles.message,
          (turf.doc_check_status === "mismatch" || turf.doc_check_status === "unreadable") && styles.fix,
        ]}
      >
        {docCheckMessage(turf.doc_check_status, turf.doc_check_notes, turf.licence_path)}
      </Text>

      {note ? (
        <Animated.Text entering={FadeIn.duration(200)} style={styles.note}>
          {note}
        </Animated.Text>
      ) : null}

      <View style={styles.buttons}>
        {photo ? (
          <View style={styles.flex1}>
            <PrimaryButton
              title={turf.doc_check_status ? "Re-check" : "Check now"}
              variant="outline"
              onPress={check}
              loading={busy === "check"}
              disabled={busy !== null}
            />
          </View>
        ) : null}
        <View style={styles.flex1}>
          <PrimaryButton
            title={turf.licence_path ? "Upload new licence" : "Upload licence"}
            variant="outline"
            onPress={upload}
            loading={busy === "upload"}
            disabled={busy !== null}
          />
        </View>
      </View>
      <Text style={styles.small}>
        A clear photo (JPG/PNG) is read automatically and compared with your details. Up to 3 checks a day.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing.sm,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    paddingTop: spacing.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  message: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  fix: {
    color: colors.text,
    backgroundColor: colors.dangerSurface,
    borderRadius: radius.md,
    padding: spacing.md,
    overflow: "hidden",
  },
  note: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  buttons: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  small: {
    color: colors.textMuted,
    fontSize: 12,
  },
});
