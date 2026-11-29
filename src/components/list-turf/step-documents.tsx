import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, ZoomOut } from "react-native-reanimated";

import { TextField } from "@/components/form/text-field";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { isPhotoLicence, PDF_HINT } from "@/lib/doc-check";
import { uploadLicence, uploadTurfPhoto } from "@/lib/owner";
import { supabase } from "@/lib/supabase";
import type { FormState } from "@/lib/turf-form";
import { mediaUrl } from "@/lib/turfs";

type Props = {
  form: FormState;
  update: (changes: Partial<FormState>) => void;
  ownerId: string;
};

const MAX_PHOTOS = 3;

// Step 4: licence number, licence file (private bucket), 1-3 photos (public).
// Files upload as soon as they're picked, so Submit only sends their paths.
export function StepDocuments({ form, update, ownerId }: Props) {
  const [licenceName, setLicenceName] = useState<string | null>(null);
  const [uploadingLicence, setUploadingLicence] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pickLicence() {
    setError(null);
    // One picker for both: a photo of the licence or a PDF.
    const result = await DocumentPicker.getDocumentAsync({
      type: ["image/jpeg", "image/png", "application/pdf"],
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;
    const file = result.assets[0];
    setUploadingLicence(true);
    try {
      const path = await uploadLicence(ownerId, {
        uri: file.uri,
        mimeType: file.mimeType,
        size: file.size,
        name: file.name,
      });
      // Replacing a licence: remove the old file so it doesn't linger.
      if (form.licencePath) await supabase.storage.from("licences").remove([form.licencePath]);
      update({ licencePath: path });
      setLicenceName(file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploadingLicence(false);
    }
  }

  async function pickPhotos() {
    setError(null);
    const remaining = MAX_PHOTOS - form.photoPaths.length;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: remaining > 1,
      selectionLimit: remaining,
      quality: 0.7, // smaller files, still sharp on a phone
    });
    if (result.canceled) return;
    setUploadingPhotos(true);
    try {
      const paths: string[] = [];
      for (const asset of result.assets.slice(0, remaining)) {
        paths.push(
          await uploadTurfPhoto(ownerId, {
            uri: asset.uri,
            mimeType: asset.mimeType,
            size: asset.fileSize,
            name: asset.fileName,
          })
        );
      }
      update({ photoPaths: [...form.photoPaths, ...paths] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploadingPhotos(false);
    }
  }

  async function removePhoto(path: string) {
    update({ photoPaths: form.photoPaths.filter((p) => p !== path) });
    await supabase.storage.from("media").remove([path]); // your own folder only (security rules)
  }

  return (
    <View style={styles.wrapper}>
      <TextField
        label="Trade licence number"
        icon="card-account-details-outline"
        value={form.licenceNumber}
        onChangeText={(t) => update({ licenceNumber: t.toUpperCase() })}
        autoCapitalize="characters"
        placeholder="e.g. ATP/TL/2026/1234"
        maxLength={30}
      />

      <View style={styles.section}>
        <Text style={styles.label}>LICENCE FILE (PHOTO OR PDF)</Text>
        <PressableScale
          style={[styles.uploadBox, form.licencePath && styles.uploadBoxDone]}
          onPress={pickLicence}
          disabled={uploadingLicence}
        >
          {uploadingLicence ? (
            <ActivityIndicator color={colors.accent} />
          ) : (
            <MaterialCommunityIcons
              name={form.licencePath ? "file-check-outline" : "file-upload-outline"}
              size={28}
              color={colors.accent}
            />
          )}
          <View style={styles.uploadText}>
            <Text style={styles.uploadTitle}>
              {uploadingLicence ? "Uploading..." : form.licencePath ? "Licence uploaded" : "Upload licence"}
            </Text>
            <Text style={styles.uploadSub} numberOfLines={1}>
              {form.licencePath
                ? `${licenceName ?? "File saved"} · tap to replace`
                : "Stored privately. Only you can view it."}
            </Text>
          </View>
        </PressableScale>
        {/* Photos are read by the document check; PDFs are stored but not checked. */}
        <Text style={[styles.hint, form.licencePath && !isPhotoLicence(form.licencePath) && styles.hintWarn]}>
          {form.licencePath && !isPhotoLicence(form.licencePath)
            ? PDF_HINT
            : "A clear photo (JPG/PNG) is checked automatically for the Documents checked badge."}
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>
          PHOTOS ({form.photoPaths.length}/{MAX_PHOTOS})
        </Text>
        <View style={styles.photoRow}>
          {form.photoPaths.map((path) => (
            <Animated.View key={path} entering={FadeIn.duration(250)} exiting={ZoomOut.duration(150)}>
              <Image source={{ uri: mediaUrl(path) }} style={styles.photo} contentFit="cover" />
              <Pressable style={styles.removeButton} onPress={() => removePhoto(path)} hitSlop={8}>
                <MaterialCommunityIcons name="close" size={14} color={colors.text} />
              </Pressable>
            </Animated.View>
          ))}
          {form.photoPaths.length < MAX_PHOTOS ? (
            <PressableScale style={styles.addPhoto} onPress={pickPhotos} disabled={uploadingPhotos}>
              {uploadingPhotos ? (
                <ActivityIndicator color={colors.accent} />
              ) : (
                <MaterialCommunityIcons name="image-plus" size={28} color={colors.accent} />
              )}
            </PressableScale>
          ) : null}
        </View>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const PHOTO = 92;

const styles = StyleSheet.create({
  wrapper: {
    gap: 18,
  },
  section: {
    gap: spacing.xs,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
    letterSpacing: 1,
  },
  uploadBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderRadius: radius.md,
    padding: spacing.lg,
  },
  uploadBoxDone: {
    borderColor: colors.accent,
    borderStyle: "solid",
  },
  uploadText: {
    flex: 1,
    gap: 2,
  },
  uploadTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
  uploadSub: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  hint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  hintWarn: {
    color: colors.accent,
    fontWeight: "700",
  },
  photoRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  photo: {
    width: PHOTO,
    height: PHOTO,
    borderRadius: radius.md,
  },
  removeButton: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    backgroundColor: "rgba(0,0,0,0.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  addPhoto: {
    width: PHOTO,
    height: PHOTO,
    borderRadius: radius.md,
    borderColor: colors.border,
    borderWidth: 1.5,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
  },
});
