import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { FormScreen } from "@/components/form/form-screen";
import { PrimaryButton } from "@/components/form/primary-button";
import { SegmentedControl } from "@/components/form/segmented-control";
import { TextField } from "@/components/form/text-field";
import { GENDER_OPTIONS, type Gender } from "@/constants/profile-options";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth, type Profile } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useUsernameCheck } from "@/lib/use-username-check";
import { validateFullName, validateMobile } from "@/lib/validation";

export default function EditProfileScreen() {
  const { profile } = useAuth();

  if (!profile) {
    return <Text style={styles.missing}>Log in to edit your profile.</Text>;
  }
  // A separate component so the form's starting values come from a loaded profile.
  return <EditProfileForm profile={profile} />;
}

function EditProfileForm({ profile }: { profile: Profile }) {
  const { refreshProfile, session } = useAuth();
  const isOwner = profile.role === "owner";

  // Start with the current values.
  const [fullName, setFullName] = useState(profile.full_name);
  const [username, setUsername] = useState(profile.username ?? "");
  const usernameCheck = useUsernameCheck(username, profile.username);
  const [gender, setGender] = useState<Gender | null>(profile.gender);
  const [mobile, setMobile] = useState((profile.phone ?? "").replace(/^\+91/, ""));
  const [bio, setBio] = useState(profile.bio ?? "");

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const errors = isOwner
    ? { fullName: validateFullName(fullName), mobile: validateMobile(mobile) }
    : {
        fullName: validateFullName(fullName),
        username: usernameCheck.error,
        gender: gender ? null : "Pick one",
      };
  const hasErrors = Object.values(errors).some((e) => e !== null);

  async function handleSave() {
    setFormError(null);
    if (hasErrors) return;
    if (!isOwner && !usernameCheck.isFree) {
      setFormError("Still checking the username, try again in a second.");
      return;
    }

    // Only the columns this role uses. "role" can't be changed: the database
    // doesn't allow updating that column at all.
    const changes = isOwner
      ? { full_name: fullName.trim(), phone: `+91${mobile}`, bio: bio.trim() || null }
      : { full_name: fullName.trim(), username, gender, bio: bio.trim() || null };

    setSaving(true);
    const { error } = await supabase.from("profiles").update(changes).eq("id", profile.id);
    if (error) {
      setSaving(false);
      // 23505 = unique violation: someone took the username a moment ago.
      setFormError(error.code === "23505" ? "That username was just taken. Try another." : error.message);
      return;
    }
    await refreshProfile();
    router.back();
  }

  return (
    <FormScreen>
      <TextField
        label="Full name"
        value={fullName}
        onChangeText={setFullName}
        autoComplete="name"
        error={errors.fullName}
      />

      {isOwner ? (
        <TextField
          label="Mobile number"
          value={mobile}
          onChangeText={(text) => setMobile(text.replace(/\D/g, ""))}
          prefix="+91"
          keyboardType="number-pad"
          maxLength={10}
          error={"mobile" in errors ? errors.mobile : null}
          hint="Only used for your account. Never shown to players."
        />
      ) : (
        <>
          <TextField
            label="Username"
            value={username}
            onChangeText={(text) => {
              setUsername(text.toLowerCase().trim());
              usernameCheck.markChecking();
            }}
            prefix="@"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={20}
            error={usernameCheck.error}
            hint={usernameCheck.hint}
            hintOk={usernameCheck.isFree}
          />
          <SegmentedControl label="Gender" options={GENDER_OPTIONS} value={gender} onChange={setGender} />
        </>
      )}

      <TextField
        label={`Bio (${bio.length}/160)`}
        value={bio}
        onChangeText={setBio}
        placeholder={isOwner ? "About your turfs" : "e.g. Weekend cricketer, left-arm spin"}
        multiline
        maxLength={160} // same limit as the database
      />

      {/* Your login email: only you see it here (never shown to anyone else). */}
      <View style={styles.emailBox}>
        <Text style={styles.emailLabel}>Email (login)</Text>
        <Text style={styles.emailValue}>{session?.user.email ?? "-"}</Text>
        <Text style={styles.emailHint}>Only you can see this. It can&apos;t be changed here.</Text>
      </View>

      {formError ?<Text style={styles.error}>{formError}</Text> : null}

      <PrimaryButton title="Save changes" onPress={handleSave} loading={saving} disabled={hasErrors} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  missing: {
    flex: 1,
    backgroundColor: colors.background,
    color: colors.textMuted,
    fontSize: fontSize.lg,
    textAlign: "center",
    paddingTop: 80,
  },
  emailBox: {
    gap: 2,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  emailLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  emailValue: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  emailHint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
  },
});
