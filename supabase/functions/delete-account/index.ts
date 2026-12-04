// delete-account: "Delete my account" from inside the app (store rule).
//  1. prepare_account_deletion, AS the user: refuses while a game, entry,
//     payment or refund is still running; keeps money records but detaches
//     them; removes reviews properly; hands over groups; hides an owner's turfs.
//  2. Removes the person's files: their folders in media, posts, stories and
//     licences, and the photos / videos / voice notes they sent in chats.
//  3. Deletes the login (only the server key can). Everything else of theirs
//     goes with it (the database's "on delete cascade").
// Deploy: npx supabase functions deploy delete-account --use-api

import { admin, asUser, caller, CORS, reply } from "../_shared/razorpay.ts";

// Every file under a folder (folders can have folders inside).
async function filesUnder(bucket: string, folder: string): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await admin.storage.from(bucket).list(folder, { limit: 1000, offset });
    if (error || !data?.length) break;
    for (const item of data) {
      const path = `${folder}/${item.name}`;
      if (item.id) out.push(path); // a file
      else out.push(...(await filesUnder(bucket, path))); // a folder
    }
    if (data.length < 1000) break;
  }
  return out;
}

async function removeAll(bucket: string, paths: string[]) {
  for (let i = 0; i < paths.length; i += 100) {
    await admin.storage.from(bucket).remove(paths.slice(i, i + 100));
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const user = await caller(req);
  if (!user) return reply({ error: "Please log in." }, 401);

  // 1. The checks and the tidy-up, as the user.
  const { error } = await asUser(user.token).rpc("prepare_account_deletion");
  if (error) return reply({ error: error.message }, 400);

  // 2. Their files.
  try {
    for (const bucket of ["media", "posts", "stories", "licences"]) {
      await removeAll(bucket, await filesUnder(bucket, user.id));
    }
    const { data: sent } = await admin.from("messages").select("media_path").eq("sender_id", user.id).not("media_path", "is", null);
    await removeAll("chat-media", (sent ?? []).map((m: { media_path: string }) => m.media_path));
  } catch (e) {
    console.error("delete-account files", e); // the account still goes; leftover files have no owner
  }

  // 3. The login (and, through it, everything else of theirs).
  const { error: delError } = await admin.auth.admin.deleteUser(user.id);
  if (delError) return reply({ error: "Couldn't delete the account. Please try again." }, 500);
  return reply({ ok: true });
});
