export type Role = "candidate" | "employer";
export type Profile = {
  role: Role;
  adult: boolean;
  email: string;
  profession: string;
  city: string;
  employment: string;
  availability: string;
  visibility: string;
  following: number[];
  blocked: number[];
  preferences: Record<string, string | number | string[] | boolean | undefined>;
};
export type Company = {
  id: number;
  name: string;
  locations: string[];
  benefits: string[];
  owner: boolean;
  description: string;
  approved: boolean;
};
export type Job = {
  id: number;
  title: string;
  city: string;
  country: string;
  description: string;
  company: number;
  organization: Company;
  employment: string;
  industry: string;
  salary: number | null;
  period: string;
  currency: string;
  benefits: string[];
  questions: string[];
  videos: string[];
  liked: boolean;
  saved: boolean;
  folder: string;
  likes: number | null;
  remote: boolean;
  publish: string;
  expires: string | null;
  shifts: boolean;
};
export type Asset = {
  id: string;
  kind: string;
  state: string;
  approved: boolean;
};
export type Application = {
  id: number;
  job: string;
  company: string;
  status: string;
  anonymous: boolean;
  answers: string[];
  profile: {
    email?: string;
    profession?: string;
    city?: string;
    preferences?: Profile["preferences"];
  };
  message: string;
  documents: string[];
  history: { status: string; at: string }[];
};
export type Message = {
  id: number;
  text: string;
  mine: boolean;
  created: string;
  kind: string;
  starts: string | null;
  accepted: boolean;
  ends: string | null;
  cancelled: string | null;
  meeting: string;
};
export type Shift = {
  id: number;
  starts: string;
  ends: string;
  direct: boolean;
  capacity: number;
};
export class RequestFailure extends Error {
  status: number;
  constructor(status: number) {
    super(String(status));
    this.status = status;
  }
}
export function normalizeRoot(url: string, dev = false) {
  const base = url.trim().replace(/\/+$/, "") + "/";
  if (
    !/^https:\/\/[\w.-]+(:\d+)?\/api\/$/.test(base) &&
    !(
      dev &&
      /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?\/api\/$/.test(base)
    )
  )
    throw new Error("Invalid API endpoint");
  return base;
}
export function client(root: string, token = "", expired?: () => void) {
  return async function api<T = void>(
    path: string,
    data?: object,
    method = data ? "POST" : "GET",
  ): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      data instanceof FormData ? 120000 : 20000,
    );
    try {
      const headers: Record<string, string> = {
        Accept: "application/json",
        "Cache-Control": "no-store",
      };
      if (token) headers.Authorization = "Bearer " + token;
      const csrfRequired = method !== "GET" && (!token || path === "demo/");
      if (csrfRequired) {
        const csrf = await fetch(root + "csrf/", {
          credentials: "include",
          signal: controller.signal,
        });
        if (!csrf.ok) throw new RequestFailure(csrf.status);
        headers["X-CSRFToken"] = (await csrf.json()).csrf;
        headers.Referer = root;
      }
      const form = data instanceof FormData;
      if (data && !form) headers["Content-Type"] = "application/json";
      const r = await fetch(root + path, {
        method,
        headers,
        credentials: token && !csrfRequired ? "omit" : "include",
        body: form ? data : JSON.stringify(data),
        signal: controller.signal,
      });
      if (!r.ok) {
        if (token && expired && (r.status === 401 || r.status === 403)) {
          const check =
            path === "me/" && method === "GET"
              ? r
              : await fetch(root + "me/", {
                  headers: {
                    Authorization: "Bearer " + token,
                    "Cache-Control": "no-store",
                  },
                  credentials: "omit",
                  signal: controller.signal,
                });
          if (check.status === 401 || check.status === 403) expired();
        }
        throw new RequestFailure(r.status);
      }
      return r.status === 204 ? (undefined as T) : await r.json();
    } finally {
      clearTimeout(timeout);
    }
  };
}
export type Api = ReturnType<typeof client>;
export const tags = (text: string) => [
  ...new Set(
    text
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  ),
];
export const query = (params: Record<string, string>) =>
  Object.entries(params)
    .filter(([, v]) => v.trim())
    .map(([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(v.trim()))
    .join("&");
export function selected(arr: string[], id: string) {
  return arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id];
}
// Reject normalized dates and missing or repeated civil minutes at DST transitions.
export function instant(text: string) {
  const wall = text.trim().replace(" ", "T");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(wall)) return null;
  const date = new Date(wall);
  if (!Number.isFinite(date.getTime())) return null;
  const key = (d: Date) =>
    new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  if (
    key(date) !== wall ||
    [60, -60, 30, -30, 120, -120].some(
      (delta) => key(new Date(date.getTime() + delta * 60000)) === wall,
    )
  )
    return null;
  return date.toISOString();
}
export function safeDocuments(assets: Asset[]) {
  return assets.filter(
    (a) =>
      a.state === "ready" &&
      a.approved &&
      ["cv", "certificate"].includes(a.kind),
  );
}
export function submission(
  anonymous: boolean,
  questions: string[],
  answers: string[],
  message: string,
  documents: string[],
  assets: Asset[],
) {
  if (anonymous)
    return questions.length
      ? null
      : { anonymous: true, consent: true, share_identity: false };
  const files = new Set(safeDocuments(assets).map((a) => a.id));
  if (
    documents.some((id) => !files.has(id)) ||
    documents.length > 10 ||
    new Set(documents).size !== documents.length ||
    questions.length !== answers.length ||
    answers.some((x) => !x.trim() || x.length > 500) ||
    message.length > 1500
  )
    return null;
  return {
    anonymous: false,
    consent: true,
    share_identity: true,
    answers: answers.map((x) => x.trim()),
    message: message.trim(),
    documents,
  };
}

export function meetingProposal(
  text: string,
  when: string,
  minutes: string,
  meeting: string,
) {
  const starts = instant(when);
  if (
    !starts ||
    !text.trim() ||
    !/^\d{1,3}$/.test(minutes) ||
    Number(minutes) < 5 ||
    Number(minutes) > 480 ||
    !["video", "phone", "onsite"].includes(meeting)
  )
    return null;
  return {
    text: text.trim(),
    kind: "interview",
    starts,
    minutes: Number(minutes),
    meeting,
  };
}
export function feedPath(filters: Record<string, string>, offset = 0) {
  const { mode, lat, lon, radius, ...other } = filters;
  if (!other.salary?.trim()) {
    delete other.currency;
    delete other.period;
  } else if (!/^\d+$/.test(other.salary.trim()) ||
    !["EUR","CHF"].includes(other.currency) ||
    !["hour","month","year"].includes(other.period)) return null;
  const coordinates =
    mode === "nearby" ? { lat, lon, radius: radius || "30" } : {};
  if (
    mode === "nearby" &&
    (!lat?.trim() ||
      !lon?.trim() ||
      !(
        Math.abs(+lat) <= 90 &&
        Math.abs(+lon) <= 180 &&
        +coordinates.radius! > 0 &&
        +coordinates.radius! <= 2000
      ))
  )
    return null;
  return (
    "jobs/?" +
    query({ ...other, mode, ...coordinates, offset: String(offset) } as Record<
      string,
      string
    >)
  );
}

// An anonymous profile always takes the review path. A private profile also
// requires confirmation before sharing a snapshot outside its visibility.
export function instantApplication(p: Profile, j: Job) {
  if (
    p.role !== "candidate" || !p.adult || p.visibility !== "visible" ||
    p.preferences.instant !== true || !p.city.trim() ||
    !p.profession.trim() || j.questions.length
  ) return null;
  return submission(false, [], [], "", [], []);
}

export function clipQueue(items: Job[], index: number) {
  return items.slice(index, index + 2)
    .map((job, i) => ({ job: job.id, id: job.videos[0], active: i === 0 }))
    .filter((entry) => Boolean(entry.id));
}

export function appendJobs(items: Job[], rows: Job[], index: number) {
  const seen = new Set(items.map(j => j.id));
  const fresh = rows.filter(j => !seen.has(j.id) && seen.add(j.id));
  return {
    items: [...items, ...fresh],
    index: fresh.length ? items.length : index,
    more: rows.length === 25 && fresh.length > 0,
  };
}
