import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";

import { CheckEmailNotice } from "@/components/check-email-notice";
import { ChoiceButtons } from "@/components/form/choice-buttons";
import { FormScreen } from "@/components/form/form-screen";
import { PrimaryButton } from "@/components/form/primary-button";
import { TextField } from "@/components/form/text-field";
import { GENDER_OPTIONS, SKILL_OPTIONS, type Gender, type Skill } from "@/constants/profile-options";
import { colors, fontSize } from "@/constants/theme";
import { supabase } from "@/lib/supabase";
import { useFinishAuth } from "@/lib/use-finish-auth";
import { useUsernameCheck } from "@/lib/use-username-check";
import {
  friendlyAuthError,
  validateEmail,
  validateFullName,
  validatePassword,
} from "@/lib/validation";

export default function PlayerSignupScreen() {
  const { back } = useLocalSearchParams<{ back?: string }>();
  const { start: finishAuth, finishing } = useFinishAuth(back);

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const usernameCheck = useUsernameCheck(username);
  const [gender, setGender] = useState<Gender | null>(null);
  const [skill, setSkill] = useState<Skill | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [showErrors, setShowErrors] = useState(false); // only after the first "Create account" tap
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false);

  function handleUsernameChange(text: string) {
    setUsername(text.toLowerCase().trim()); // usernames are stored in lowercase
    usernameCheck.markChecking();
  }

  const errors = {
    fullName: validateFullName(fullName),
    username: usernameCheck.error,
    gender: gender ? null : "Pick one",
    skill: skill ? null : "Pick one",
    email: validateEmail(email),
    password: validatePassword(password),
  };
  const hasErrors = Object.values(errors).some((e) => e !== null);

  async function handleSignup() {
    setShowErrors(true);
    setFormError(null);
    if (hasErrors) return;
    if (!usernameCheck.isFree) {
      setFormError("Still checking the username, try again in a second.");
      return;
    }

    setSubmitting(true);
    // The extra fields go in "data" (user metadata). The database trigger
    // on_auth_user_created reads them to create the profile row.
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          role: "player",
          full_name: fullName.trim(),
          username,
          gender,
          skill_level: skill,
        },
      },
    });
    setSubmitting(false);

    if (error) {
      setFormError(friendlyAuthError(error.message));
      return;
    }
    if (!data.session) {
      setNeedsEmailConfirm(true); // "Confirm email" is on in Supabase
      return;
    }
    finishAuth();
  }

  if (needsEmailConfirm) {
    return <CheckEmailNotice email={email.trim()} />;
  }

  // Show format/taken errors live once the user has typed something.
  const usernameError =
    (username.length > 0 || showErrors) && errors.username ? errors.username : null;

  return (
    <FormScreen>
      <Text style={styles.title}>Let&apos;s get you playing</Text>

      <TextField
        label="Full name"
        value={fullName}
        onChangeText={setFullName}
        placeholder="e.g. Ravi Kumar"
        autoComplete="name"
        error={showErrors ? errors.fullName : null}
      />
      <TextField
        label="Username"
        value={username}
        onChangeText={handleUsernameChange}
        placeholder="e.g. ravi_07"
        prefix="@"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={20}
        error={usernameError}
        hint={usernameCheck.hint}
        hintOk={usernameCheck.isFree}
      />
      <ChoiceButtons
        label="Gender"
        options={GENDER_OPTIONS}
        value={gender}
        onChange={setGender}
        error={showErrors ? errors.gender : null}
      />
      <ChoiceButtons
        label="Skill level"
        options={SKILL_OPTIONS}
        value={skill}
        onChange={setSkill}
        error={showErrors ? errors.skill : null}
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

      {formError ? <Text style={styles.error}>{formError}</Text> : null}

      <PrimaryButton
        title="Create account"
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
