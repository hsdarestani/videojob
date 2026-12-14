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
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(version)) {
    throw new Error("Agreement sharing unavailable");
  }
  return sharePrivateFile(
    root + "hiring/" + application + "/agreements/" + version + ".pdf",
    token, "agreement-" + version + ".pdf", "application/pdf", "com.adobe.pdf", "%PDF-",
    "Agreement copy unavailable",
  );
}

export async function shareCalendarCopy(root: string, token: string) {
  return sharePrivateFile(
    root + "calendar/?download=ics", token, "VideoJob-interviews.ics",
    "text/calendar", "public.ics", "BEGIN:VCALENDAR", "Calendar export unavailable",
  );
}

async function sharePrivateFile(
  url: string, token: string, name: string, mimeType: string, UTI: string, signature: string,
  failure: string,
) {
  if (!token || !(await Sharing.isAvailableAsync())) throw new Error(failure);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  let bytes: Uint8Array;
  try {
    const response = await fetch(url, {
      headers: { Authorization: "Bearer " + token, Accept: mimeType, "Cache-Control": "no-store" },
      redirect: "error",
      signal: controller.signal,
    });
    if (!response.ok || response.redirected ||
        response.headers.get("content-type")?.split(";")[0] !== mimeType ||
        Number(response.headers.get("content-length")) > maxBytes) {
      throw new Error(failure);
    }
    bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > maxBytes || String.fromCharCode(...bytes.slice(0, signature.length)) !== signature) {
      throw new Error(failure);
    }
  } finally {
    clearTimeout(timeout);
  }

  const cache = new Directory(directory(), "share-" + Date.now());
  cache.create({ intermediates: true });
  const file = new File(cache, name);
  try {
    file.create();
    file.write(bytes);
    await Sharing.shareAsync(file.uri, { mimeType, UTI });
  } finally {
    // The chosen Android target can open the shared URI after the picker closes.
    setTimeout(() => removeCache(cache), 60_000);
  }
}
