import type { GenderRule } from "@/lib/booking";
import type { SkillLevel } from "@/lib/slots";

// "Who can join" choices for an OPEN slot. Values match slots.gender_rule.
export const GENDER_RULE_OPTIONS: { value: GenderRule; label: string }[] = [
  { value: "all", label: "Everyone" },
  { value: "men", label: "Men only" },
  { value: "women", label: "Women only" },
];

// Skill level for an OPEN slot. Values match slots.skill_level.
export const SLOT_SKILL_OPTIONS: { value: SkillLevel; label: string }[] = [
  { value: "any", label: "Any" },
  { value: "casual", label: "Casual" },
  { value: "intermediate", label: "Intermediate" },
  { value: "competitive", label: "Competitive" },
];

// The host takes spot 1, so they can only pick a rule they fit
// (the database checks this too).
export function genderRulesFor(gender: string | null | undefined) {
  return GENDER_RULE_OPTIONS.filter(
    (option) =>
      option.value === "all" ||
      (option.value === "men" && gender === "male") ||
      (option.value === "women" && gender === "female")
  );
}
