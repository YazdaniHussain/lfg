// Choices shown as buttons on sign-up and edit-profile screens.
// The values match the database check constraints in 001_core.sql.

export type Gender = "male" | "female" | "other";
export type Skill = "casual" | "intermediate" | "competitive";

export const GENDER_OPTIONS: { value: Gender; label: string }[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
];

export const SKILL_OPTIONS: { value: Skill; label: string }[] = [
  { value: "casual", label: "Casual" },
  { value: "intermediate", label: "Intermediate" },
  { value: "competitive", label: "Competitive" },
];
