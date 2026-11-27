// Race test: proves that join_slot never overbooks, even when many players
// press "Join" at the same moment.
//
//   npx tsx scripts/race-test.ts            -> tests the real join_slot (with FOR UPDATE)
//   npx tsx scripts/race-test.ts --unsafe   -> tests join_slot_unsafe (no lock; see scripts/race-unsafe.sql)
//
// Each round: test1 books (max_players - 3) spots of a fresh slot, so exactly
// 3 spots are left. Then test2..test10 (9 players) all ask for 1 spot at the
// same time. Correct result: exactly 3 succeed, 6 are told "full".
// Results are printed and saved to docs/race-test-results.md.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

process.loadEnvFile(".env"); // Node 21+: reads EXPO_PUBLIC_SUPABASE_URL / _PUBLISHABLE_KEY

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const UNSAFE = process.argv.includes("--unsafe");
const JOIN_FUNCTION = UNSAFE ? "join_slot_unsafe" : "join_slot";

const PLAYERS = 10; // test1 is the host, test2..test10 race
const ROUNDS = 20;
const SPOTS_LEFT = 3;
const PASSWORD = "Test@12345";
const TURF_NAME = "Red Soil Sports Park"; // biggest demo turf (22 players)
const RESULTS_FILE = "docs/race-test-results.md";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------- 1. Ten logged-in test players (one client each, created once) ----------

async function loggedInClient(n: number): Promise<SupabaseClient> {
  const client = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const email = `test${n}@lfg.test`;

  const signIn = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (!signIn.error) return client;

  // First run: create the account. The sign-up trigger makes the profile.
  const signUp = await client.auth.signUp({
    email,
    password: PASSWORD,
    options: {
      data: {
        role: "player",
        full_name: `Test Player ${n}`,
        username: `test${n}`,
        gender: "male",
        skill_level: "casual",
      },
    },
  });
  if (signUp.error) throw new Error(`Sign-up failed for ${email}: ${signUp.error.message}`);
  if (!signUp.data.session) {
    throw new Error(`No session for ${email}. Turn off "Confirm email" in Supabase Auth settings.`);
  }
  return client;
}

// ---------- helpers ----------

type JoinOutcome = { ok: boolean; message: string };

function countBy(messages: string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const m of messages) counts[m] = (counts[m] ?? 0) + 1;
  return counts;
}

function saveResults(section: string, markdown: string) {
  if (!existsSync("docs")) mkdirSync("docs");
  const start = `<!-- ${section}:start -->`;
  const end = `<!-- ${section}:end -->`;
  let doc = existsSync(RESULTS_FILE) ? readFileSync(RESULTS_FILE, "utf8") : "";
  const block = `${start}\n${markdown}\n${end}`;
  if (doc.includes(start) && doc.includes(end)) {
    doc = doc.slice(0, doc.indexOf(start)) + block + doc.slice(doc.indexOf(end) + end.length);
  } else {
    doc = `${doc.trimEnd()}\n\n${block}\n`;
  }
  writeFileSync(RESULTS_FILE, doc);
}

// ---------- main ----------

async function main() {
  console.log(`Race test using ${JOIN_FUNCTION}${UNSAFE ? " (NO row lock)" : " (with FOR UPDATE)"}\n`);

  const clients: SupabaseClient[] = [];
  for (let n = 1; n <= PLAYERS; n++) {
    clients.push(await loggedInClient(n));
    await sleep(300); // stay well under the auth rate limits
  }
  console.log(`Logged in ${clients.length} test players.`);
  const [host, ...racers] = clients;

  // A turf and 20 future slots nobody has booked.
  const { data: turf, error: turfError } = await host
    .from("turfs")
    .select("id, name, max_players")
    .eq("name", TURF_NAME)
    .single();
  if (turfError || !turf) throw new Error(`Turf "${TURF_NAME}" not found: ${turfError?.message}`);

  const inOneHour = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const { data: slots, error: slotsError } = await host
    .from("slots")
    .select("id, starts_at")
    .eq("turf_id", turf.id)
    .is("mode", null)
    .gt("starts_at", inOneHour)
    .order("starts_at")
    .limit(ROUNDS);
  if (slotsError || !slots) throw new Error(`Couldn't load slots: ${slotsError?.message}`);
  if (slots.length < ROUNDS) throw new Error(`Only ${slots.length} free slots; run cleanup-test.sql first.`);

  const hostSpots = turf.max_players - SPOTS_LEFT;
  console.log(`${turf.name}: ${turf.max_players} players per slot; host takes ${hostSpots}, ${SPOTS_LEFT} left.\n`);

  let attempts = 0;
  let successes = 0;
  const rejectionMessages: string[] = [];
  const perRound: number[] = [];
  const startedAt = Date.now();

  for (let round = 0; round < ROUNDS; round++) {
    const slotId = slots[round].id as string;

    // Host books individual spots so exactly SPOTS_LEFT remain.
    const booked = await host.rpc("book_slot", {
      p_slot_id: slotId,
      p_mode: "individual",
      p_players: hostSpots,
      p_gender_rule: "all",
    });
    if (booked.error) throw new Error(`Round ${round + 1}: host booking failed: ${booked.error.message}`);

    // 9 players press "Join" at the same moment.
    const outcomes: JoinOutcome[] = await Promise.all(
      racers.map(async (client) => {
        const { error } = await client.rpc(JOIN_FUNCTION, { p_slot_id: slotId, p_spots: 1 });
        return { ok: !error, message: error?.message ?? "ok" };
      })
    );

    const wins = outcomes.filter((o) => o.ok).length;
    attempts += outcomes.length;
    successes += wins;
    perRound.push(wins);
    rejectionMessages.push(...outcomes.filter((o) => !o.ok).map((o) => o.message));
    console.log(`Round ${String(round + 1).padStart(2)}: ${wins} of ${outcomes.length} joined`);
  }
  const elapsedMs = Date.now() - startedAt;

  // ---------- Check every slot for overbooking ----------
  const slotIds = slots.map((s) => s.id as string);
  const { data: finalSlots, error: finalError } = await host
    .from("slots")
    .select("id, booked_count, capacity")
    .in("id", slotIds);
  if (finalError || !finalSlots) throw new Error(`Couldn't re-read slots: ${finalError?.message}`);

  // Spots are private: each player can only read their own. Together the 10
  // test players own every spot in these slots, so we combine what they see.
  const spotsById = new Map<string, { slot_id: string; spot_no: number }>();
  for (const client of clients) {
    const { data, error } = await client
      .from("spots")
      .select("id, slot_id, spot_no")
      .in("slot_id", slotIds)
      .eq("status", "active");
    if (error) throw new Error(`Couldn't read spots: ${error.message}`);
    for (const row of data ?? []) spotsById.set(row.id, row);
  }

  let overbooked = 0;
  const problems: string[] = [];
  for (const slot of finalSlots) {
    const spots = [...spotsById.values()].filter((s) => s.slot_id === slot.id);
    const numbers = spots.map((s) => s.spot_no);
    const duplicates = numbers.length - new Set(numbers).size;
    const issues: string[] = [];
    if (slot.booked_count > slot.capacity) issues.push(`booked ${slot.booked_count} > capacity ${slot.capacity}`);
    if (slot.booked_count !== spots.length) issues.push(`booked_count ${slot.booked_count} but ${spots.length} spot rows`);
    if (duplicates > 0) issues.push(`${duplicates} duplicate spot numbers`);
    if (issues.length > 0) {
      overbooked++;
      problems.push(`- slot ${slot.id.slice(0, 8)}: ${issues.join("; ")}`);
    }
  }

  const exactRounds = perRound.filter((w) => w === SPOTS_LEFT).length;
  const rejections = attempts - successes;

  // ---------- Report ----------
  console.log("\n================ RESULTS ================");
  console.log(`Function:                 ${JOIN_FUNCTION}`);
  console.log(`Rounds:                   ${ROUNDS}`);
  console.log(`Join attempts:            ${attempts}  (${racers.length} at once per round)`);
  console.log(`Successful joins:         ${successes}  (expected ${ROUNDS * SPOTS_LEFT})`);
  console.log(`Rejected:                 ${rejections}`);
  console.log(`Rounds with exactly ${SPOTS_LEFT}:    ${exactRounds} of ${ROUNDS}`);
  console.log(`Overbooked slots:         ${overbooked}`);
  console.log(`Time:                     ${(elapsedMs / 1000).toFixed(1)} s`);
  console.log("Rejection reasons:", countBy(rejectionMessages));
  if (problems.length) console.log("Problems:\n" + problems.join("\n"));

  const reasons = Object.entries(countBy(rejectionMessages))
    .map(([message, n]) => `  - "${message}": ${n}`)
    .join("\n");
  saveResults(
    UNSAFE ? "unsafe" : "safe",
    [
      `## ${UNSAFE ? "Without the lock: join_slot_unsafe" : "With the lock: join_slot (SELECT ... FOR UPDATE)"}`,
      "",
      `Run on ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC against ${turf.name} (${turf.max_players} players per slot).`,
      "",
      "| Measure | Result |",
      "|---|---|",
      `| Rounds (one fresh slot each) | ${ROUNDS} |`,
      `| Players joining at the same moment per round | ${racers.length} (for ${SPOTS_LEFT} spots) |`,
      `| Join attempts | ${attempts} |`,
      `| Successful joins | ${successes} (expected ${ROUNDS * SPOTS_LEFT}) |`,
      `| Rejected | ${rejections} |`,
      `| Rounds with exactly ${SPOTS_LEFT} winners | ${exactRounds} of ${ROUNDS} |`,
      `| **Overbooked slots** | **${overbooked}** |`,
      `| Total time | ${(elapsedMs / 1000).toFixed(1)} s |`,
      "",
      "Rejection reasons:",
      reasons || "  - none",
      ...(problems.length ? ["", "Problems found:", ...problems] : []),
    ].join("\n")
  );
  console.log(`\nSaved to ${RESULTS_FILE}`);
}

main().catch((error) => {
  console.error("\nRace test stopped:", error instanceof Error ? error.message : error);
  process.exit(1);
});
