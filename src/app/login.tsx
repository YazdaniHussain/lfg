import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { Avatar } from "@/components/avatar";
import { AuthHeader } from "@/components/form/auth-header";
import { FormScreen } from "@/components/form/form-screen";
import { PrimaryButton } from "@/components/form/primary-button";
import { TextField } from "@/components/form/text-field";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { getSavedAccounts, switchToAccount, type SavedAccount } from "@/lib/accounts";
import { useAuth } from "@/lib/auth";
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

  // Accounts already logged in on this device (not the current one): one tap to continue.
  const { session } = useAuth();
  const currentId = session?.user.id ?? null;
  const [saved, setSaved] = useState<SavedAccount[]>([]);
  const [switching, setSwitching] = useState<string | null>(null);
  useEffect(() => {
    getSavedAccounts().then((list) => setSaved(list.filter((a) => a.userId !== currentId)));
  }, [currentId]);

  async function continueAs(account: SavedAccount) {
    setSwitching(account.userId);
    setError(null);
    try {
      await switchToAccount(account);
      finishAuth();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't switch.");
      setSaved((list) => list.filter((a) => a.userId !== account.userId));
    } finally {
      setSwitching(null);
    }
  }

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

      {saved.length > 0 ? (
        <Appear index={2} style={styles.saved}>
          <Text style={styles.savedLabel}>Continue as</Text>
          {saved.map((a) => (
            <Pressable
              key={a.userId}
              onPress={() => continueAs(a)}
              disabled={switching !== null}
              style={({ pressed }) => [styles.savedRow, pressed && styles.savedRowPressed]}
            >
              <Avatar path={a.avatarPath} name={a.name} size={36} />
              <View style={styles.flex1}>
                <Text style={styles.savedName} numberOfLines={1}>
                  {a.role === "player" && a.username ? `@${a.username}` : a.name}
                </Text>
                <Text style={styles.savedSub} numberOfLines={1}>
                  {a.role === "owner" ? "Turf owner" : a.email}
                </Text>
              </View>
              {switching === a.userId ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
              )}
            </Pressable>
          ))}
          <Text style={styles.savedOr}>or log in to another account</Text>
        </Appear>
      ) : null}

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
  saved: {
    gap: spacing.sm,
  },
  savedLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "800",
    letterSpacing: 1,
  },
  savedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  savedRowPressed: {
    borderColor: colors.accent,
  },
  flex1: {
    flex: 1,
  },
  savedName: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  savedSub: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  savedOr: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: "center",
    marginTop: spacing.xs,
  },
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
