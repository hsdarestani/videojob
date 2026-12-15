export type Profile = {
  role: string;
  adult?: boolean;
  legal_version?: string;
  email: string;
  profession: string;
  city: string;
  employment: string;
  visibility: string;
  availability: string;
  following: number[];
  preferences: {
    [key: string]: unknown;
    permits?: string[];
    instant?: boolean;
    cv?: string;
    skills?: string[];
    languages?: string[];
  };
};
export type Company = {
  premium?: boolean;
  owner?: boolean;
  logo?: string | null;
  benefits: string[];
  locations?: string[];
  id: number;
  name: string;
  approved: boolean;
  description: string;
};
export type Job = {
  presentation_application?: number;
  match_reasons?: string[];
  office?: string;
  sponsored?: boolean;
  publication_state?: string;
  id: number;
  title: string;
  description: string;
  city: string;
  country: string;
  employment: string;
  company: number;
  organization: Company;
  videos: string[];
  liked: boolean;
  saved: boolean;
  folder: string;
  benefits: string[];
  salary?: number;
  currency: string;
  period: string;
  questions: string[];
};
export type Application = {
  city: string;
  logo?: string;
  unread: number;
  preview?: {id:number;text:string;at:string;mine:boolean};
  id: number;
  job: string;
  job_id: number;
  company_id: number;
  company: string;
  status: string;
  anonymous: boolean;
  profile: { email?: string; profession?: string; city?: string; preferences?: { first_name?: string; last_name?: string; skills?: string[]; years?: number; phone?: string; education?: string } };
  message: string;
  questions?: string[];
  answers: string[];
  documents: string[];
  photo?: string | null;
  intro?: string | null;
  history: { status: string; at: string }[];
};
export type Message = {
  created:string;
  can_accept:boolean;
  can_cancel:boolean;
  id: number;
  text: string;
  kind: string;
  mine: boolean;
  starts?: string;
  ends?: string;
  cancelled?: string;
  meeting?: string;
  accepted: boolean;
};
export type Asset = {
  created?:string;
  moderation_note?: string;
  appeal?: string;
  id: string;
  kind: string;
  state: string;
  approved: boolean;
};
function serviceError(status: number) {
  const en = document.documentElement.lang === "en";
  if (status === 401 || status === 403)
    return Error(en ? "Check your access or sign in again." : "Zugriff prüfen oder erneut anmelden.");
  if (status === 429)
    return Error(en ? "Too many requests. Please wait a moment." : "Zu viele Anfragen. Bitte kurz warten.");
  if (status === 404)
    return Error(en ? "This item is unavailable." : "Dieser Eintrag ist nicht verfügbar.");
  if (status === 409)
    return Error(en ? "This item changed. Refresh and retry." : "Der Eintrag wurde geändert. Bitte aktualisieren und erneut versuchen.");
  if (status >= 400 && status < 500)
    return Error(en ? "Check your entries and try again." : "Bitte prüfe deine Eingaben und versuche es erneut.");
  return Error(en ? "Unable to reach VideoJob. Please try again." : "VideoJob ist nicht erreichbar. Bitte erneut versuchen.");
}

async function request(path: string, init: RequestInit = {}) {
  const language = document.documentElement.lang === "en" ? "en" : "de";
  const result = await fetch("/api/" + path, {
    ...init,
    headers: { Accept: "application/json", "Accept-Language": language, ...init.headers },
    cache: "no-store",
    credentials: "same-origin",
    redirect: "error",
  }).catch(() => { throw serviceError(0); });
  if (result.status === 204) return;
  if (!result.headers.get("content-type")?.toLowerCase().includes("application/json") ||
      result.status >= 500 || [401, 403, 429].includes(result.status))
    throw serviceError(result.status);
  const value = await result.json().catch(() => { throw serviceError(result.status); });
  if (!result.ok) {
    const message = Object.values(value ?? {}).flat().filter((item) => typeof item === "string").join(" ");
    const de: Record<string, string> = {
      "Video unavailable": "Dieses Video ist nicht verfügbar.",
      "Storage limit reached": "Dein Speicherlimit ist erreicht.",
      "Invalid upload size": "Die Dateigröße liegt außerhalb des zulässigen Bereichs.",
      "Invalid deadline": "Bitte wähle eine gültige Bewerbungsfrist.",
      "Complete profile": "Bitte vervollständige dein Profil.",
      "Answer all questions": "Bitte beantworte alle Fragen.",
      "Select a registered office.": "Bitte wähle eine registrierte Niederlassung.",
      "Full": "Alle Plätze sind belegt.",
      "Duplicate": "Für diese Stelle liegt bereits eine Bewerbung vor.",
    };
    throw Error((language === "en" ? message : de[message]) || serviceError(result.status).message);
  }
  return value;
}

export async function api<T = unknown>(
  path: string,
  data?: unknown,
  method = data ? "POST" : "GET",
): Promise<T> {
  const headers: Record<string, string> = {};
  if (method !== "GET") {
    const token = (await request("csrf/"))?.csrf;
    if (typeof token !== "string" || !token) throw serviceError(0);
    headers["X-CSRFToken"] = token;
    if (!(data instanceof FormData))
      headers["Content-Type"] = "application/json";
  }
  return request(path, {
    method,
    headers,
    body: data instanceof FormData ? data : JSON.stringify(data),
  });
}
