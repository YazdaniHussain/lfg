// The text of an exported chat: one line per message, oldest first, with
// the date and time (IST) and who wrote it. Only what you can see in the
// chat (after your "Delete chat", without messages you deleted for yourself).

import { messageSnippet } from "@/components/chat/message-bubble";
import { fetchChatMessagesSince, type ChatMessage } from "@/lib/chat";
import { fetchMembers } from "@/lib/groups";
import { formatClock, formatDay } from "@/lib/time";

export async function buildChatText(conversationId: string, title: string, myId: string) {
  const [messages, members] = await Promise.all([
    fetchChatMessagesSince(conversationId, "1970-01-01T00:00:00Z"),
    fetchMembers(conversationId).catch(() => []),
  ]);
  const names = new Map(members.map((m) => [m.user_id, m.label]));
  const who = (m: ChatMessage) => (m.sender_id === myId ? "You" : (names.get(m.sender_id) ?? title));

  const lines = messages.map((m) =>
    m.kind === "event"
      ? `[${formatDay(m.created_at)} ${formatClock(m.created_at)}] ${m.body}`
      : `[${formatDay(m.created_at)} ${formatClock(m.created_at)}] ${who(m)}: ${messageSnippet(m)}${m.kind !== "text" && m.body ? ` (${m.body})` : ""}`
  );
  const text = `LFG chat: ${title}\nExported ${new Date().toISOString().slice(0, 10)} · ${messages.length} messages\n\n${lines.join("\n")}\n`;
  const safe = title.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "chat";
  return { name: `LFG-${safe}.txt`, text };
}
