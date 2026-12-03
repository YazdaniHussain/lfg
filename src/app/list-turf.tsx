import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, SlideInLeft, SlideInRight } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { SuccessBurst } from "@/components/booking/success-burst";
import { FormScreen } from "@/components/form/form-screen";
import { PrimaryButton } from "@/components/form/primary-button";
import { ProgressBar } from "@/components/list-turf/progress-bar";
import { StepBasics } from "@/components/list-turf/step-basics";
import { StepDocuments } from "@/components/list-turf/step-documents";
import { StepLocation } from "@/components/list-turf/step-location";
import { StepPricing } from "@/components/list-turf/step-pricing";
import { StepReview } from "@/components/list-turf/step-review";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { DocCheckPill } from "@/components/owner/docs-badge";
import { useAuth } from "@/lib/auth";
import { docCheckMessage, isPhotoLicence, PDF_HINT, PENDING_HINT, runDocCheck, type DocCheckResult } from "@/lib/doc-check";
import { submitTurf, SubmitTurfError } from "@/lib/owner";
import { draftsToRules, saveTurfSports, turfLevelFrom } from "@/lib/sport-rules";
import { STEP_CHECKS, type FormState } from "@/lib/turf-form";

const STEPS = ["Basics", "Location", "Size & pricing", "Documents", "Review"];

const EMPTY_FORM: FormState = {
  name: "",
  sports: [],
  isOutdoor: null,
  address: "",
  lat: null,
  lng: null,
  length: "",
  width: "",
  maxPlayers: "",
  pricePerPerson: "",
  sportRules: {},
  pricePerHour: "",
  openHour: 6,
  closeHour: 23,
  licenceNumber: "",
  licencePath: null,
  photoPaths: [],
  confirmed: false,
};

const SLIDE_MS = 280;

// The document check on the "Your turf is live!" screen:
// null = PDF (not checked), "checking", a result, or an error message.
type DocCheckState = DocCheckResult | "checking" | { error: string } | null;

function pillFor(state: DocCheckState) {
  if (state === "checking") return "checking";
  if (state && "status" in state && state.status !== "needs_photo") return state.status;
  return null;
}

function textFor(state: DocCheckState, licencePath: string | null): string {
  if (state === null) return PDF_HINT;
  if (state === "checking") return "Checking your licence photo against your details...";
  if ("error" in state) return state.error;
  if (state.status === "pending") return PENDING_HINT;
  if (state.status === "needs_photo") return PDF_HINT;
  return docCheckMessage(state.status, state.notes, licencePath);
}

export default function ListTurfScreen() {
  const { session, profile } = useAuth();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [stepError, setStepError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  // The document check runs right after the turf goes live (it never blocks it).
  const [docCheck, setDocCheck] = useState<DocCheckState>(null);

  if (!session || profile?.role !== "owner") {
    return (
      <View style={styles.centre}>
        <Text style={styles.muted}>Only turf owner accounts can list turfs.</Text>
      </View>
    );
  }
  const ownerId = session.user.id;

  function update(changes: Partial<FormState>) {
    setForm((old) => ({ ...old, ...changes }));
    setStepError(null);
  }

  function goTo(next: number) {
    setDirection(next > step ? "forward" : "back");
    setStepError(null);
    setStep(next);
  }

  function handleNext() {
    const problem = STEP_CHECKS[step](form); // check this step before moving on
    if (problem) {
      setStepError(problem);
      return;
    }
    goTo(step + 1);
  }

  async function handleSubmit() {
    // Re-check every step in the app first, then the database runs all checks again.
    for (let i = 0; i < STEP_CHECKS.length; i++) {
      const problem = STEP_CHECKS[i](form);
      if (problem) {
        goTo(i);
        setStepError(problem);
        return;
      }
    }
    const checked = draftsToRules(form.sports, form.sportRules, Number(form.pricePerHour));
    if ("error" in checked) return;
    const level = turfLevelFrom(checked.rules); // the turf's own numbers (largest limit, lowest price)
    setSubmitting(true);
    try {
      const turfId = await submitTurf({
        name: form.name.trim(),
        sports: form.sports,
        isOutdoor: form.isOutdoor === true,
        address: form.address.trim(),
        lat: form.lat!,
        lng: form.lng!,
        lengthM: Number(form.length),
        widthM: Number(form.width),
        maxPlayers: level.maxPlayers,
        pricePerPerson: level.pricePerPerson,
        pricePerHour: Number(form.pricePerHour),
        openHour: form.openHour,
        closeHour: form.closeHour,
        licenceNumber: form.licenceNumber.trim().toUpperCase(),
        licencePath: form.licencePath!,
        photoPaths: form.photoPaths,
      });
      // 063: each sport's players and price (if this fails, the turf is still live:
      // the database uses safe defaults and the owner can set them in Edit turf)
      await saveTurfSports(turfId, checked.rules, Number(form.pricePerHour)).catch(() => undefined);
      setDone(true);
      if (isPhotoLicence(form.licencePath)) {
        setDocCheck("checking");
        runDocCheck(turfId)
          .then(setDocCheck)
          .catch((e: Error) => setDocCheck({ error: e.message }));
      }
    } catch (e) {
      // Show the database's message on the step that needs fixing.
      if (e instanceof SubmitTurfError && e.step) {
        goTo(e.step - 1);
        setStepError(e.message);
      } else {
        setStepError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.doneContent}>
        <SuccessBurst />
        <Appear index={2}>
          <Text style={styles.doneTitle}>Your turf is live!</Text>
        </Appear>
        <Appear index={3}>
          <Text style={styles.doneText}>
            {form.name.trim()} passed every check. Players can see it and book slots for the next 14 days.
          </Text>
        </Appear>
        <Appear index={4} style={styles.docBox}>
          <DocCheckPill status={pillFor(docCheck)} />
          <Text style={styles.doneText}>{textFor(docCheck, form.licencePath)}</Text>
        </Appear>
        <Appear index={5}>
          <PrimaryButton title="See my turfs" onPress={() => router.back()} />
        </Appear>
      </ScrollView>
    );
  }

  const stepProps = { form, update };
  // Each step slides in from the side you're heading to (calm, timed slide).
  const entering = (direction === "forward" ? SlideInRight : SlideInLeft).duration(SLIDE_MS).easing(Easing.out(Easing.cubic));

  return (
    <FormScreen>
      <ProgressBar step={step} labels={STEPS} />

      <Animated.View key={step} entering={entering}>
        {step === 0 ? <StepBasics {...stepProps} /> : null}
        {step === 1 ? <StepLocation {...stepProps} /> : null}
        {step === 2 ? <StepPricing {...stepProps} /> : null}
        {step === 3 ? <StepDocuments {...stepProps} ownerId={ownerId} /> : null}
        {step === 4 ? <StepReview {...stepProps} /> : null}
      </Animated.View>

      {stepError ? (
        <Animated.View entering={FadeIn.duration(200)} style={styles.errorBox}>
          <Text style={styles.errorText}>{stepError}</Text>
        </Animated.View>
      ) : null}

      <View style={styles.buttons}>
        {step > 0 ? (
          <View style={styles.backButton}>
            <PrimaryButton title="Back" variant="outline" onPress={() => goTo(step - 1)} />
          </View>
        ) : null}
        <View style={styles.nextButton}>
          {step < STEPS.length - 1 ? (
            <PrimaryButton title="Next" onPress={handleNext} />
          ) : (
            <PrimaryButton title="Submit" onPress={handleSubmit} loading={submitting} disabled={!form.confirmed} />
          )}
        </View>
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.lg,
    textAlign: "center",
  },
  errorBox: {
    backgroundColor: colors.dangerSurface,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: {
    color: colors.danger,
    fontSize: fontSize.md,
    fontWeight: "600",
  },
  buttons: {
    flexDirection: "row",
    gap: spacing.md,
  },
  backButton: {
    flex: 1,
  },
  nextButton: {
    flex: 2,
  },
  doneContent: {
    padding: spacing.xl,
    gap: spacing.lg,
    alignItems: "stretch",
  },
  doneTitle: {
    color: colors.text,
    fontSize: 34,
    fontWeight: "900",
    textAlign: "center",
    marginTop: -spacing.xl,
  },
  docBox: {
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  doneText: {
    color: colors.textMuted,
    fontSize: fontSize.lg,
    textAlign: "center",
  },
});
