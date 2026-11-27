import type { GenderRule } from "@/lib/slots";

// "Who can join" choices. Values match slots.gender_rule.
export const GENDER_RULE_OPTIONS: { value: GenderRule; label: string }[] = [
  { value: "all", label: "Everyone" },
  { value: "men", label: "Men only" },
  { value: "women", label: "Women only" },
];

// All three choices are always shown. The one the host doesn't fit is greyed
// out, because the host plays in the game too (the database checks this as well).
export function genderRulesFor(gender: string | null | undefined) {
  return GENDER_RULE_OPTIONS.map((option) => ({
    ...option,
    disabled:
      (option.value === "men" && gender !== "male") ||
      (option.value === "women" && gender !== "female"),
  }));
}

// Short reason for the greyed-out option(s), shown under the bar.
export function genderRuleHint(gender: string | null | undefined): string | null {
  if (gender === "male") return "Women-only games are created by women players.";
  if (gender === "female") return "Men-only games are created by men players.";
  return "Men-only and women-only games are created by men and women players.";
}
