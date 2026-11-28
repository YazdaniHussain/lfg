import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { CheckEmailNotice } from "@/components/check-email-notice";
import { AuthHeader } from "@/components/form/auth-header";
import { FormScreen } from "@/components/form/form-screen";
import { PrimaryButton } from "@/components/form/primary-button";
import { TextField } from "@/components/form/text-field";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { supabase } from "@/lib/supabase";
import { useFinishAuth } from "@/lib/use-finish-auth";
import {
  friendlyAuthError,
  validateEmail,
  validateFullName,
  validateMobile,
  validatePassword,
} from "@/lib/validation";

export default function OwnerSignupScreen() {
  const { back } = useLocalSearchParams<{ back?: string }>();
  const { start: finishAuth, finishing } = useFinishAuth(back);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mobile, setMobile] = useState(""); // 10 digits, without +91

  const [showErrors, setShowErrors] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false);

  const errors = {
    fullName: validateFullName(fullName),
    email: validateEmail(email),
    password: validatePassword(password),
    mobile: validateMobile(mobile),
  };
  const hasErrors = Object.values(errors).some((e) => e !== null);

  async function handleSignup() {
    setShowErrors(true);
    setFormError(null);
    if (hasErrors) return;

    setSubmitting(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          role: "owner",
          full_name: fullName.trim(),
          phone: `+91${mobile}`, // stored as +91XXXXXXXXXX
        },
      },
    });
    setSubmitting(false);

    if (error) {
      setFormError(friendlyAuthError(error.message));
      return;
    }
    if (!data.session) {
      setNeedsEmailConfirm(true);
      return;
    }
    finishAuth();
  }

  if (needsEmailConfirm) {
    return <CheckEmailNotice email={email.trim()} />;
  }

  return (
    <FormScreen>
      <AuthHeader
        badgeIcon="soccer-field"
        badge="TURF OWNER"
        title="Fill every"
        accent="slot."
        subtitle="List your turf and let players fill the empty spots."
        watermark="trophy-outline"
      />

      {/* Tells owners up front how fake listings are stopped (the checks run in Step 8). */}
      <Appear index={3}>
        <View style={styles.infoCard}>
          <MaterialCommunityIcons name="shield-check-outline" size={22} color={colors.accent} />
          <Text style={styles.infoText}>
            Each turf you list needs its trade licence and exact location. Turfs go live only after
            automatic checks.
          </Text>
        </View>
      </Appear>

      <Appear index={4}>
        <TextField
          label="Full name"
          icon="account-outline"
          value={fullName}
          onChangeText={setFullName}
          placeholder="e.g. Suresh Reddy"
          autoComplete="name"
          error={showErrors ? errors.fullName : null}
        />
      </Appear>
      <Appear index={5}>
        <TextField
          label="Email"
          icon="email-outline"
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          error={showErrors ? errors.email : null}
          hint="One email per account. Another LFG account? A Gmail alias like you+turf@gmail.com still reaches your inbox."
        />
      </Appear>
      <Appear index={6}>
        <TextField
          label="Password"
          icon="lock-outline"
          value={password}
          onChangeText={setPassword}
          placeholder="At least 8 characters"
          secureTextEntry
          autoComplete="new-password"
          error={showErrors ? errors.password : null}
        />
      </Appear>
      <Appear index={7}>
        <TextField
          label="Mobile number"
          icon="phone-outline"
          value={mobile}
          // Keep digits only, so pasted spaces or dashes don't break the check.
          onChangeText={(text) => setMobile(text.replace(/\D/g, ""))}
          placeholder="98765 43210"
          prefix="+91"
          keyboardType="number-pad"
          maxLength={10}
          error={showErrors || mobile.length === 10 ? errors.mobile : null}
          hint="Only used for your account. Never shown to players."
        />
      </Appear>

      {formError ? <Text style={styles.error}>{formError}</Text> : null}

      <Appear index={8}>
        <PrimaryButton
          title="Create owner account"
          onPress={handleSignup}
          loading={submitting || finishing}
        />
      </Appear>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  infoCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderLeftColor: colors.accent,
    borderLeftWidth: 3,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  infoText: {
    flex: 1,
    color: colors.textMuted,
    fontSize: fontSize.md,
    lineHeight: 20,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
  },
});
