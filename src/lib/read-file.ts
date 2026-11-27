// Phones: read a picked file (photo, PDF) into bytes for uploading.
// We can't use fetch(uri) here: on React Native, fetch can't open local
// files, so it returns a tiny "File not found" error page instead of the
// photo. expo-file-system reads the real file. (Web: read-file.web.ts.)

import { File } from "expo-file-system";

export async function readFileBytes(uri: string): Promise<ArrayBuffer> {
  const bytes = await new File(uri).arrayBuffer();
  if (bytes.byteLength === 0) {
    throw new Error("Couldn't read that file. Please pick it again.");
  }
  return bytes;
}
