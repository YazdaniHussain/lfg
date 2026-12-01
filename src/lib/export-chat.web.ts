// Export chat on the web: download the .txt file.

import { buildChatText } from "@/lib/export-chat-text";

export async function exportChat(conversationId: string, title: string, myId: string): Promise<void> {
  const { name, text } = await buildChatText(conversationId, title, myId);
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
