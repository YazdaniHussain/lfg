// Web: the picker gives a blob: URL, which fetch can read in the browser.
// We still check the answer, so an error page is never uploaded as a photo.

export async function readFileBytes(uri: string): Promise<ArrayBuffer> {
  const response = await fetch(uri);
  if (!response.ok) {
    throw new Error("Couldn't read that file. Please pick it again.");
  }
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength === 0) {
    throw new Error("Couldn't read that file. Please pick it again.");
  }
  return bytes;
}
