// Owner Insights: business numbers, expenses and profit / loss.
// All numbers come from database functions in 015_insights.sql, which only
// ever look at the logged-in owner's own turfs.

import { supabase } from "@/lib/supabase";

export type PeriodCard = {
  key: "today" | "week" | "month";
  label: string; // "This week"
  vs: string; // "last week"
  earnings: number;
  previous: number;
  bookings: number;
  previous_bookings: number;
};

export type HeatCell = { dow: number; hour: number; players: number }; // dow 1 = Mon ... 7 = Sun

export type Insights = {
  turf_count: number;
  periods: PeriodCard[];
  occupancy: { booked_hours: number; total_hours: number };
  hours: { open: number; close: number };
  heatmap: HeatCell[];
  busiest_days: { dow: number; players: number; bookings: number }[];
  daily: { day: string; earnings: number }[]; // last 30 days, "2026-11-28"
  monthly: { month: string; label: string; earnings: number }[]; // last 12 months
  top_turf: { name: string; earnings: number; bookings: number } | null;
};

// turfId null = all my turfs together.
export async function fetchInsights(turfId: string | null): Promise<Insights> {
  const { data, error } = await supabase.rpc("get_owner_insights", { p_turf_id: turfId });
  if (error) throw new Error(error.message);
  return data as Insights;
}

// ---------- Profit / loss ----------

export type ProfitPeriod = "day" | "week" | "month";

export type ProfitRow = {
  period_start: string;
  label: string; // "28 Nov" or "Nov 26"
  earnings: number;
  expenses: number;
  profit: number; // negative = loss
};

export async function fetchProfit(period: ProfitPeriod, turfId: string | null): Promise<ProfitRow[]> {
  const { data, error } = await supabase.rpc("get_owner_profit", { p_period: period, p_turf_id: turfId });
  if (error) throw new Error(error.message);
  return (data ?? []) as ProfitRow[];
}

// ---------- Expenses ----------

export const EXPENSE_CATEGORIES = [
  { value: "electricity", label: "Electricity", icon: "flash" },
  { value: "staff", label: "Staff", icon: "account-group" },
  { value: "maintenance", label: "Maintenance", icon: "wrench" },
  { value: "rent", label: "Rent", icon: "home-city" },
  { value: "other", label: "Other", icon: "dots-horizontal" },
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]["value"];

export type Expense = {
  id: string;
  turf_id: string;
  category: ExpenseCategory;
  amount: number;
  spent_on: string; // "2026-11-28"
  note: string | null;
};

// Your latest expenses (RLS only ever returns your own).
export async function fetchExpenses(turfId: string | null): Promise<Expense[]> {
  let query = supabase
    .from("expenses")
    .select("id, turf_id, category, amount, spent_on, note")
    .order("spent_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(30);
  if (turfId) query = query.eq("turf_id", turfId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Expense[];
}

// owner_id isn't sent: the database fills it in from your login.
export async function addExpense(expense: Omit<Expense, "id">): Promise<void> {
  const { error } = await supabase.from("expenses").insert(expense);
  if (error) throw new Error(error.message);
}

export async function deleteExpense(id: string): Promise<void> {
  const { error } = await supabase.from("expenses").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

// "+12%", "-30%", "New" (nothing before) or "–" (nothing either time).
export function percentChange(current: number, previous: number): { text: string; up: boolean | null } {
  if (previous === 0) return current === 0 ? { text: "–", up: null } : { text: "New", up: true };
  const pct = Math.round(((current - previous) / previous) * 100);
  return { text: `${pct > 0 ? "+" : ""}${pct}%`, up: pct === 0 ? null : pct > 0 };
}

export const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]; // index = dow - 1

// 19 -> "7 PM", 0 -> "12 AM"
export function hourLabel(hour: number): string {
  const h = hour % 24;
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;
}
