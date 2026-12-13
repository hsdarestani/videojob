import { fetch } from "expo/fetch";
import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

const maxBytes = 2 * 1024 * 1024;
const directory = () => new Directory(Paths.cache, "videojob-agreements");

function removeCache(cache: Directory) {
  try {
    if (cache.exists) cache.delete();
  } catch {
    // Cleanup must not prevent session revocation or renewal.
  }
}

export function clearAgreementCopies() {
  removeCache(directory());
}

export async function shareAgreementCopy(
  root: string, token: string, application: number, version: string,
) {
  if (!token || !Number.isSafeInteger(application) || application <= 0 ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(version) ||
      !(await Sharing.isAvailableAsync())) {
    throw new Error("Agreement sharing unavailable");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  let bytes: Uint8Array;
  try {
    const response = await fetch(root + "hiring/" + application + "/agreements/" + version + ".pdf", {
      headers: { Authorization: "Bearer " + token, Accept: "application/pdf", "Cache-Control": "no-store" },
      redirect: "error",
      signal: controller.signal,
    });
    if (!response.ok || response.redirected ||
        response.headers.get("content-type")?.split(";")[0] !== "application/pdf" ||
        Number(response.headers.get("content-length")) > maxBytes) {
      throw new Error("Agreement copy unavailable");
    }
    bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > maxBytes || String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") {
      throw new Error("Invalid agreement copy");
    }
  } finally {
    clearTimeout(timeout);
  }

  const cache = new Directory(directory(), "share-" + Date.now());
  cache.create({ intermediates: true });
  const file = new File(cache, "agreement-" + version + ".pdf");
  try {
    file.create();
    file.write(bytes);
    await Sharing.shareAsync(file.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf" });
  } finally {
    // The chosen Android target can open the shared URI after the picker closes.
    setTimeout(() => removeCache(cache), 60_000);
  }
}
