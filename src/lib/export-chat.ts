// Export chat: the chat as a plain text file (like WhatsApp's "Export chat").
// Phones: saved to the app's cache and opened in the share sheet (WhatsApp,
// Drive, Files...). Web: export-chat.web.ts downloads it.

import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

import { buildChatText } from "@/lib/export-chat-text";

export async function exportChat(conversationId: string, title: string, myId: string): Promise<void> {
  const { name, text } = await buildChatText(conversationId, title, myId);
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType: "text/plain", dialogTitle: `Export ${title}` });
}
