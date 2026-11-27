import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";

import { Appear } from "@/components/appear";
import { AuthHeader } from "@/components/form/auth-header";
import { FormScreen } from "@/components/form/form-screen";
import { PrimaryButton } from "@/components/form/primary-button";
import { TextField } from "@/components/form/text-field";
import { colors, fontSize, spacing } from "@/constants/theme";
import { supabase } from "@/lib/supabase";
import { useFinishAuth } from "@/lib/use-finish-auth";
import { friendlyAuthError, validateEmail } from "@/lib/validation";

export default function LoginScreen() {
  // back: how many screens to go back after logging in (set by the book/join screens).
  const { back } = useLocalSearchParams<{ back?: string }>();
  const { start: finishAuth, finishing } = useFinishAuth(back);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin() {
    if (validateEmail(email) || password.length === 0) {
      setError("Enter your email and password.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setSubmitting(false);
    if (authError) {
      setError(friendlyAuthError(authError.message));
      return;
    }
    finishAuth();
  }

  return (
    <FormScreen>
      <AuthHeader
        badgeIcon="lightning-bolt"
        badge="LET'S GO"
        title="Welcome"
        accent="back."
        subtitle="Log in and get back on the turf."
        watermark="soccer"
      />

      <Appear index={3}>
        <TextField
          label="Email"
          icon="email-outline"
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
        />
      </Appear>
      <Appear index={4}>
        <TextField
          label="Password"
          icon="lock-outline"
          value={password}
          onChangeText={setPassword}
          placeholder="Your password"
          secureTextEntry
          autoComplete="password"
          onSubmitEditing={handleLogin}
        />
      </Appear>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Appear index={5}>
        <PrimaryButton title="Log in" onPress={handleLogin} loading={submitting || finishing} />
      </Appear>

      <Pressable
        style={styles.linkRow}
        onPress={() =>
          // From here sign-up is one screen deeper, so go back one extra step afterwards.
          router.push({
            pathname: "/signup/player",
            params: back ? { back: String(Number(back) + 1) } : {},
          })
        }
      >
        <Text style={styles.linkText}>
          New here? <Text style={styles.linkBold}>Create a player account</Text>
        </Text>
      </Pressable>

      {/* Not offered when the user came from a book/join screen: owners can't book. */}
      {!back ? (
        <Pressable style={styles.linkRow} onPress={() => router.push("/signup/owner")}>
          <Text style={styles.linkText}>
            Own a turf? <Text style={styles.linkBold}>Create an owner account</Text>
          </Text>
        </Pressable>
      ) : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
  },
  linkRow: {
    alignItems: "center",
    paddingVertical: spacing.sm,
  },
  linkText: {
    color: colors.text,
    fontSize: fontSize.md,
  },
  linkBold: {
    color: colors.accent,
    fontWeight: "800",
  },
});
