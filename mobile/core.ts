export type Role = "candidate" | "employer";
export type Profile = {
  legal_version?: string;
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
export type WorkPreferences = {
  salary: string;
  maximum: string;
  hours: string;
  start: string;
  currency: string;
  period: string;
  permits: string[];
  relocate: boolean;
};
export function workPreferences(p: Profile["preferences"]): WorkPreferences {
  return {
    salary: String(p.salary ?? ""),
    maximum: String(p.maximum ?? ""),
    hours: String(p.hours ?? ""),
    start: String(p.start ?? ""),
    currency: String(p.currency ?? "EUR"),
    period: String(p.period ?? "year"),
    permits: Array.isArray(p.permits) ? p.permits : [],
    relocate: p.relocate === true,
  };
}
export function workPreferencePatch(p: WorkPreferences) {
  const numeric = (value: string, min: number, max: number) => {
    if (!value.trim()) return null;
    if (!/^\d+$/.test(value.trim()) || Number(value) < min || Number(value) > max)
      throw new Error("Invalid number");
    return Number(value);
  };
  const salary = numeric(p.salary, 0, 10000000);
  const maximum = numeric(p.maximum, 0, 10000000);
  const hours = numeric(p.hours, 1, 168);
  if (salary !== null && maximum !== null && maximum < salary)
    throw new Error("Invalid salary range");
  return { ...p, salary, maximum, hours, start: p.start.trim() || null };
}
export const extraProfileKeys = ["first_name", "last_name", "phone", "current", "education", "training", "licence", "portfolio", "years", "distance", "cities", "interests"] as const;
export type ExtraProfileKey = typeof extraProfileKeys[number];
export function extraProfile(p: Profile["preferences"]): Record<ExtraProfileKey, string> {
  return Object.fromEntries(extraProfileKeys.map(key => [
    key, Array.isArray(p[key]) ? (p[key] as string[]).join(", ") : String(p[key] ?? "")
  ])) as Record<ExtraProfileKey, string>;
}
export function extraProfilePatch(p: Record<ExtraProfileKey, string>) {
  const numeric = (value: string, limit: number) => {
    if (!value.trim()) return null;
    if (!/^\d+$/.test(value.trim()) || Number(value) > limit) throw Error("Invalid number");
    return Number(value);
  };
  return {...p, years: numeric(p.years, 100), distance: numeric(p.distance, 20000),
    cities: tags(p.cities), interests: tags(p.interests)};
}
export type Company = {
  id: number;
  name: string;
  locations: string[];
  benefits: string[];
  owner: boolean;
  logo?: string | null;
  description: string;
  approved: boolean;
  premium?: boolean;
};
export type Job = {
  match_reasons?: string[];
  office?: string;
  sponsored?: boolean;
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
export type CompanyOverview = Company & { followers: number; jobs: Job[]; reviews?: {id:number;kind:string;score:number;body:string}[] };
export type Asset = {
  created?:string;
  moderation_note?: string;
  appeal?: string;
  id: string;
  kind: string;
  state: string;
  approved: boolean;
};
export type Application = {
  city?:string;
  unread?:number;
  preview?:{id:number;text:string;at:string;mine:boolean};
  id: number;
  job: string;
  job_id: number;
  company: string;
  status: string;
  anonymous: boolean;
  questions?: string[];
  answers: string[];
  profile: {
    email?: string;
    profession?: string;
    city?: string;
    preferences?: Profile["preferences"];
  };
  message: string;
  documents: string[];
  photo?: string | null;
  intro?: string | null;
  history: { status: string; at: string }[];
};
export type Message = {
  can_accept?:boolean;
  can_cancel?:boolean;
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
export function courseLink(value:string){
  try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!/[\\\s]/.test(value)?u.href:null;}catch{return null;}
}
export type Shift = {
  reserved?:boolean;confirmed?:boolean;occupied?:number;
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
async function readJson(response: Response) {
  if (response.redirected || !response.headers.get("content-type")?.toLowerCase().includes("application/json"))
    throw new RequestFailure(502);
  try {
    return await response.json();
  } catch {
    throw new RequestFailure(502);
  }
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
        const value = (await readJson(csrf))?.csrf;
        if (typeof value !== "string" || !value) throw new RequestFailure(502);
        headers["X-CSRFToken"] = value;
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
      return r.status === 204 ? (undefined as T) : await readJson(r);
    } finally {
      clearTimeout(timeout);
    }
  };
}
export type Api = ReturnType<typeof client>;
export type AIOptions = {
  enabled: boolean; policy?: string; providers?: string[]; purposes?: string[];
  applications_per_day?: number; max_applications?: number; premium_variants_left?: number | null;
};
export type AIDraft = {
  id: string; requires_review: boolean; text?: string; flag?: boolean;
  reasons?: string[]; fields?: {field:string; quote:string; start:number}[];
};
export const aiTarget = (purpose:string) => ["fit","variant","application","fraud","moderation"].includes(purpose);
export const aiStaff = (purpose:string) => ["fraud","moderation"].includes(purpose);
export function aiRequest(config:AIOptions,purpose:string,locale:"de"|"en",excerpt:string,consent:boolean,job:number,company:number) {
  const staff = aiStaff(purpose), target = aiTarget(purpose);
  if (!config.enabled || !config.policy || !config.providers?.length || !config.purposes?.includes(purpose) || !consent ||
      (target && (!Number.isSafeInteger(job)||job<=0)) ||
      (["vacancy","storyboard"].includes(purpose)&&(!Number.isSafeInteger(company)||company<=0)) ||
      (!staff && (!excerpt.trim() || excerpt.length>2500)) ||
      (purpose==="application" && !config.applications_per_day) ||
      (purpose==="variant" && config.premium_variants_left===0)) return null;
  return {purpose,locale,excerpt:staff?"":excerpt,consent:true,policy:config.policy,
    ...(target?{job}:{}),...(["vacancy","storyboard"].includes(purpose)?{company}:{})};
}
export function aiDraftText(draft:AIDraft, labels:Record<string,string>) {
  return draft.text || draft.fields?.map(f=>(labels[f.field]||f.field)+" · "+f.quote).join("\n") || draft.reasons?.join("\n") || "";
}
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
      ["cv", "certificate", "photo", "intro"].includes(a.kind),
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
    assets.filter((a) => a.kind === "photo" && documents.includes(a.id))
      .length > 1 ||
    assets.filter((a) => a.kind === "intro" && documents.includes(a.id))
      .length > 1 ||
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
  if (mode !== "saved") delete other.folder;
  // Reject unsupported values instead of widening an explicitly filtered search.
  if (
    (other.employment &&
      !["full", "part", "mini", "apprenticeship", "internship", "temporary"].includes(other.employment)) ||
    (other.country && !["DE", "AT", "CH"].includes(other.country))
  )
    return null;
  if (!other.salary?.trim()) {
    delete other.currency;
    delete other.period;
  } else if (
    !/^\d+$/.test(other.salary.trim()) ||
    !["EUR", "CHF"].includes(other.currency) ||
    !["hour", "month", "year"].includes(other.period)
  )
    return null;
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
    p.role !== "candidate" ||
    !p.adult ||
    p.visibility !== "visible" ||
    p.preferences.instant !== true ||
    !p.city.trim() ||
    !p.profession.trim() ||
    j.questions.length
  )
    return null;
  return { ...submission(false, [], [], "", [], [])!, instant: true };
}

export function clipQueue(items: Job[], index: number) {
  return items
    .slice(index, index + 2)
    .map((job, i) => ({ job: job.id, id: job.videos[0], active: i === 0 }))
    .filter((entry) => Boolean(entry.id));
}

export function appendJobs(items: Job[], rows: Job[], index: number) {
  const seen = new Set(items.map((j) => j.id));
  const fresh = rows.filter((j) => !seen.has(j.id) && seen.add(j.id));
  return {
    items: [...items, ...fresh],
    index: fresh.length ? items.length : index,
    more: rows.length === 25 && fresh.length > 0,
  };
}

export type Resume = {
  id: number;
  title: string;
  body: string;
  approved: boolean;
};
export type Privacy = {
  blocked: Pick<Company, "id" | "name">[];
  daily: boolean;
  deadlines: boolean;
  learning: boolean;
  visits: boolean;
  application_mail?: boolean | null;
};
export function resumeAction(action: "approve" | "use" | "delete", cv: Resume) {
  if (action === "use" && !cv.approved) return null;
  return { action, id: cv.id, consent: action !== "delete" };
}

export function linkRequest(
  email: string,
  purpose: "verify" | "reset",
  en: boolean,
) {
  if (!/^\S+@[^@\s]+\.[^@\s]+$/.test(email.trim()) || email.trim().length > 150)
    return null;
  return { email: email.trim(), purpose, language: en ? "en" : "de" };
}

export type Invitation = {
  id: number;
  job__title: string;
  job__company__name: string;
  created: string;
};
export type Card = {
  alias: string;
  recommendation?:string[];
  availability: string;
  requested: boolean;
  profession: string | null;
  city: string | null;
};
export type Booking = Pick<
  Message,
  "id" | "starts" | "ends" | "meeting" | "text"
> & { application_id: number; application__job__title?: string };
export type Reminders = {
  push?: {enabled:boolean;invalid:boolean;receipts:number}|null;
  enabled: boolean;
  due: (Omit<Booking, "text"> & { application__job__title: string })[];
};

// The list cursor is exclusive. Never fall through to a different candidate
// if membership changed or the requested application was hidden or removed.
export async function freshThread(api: Api, id: number) {
  if (!Number.isSafeInteger(id + 1) || id < 1) throw new RequestFailure(404);
  const [a] = await api<Application[]>(
    "applications/?limit=1&before=" + (id + 1),
  );
  if (a?.id !== id) throw new RequestFailure(404);
  const messages = await api<Message[]>("applications/" + id + "/messages/?limit=40");
  return { application: a, messages };
}

export async function calendar(api: Api, enabled?: boolean) {
  const reminders = await api<Reminders>(
    "hiring/reminders/",
    enabled === undefined ? undefined : { enabled },
    enabled === undefined ? "GET" : "PATCH",
  );
  const bookings = await api<Booking[]>("calendar/");
  const accepted = new Set(bookings.map((b) => b.id));
  return {
    bookings,
    due: reminders.enabled
      ? reminders.due.filter((d) => accepted.has(d.id))
      : [],
    enabled: reminders.enabled,
    push: reminders.push,
  };
}

export type AlertFeed = {
  events: {unread?:boolean;id:number;application_id:number;application__job__title:string;status:string;created:string}[];
  visits: {id:number;company__name:string;day:string}[];
};
export type Agreement = {
  signing_url?: string;
  reference:string;terms:string;digest:string;created:string;
  delivered:string|null;acknowledged:string|null;consented:string|null;
  envelope:string|null;signed:string|null;evidence_digest:string;voided:string|null;
};
export type HiringState={status:string;external:boolean;feedback:boolean;agreement:Agreement|null};
export function agreementAction(state:HiringState,candidate:boolean,action:string,value="") {
  const d=state.agreement;
  if (state.status==="signed"||state.status==="hired")return null;
  if (action==="draft")return !candidate&&!d&&["offer","negotiation"].includes(state.status)&&value.trim()&&value.length<=16000?{action,terms:value,consent:true}:null;
  if(!d||d.signed||d.voided)return null;
  const allowed=action==="deliver"&&!candidate&&!d.delivered||
    action==="void"&&!candidate&&!d.envelope||
    action==="acknowledge"&&candidate&&!!d.delivered&&!d.acknowledged||
    action==="authorize"&&candidate&&state.external&&!!d.acknowledged&&!d.consented||
    action==="link"&&!candidate&&state.external&&!!d.consented&&!d.envelope&&/^[A-Za-z0-9_-]{1,128}$/.test(value);
  return allowed?{action,consent:true,reference:d.reference,digest:d.digest,...(action==="link"?{envelope:value}:{})}:null;
}

export type Updates = {
  visits: { company__name: string; day: string }[];
  deadlines: { id: number; title: string; expires: string }[];
  daily: { id: number; title: string; city: string }[];
};
export function chooseAsset(current: string[], asset: Asset, all: Asset[]) {
  const keep =
    (asset.kind === "photo" || asset.kind === "intro") && !current.includes(asset.id)
      ? current.filter((id) => !all.some((item) => item.id === id && item.kind === asset.kind))
      : current;
  return selected(keep, asset.id);
}


// Only provider-issued HTTPS invoice URLs are opened from the read-only native statement.
export function invoiceLink(value:string){
  try{const u=new URL(value);return u.protocol==="https:"&&u.hostname==="invoice.stripe.com"&&!u.username&&!u.password&&!u.port&&!/[\\\s]/.test(value)?u.href:null;}catch{return null;}
}


export function salaryComparisonPath(job:Pick<Job,"title"|"currency"|"period"|"employment">){
  if(!job.title.trim()||!["EUR","CHF"].includes(job.currency)||!["hour","month","year"].includes(job.period)||
     !["full","part","mini","apprenticeship","internship","temporary"].includes(job.employment))return null;
  return "salary-comparison/?"+query({title:job.title,currency:job.currency,period:job.period,employment:job.employment});
}

// Keep older pages only when the server still returns a continuous window.
export function mergePage(previous: Message[], recent: Message[]) {
  const offset = recent.length === 40 ? previous.findIndex(m => m.id === recent[0].id) : -1;
  return {
    overlap: offset >= 0,
    items: offset > 0 ? [...previous.slice(0, offset), ...recent] : recent,
  };
}
