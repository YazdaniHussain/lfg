import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";

import { CheckEmailNotice } from "@/components/check-email-notice";
import { FormScreen } from "@/components/form/form-screen";
import { PrimaryButton } from "@/components/form/primary-button";
import { TextField } from "@/components/form/text-field";
import { colors, fontSize } from "@/constants/theme";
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
      <Text style={styles.title}>List your turf on LFG</Text>

      <TextField
        label="Full name"
        value={fullName}
        onChangeText={setFullName}
        placeholder="e.g. Suresh Reddy"
        autoComplete="name"
        error={showErrors ? errors.fullName : null}
      />
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        error={showErrors ? errors.email : null}
      />
      <TextField
        label="Password"
        value={password}
        onChangeText={setPassword}
        placeholder="At least 8 characters"
        secureTextEntry
        autoComplete="new-password"
        error={showErrors ? errors.password : null}
      />
      <TextField
        label="Mobile number"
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

      {formError ? <Text style={styles.error}>{formError}</Text> : null}

      <PrimaryButton
        title="Create owner account"
        onPress={handleSignup}
        loading={submitting || finishing}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  title: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
  },
});
