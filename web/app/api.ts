export type Profile = {
  role: string;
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
  id: number;
  job: string;
  company_id: number;
  company: string;
  status: string;
  anonymous: boolean;
  profile: { email?: string; profession?: string };
  message: string;
  questions?: string[];
  answers: string[];
  documents: string[];
  photo?: string | null;
  history: { status: string; at: string }[];
};
export type Message = {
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
  moderation_note?: string;
  appeal?: string;
  id: string;
  kind: string;
  state: string;
  approved: boolean;
};
export async function api<T = unknown>(
  path: string,
  data?: unknown,
  method = data ? "POST" : "GET",
): Promise<T> {
  const headers: Record<string, string> = {};
  if (method !== "GET") {
    headers["X-CSRFToken"] = (
      await (await fetch("/api/csrf/", { cache: "no-store" })).json()
    ).csrf;
    if (!(data instanceof FormData))
      headers["Content-Type"] = "application/json";
  }
  const result = await fetch("/api/" + path, {
    method,
    headers,
    cache: "no-store",
    body: data instanceof FormData ? data : JSON.stringify(data),
  });
  if (result.status === 204) return undefined as T;
  const value = await result.json();
  if (!result.ok)
    throw Error(Object.values(value).flat().join(" ") || "Request failed");
  return value;
}
