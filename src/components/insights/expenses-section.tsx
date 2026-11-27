import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, LinearTransition } from "react-native-reanimated";

import { DateChips } from "@/components/date-chips";
import { PrimaryButton } from "@/components/form/primary-button";
import { TextField } from "@/components/form/text-field";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import {
  addExpense,
  deleteExpense,
  EXPENSE_CATEGORIES,
  fetchExpenses,
  type Expense,
  type ExpenseCategory,
} from "@/lib/insights";
import type { MyTurf } from "@/lib/owner";
import { formatRupees } from "@/lib/pricing";
import { formatDay, nextDays } from "@/lib/time";

// Today first, then back 30 days (expenses are for money already spent).
const DAYS = nextDays(31, -30).reverse();
const SMOOTH = LinearTransition.duration(250).easing(Easing.out(Easing.cubic));

type Props = {
  turfs: MyTurf[];
  turfId: string | null; // the turf picked at the top (null = all)
  onChanged: () => void; // refresh profit / loss after add or delete
};

export function ExpensesSection({ turfs, turfId, onChanged }: Props) {
  const [items, setItems] = useState<Expense[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null); // first tap on delete asks "Delete?"
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let ignore = false;
    fetchExpenses(turfId)
      .then((rows) => {
        if (!ignore) setItems(rows);
      })
      .catch((e: Error) => {
        if (!ignore) setError(e.message);
      });
    return () => {
      ignore = true;
    };
  }, [turfId, reload]);

  const turfName = (id: string) => turfs.find((t) => t.id === id)?.name ?? "";

  async function remove(id: string) {
    if (confirmId !== id) {
      setConfirmId(id);
      return;
    }
    setDeletingId(id);
    setError(null);
    try {
      await deleteExpense(id);
      setItems((list) => list?.filter((e) => e.id !== id) ?? null);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't delete that expense.");
    } finally {
      setDeletingId(null);
      setConfirmId(null);
    }
  }

  return (
    <View style={styles.wrap}>
      {formOpen ? (
        <ExpenseForm
          turfs={turfs}
          turfId={turfId}
          onCancel={() => setFormOpen(false)}
          onAdded={() => {
            setFormOpen(false);
            setReload((n) => n + 1);
            onChanged();
          }}
        />
      ) : (
        <PrimaryButton title="+ Add expense" variant="outline" onPress={() => setFormOpen(true)} />
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {!items ? (
        <ActivityIndicator color={colors.accent} />
      ) : items.length === 0 ? (
        <Text style={styles.muted}>No expenses yet. Add electricity, staff, rent and more to see your real profit.</Text>
      ) : (
        <Animated.View layout={SMOOTH} style={styles.list}>
          {items.map((e) => {
            const cat = EXPENSE_CATEGORIES.find((c) => c.value === e.category)!;
            const confirming = confirmId === e.id;
            return (
              <Animated.View
                key={e.id}
                layout={SMOOTH}
                entering={FadeIn.duration(250)}
                exiting={FadeOut.duration(200)}
                style={styles.item}
              >
                <View style={styles.icon}>
                  <MaterialCommunityIcons name={cat.icon} size={18} color={colors.accent} />
                </View>
                <View style={styles.flex1}>
                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {cat.label}
                    {e.note ? <Text style={styles.itemNote}> · {e.note}</Text> : null}
                  </Text>
                  <Text style={styles.itemMeta} numberOfLines={1}>
                    {formatDay(`${e.spent_on}T12:00:00+05:30`)}
                    {turfId === null && turfs.length > 1 ? ` · ${turfName(e.turf_id)}` : ""}
                  </Text>
                </View>
                <Text style={styles.amount}>{formatRupees(e.amount)}</Text>
                <PressableScale
                  onPress={() => remove(e.id)}
                  style={[styles.delete, confirming && styles.deleteConfirm]}
                  accessibilityLabel="Delete expense"
                >
                  {deletingId === e.id ? (
                    <ActivityIndicator size="small" color={colors.danger} />
                  ) : confirming ? (
                    <Text style={styles.deleteText}>Delete?</Text>
                  ) : (
                    <MaterialCommunityIcons name="trash-can-outline" size={18} color={colors.textMuted} />
                  )}
                </PressableScale>
              </Animated.View>
            );
          })}
        </Animated.View>
      )}
    </View>
  );
}

type FormProps = {
  turfs: MyTurf[];
  turfId: string | null;
  onCancel: () => void;
  onAdded: () => void;
};

function ExpenseForm({ turfs, turfId, onCancel, onAdded }: FormProps) {
  const [forTurf, setForTurf] = useState<string>(turfId ?? turfs[0].id);
  const [category, setCategory] = useState<ExpenseCategory | null>(null);
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState(DAYS[0]);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<{ category?: string; amount?: string; form?: string }>({});
  const [saving, setSaving] = useState(false);

  async function save() {
    const value = Number(amount);
    const found: typeof errors = {};
    if (!category) found.category = "Pick what the money was for.";
    if (!/^\d+$/.test(amount) || value < 1 || value > 10000000) found.amount = "Enter whole rupees, from 1 to 1,00,00,000.";
    setErrors(found);
    if (found.category || found.amount) return;

    setSaving(true);
    try {
      await addExpense({
        turf_id: forTurf,
        category: category!,
        amount: value,
        spent_on: day.key, // IST calendar day, "2026-11-28"
        note: note.trim() || null,
      });
      onAdded();
    } catch (e) {
      setErrors({ form: e instanceof Error ? e.message : "Couldn't save that expense." });
      setSaving(false);
    }
  }

  return (
    <Animated.View entering={FadeInDown.duration(300).easing(Easing.out(Easing.cubic))} style={styles.form}>
      <View style={styles.formHead}>
        <Text style={styles.formTitle}>New expense</Text>
        <PressableScale onPress={onCancel} accessibilityLabel="Close">
          <MaterialCommunityIcons name="close" size={22} color={colors.textMuted} />
        </PressableScale>
      </View>

      {/* Which turf: only asked when "All" is picked and you have more than one. */}
      {turfId === null && turfs.length > 1 ? (
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Turf</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {turfs.map((t) => (
              <Chip key={t.id} label={t.name} on={forTurf === t.id} onPress={() => setForTurf(t.id)} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View style={styles.field}>
        <Text style={styles.fieldLabel}>For</Text>
        <View style={styles.chipWrap}>
          {EXPENSE_CATEGORIES.map((c) => (
            <Chip key={c.value} label={c.label} icon={c.icon} on={category === c.value} onPress={() => setCategory(c.value)} />
          ))}
        </View>
        {errors.category ? <Text style={styles.error}>{errors.category}</Text> : null}
      </View>

      <TextField
        label="Amount"
        prefix="₹"
        keyboardType="number-pad"
        value={amount}
        onChangeText={(t) => setAmount(t.replace(/[^0-9]/g, ""))}
        placeholder="e.g. 2500"
        maxLength={8}
        error={errors.amount}
      />

      <View style={styles.field}>
        <Text style={styles.fieldLabel}>Date</Text>
        <DateChips days={DAYS} selectedKey={day.key} onSelect={setDay} />
      </View>

      <TextField
        label="Note (optional)"
        value={note}
        onChangeText={setNote}
        placeholder="e.g. November bill"
        maxLength={200}
      />

      {errors.form ? <Text style={styles.error}>{errors.form}</Text> : null}
      <PrimaryButton title="Add expense" onPress={save} loading={saving} />
    </Animated.View>
  );
}

function Chip(props: { label: string; icon?: string; on: boolean; onPress: () => void }) {
  const { label, icon, on, onPress } = props;
  return (
    <PressableScale onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      {icon ? (
        <MaterialCommunityIcons
          name={icon as keyof typeof MaterialCommunityIcons.glyphMap}
          size={16}
          color={on ? colors.onAccent : colors.textMuted}
        />
      ) : null}
      <Text style={[styles.chipText, on && styles.chipTextOn]} numberOfLines={1}>
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
  },
  list: {
    gap: spacing.sm,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  itemTitle: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  itemNote: {
    color: colors.textMuted,
    fontWeight: "400",
  },
  itemMeta: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  amount: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "900",
  },
  delete: {
    minWidth: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xs,
  },
  deleteConfirm: {
    backgroundColor: colors.dangerSurface,
    paddingHorizontal: spacing.sm,
  },
  deleteText: {
    color: colors.danger,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  form: {
    gap: spacing.md,
    backgroundColor: colors.background,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  formHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  formTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  field: {
    gap: spacing.sm,
  },
  fieldLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  chipRow: {
    gap: spacing.sm,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    maxWidth: 200,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  chipOn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  chipText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  chipTextOn: {
    color: colors.onAccent,
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
  },
});
