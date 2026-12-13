import { test } from "node:test";
import assert from "node:assert/strict";
import {
  instant,
  mergePage,
  submission,
  normalizeRoot,
  query,
  client,
  selected,
  tags,
  workPreferences,
  workPreferencePatch,
  extraProfile,
  extraProfilePatch,
  aiRequest,
  aiDraftText,
  agreementAction,
  courseLink,
  invoiceLink,
} from "./core.ts";
process.env.TZ = "Europe/Berlin";
test("native billing opens only hosted invoice URLs",()=>{
  assert.equal(invoiceLink("https://invoice.stripe.com/i/test"),"https://invoice.stripe.com/i/test");
  for(const url of ["https://checkout.stripe.com/x","http://invoice.stripe.com/i","https://invoice.stripe.com@evil.org","https://invoice.stripe.com.evil.org/i","https://invoice.stripe.com:444/i"])assert.equal(invoiceLink(url),null);
});
test("course links must be HTTPS without credentials or alternate ports",()=>{
  assert.equal(courseLink("https://learn.example.org/course"),"https://learn.example.org/course");
  for(const url of ["http://learn.example.org","https://learn.example.org@evil.org","https://learn.example.org:444/course","javascript:alert(1)","https://learn.example.org\\evil"])assert.equal(courseLink(url),null);
});
test("agreement actions are version-bound, consented and never mark a signature locally",()=>{
  const agreement={reference:"ref",digest:"digest",terms:"terms",delivered:"date",acknowledged:null,consented:null,envelope:null,signed:null,voided:null};
  const state={status:"contract_received",external:false,agreement,feedback:false};
  assert.equal(agreementAction(state,false,"acknowledge"),null);
  assert.deepEqual(agreementAction(state,true,"acknowledge"),{action:"acknowledge",consent:true,reference:"ref",digest:"digest"});
  assert.equal(agreementAction(state,true,"authorize"),null);
  assert.equal(agreementAction(state,true,"signed"),null);
  assert.equal(agreementAction({...state,status:"signed"},false,"void"),null);
  assert.equal(agreementAction({...state,external:true,agreement:{...agreement,acknowledged:"date",consented:"date"}},false,"link","bad envelope"),null);
});
test("AI request is limited to explicit consent, eligible purpose and selected target",()=>{
  const config={enabled:true,policy:"fixture",providers:["test"],purposes:["application","parse","vacancy","variant"],applications_per_day:1,premium_variants_left:0};
  assert.equal(aiRequest(config,"application","de","QA",false,4,0),null);
  assert.equal(aiRequest(config,"application","de","QA",true,0,0),null);
  assert.equal(aiRequest({...config,applications_per_day:0},"application","de","QA",true,4,0),null);
  assert.equal(aiRequest(config,"variant","de","QA",true,4,0),null);
  assert.equal(aiRequest(config,"vacancy","de","QA",true,0,0),null);
  assert.deepEqual(aiRequest(config,"application","de","QA",true,4,0),{purpose:"application",locale:"de",excerpt:"QA",consent:true,policy:"fixture",job:4});
  assert.equal(aiDraftText({id:"x",requires_review:true,fields:[{field:"skills",quote:"QA",start:0}]},{skills:"Skills"}),"Skills · QA");
});
test("DACH clock changes and impossible dates cannot silently shift an interview", () => {
  for (const bad of [
    "2026-03-29 02:10",
    "2026-10-25 02:30",
    "2026-02-29 09:00",
    "2026-04-04T24:00",
    "",
  ])
    assert.equal(instant(bad), null);
  assert.equal(instant("2026-07-14 08:15"), "2026-07-14T06:15:00.000Z");
  assert.equal(instant("2026-12-14 08:15"), "2026-12-14T07:15:00.000Z");
});
test("anonymous application cannot carry text, documents or answers", () => {
  assert.deepEqual(
    submission(true, [], ["secret"], "secret", ["private"], []),
    { anonymous: true, consent: true, share_identity: false },
  );
  assert.equal(submission(true, ["question"], [], "", [], []), null);
});
test("only approved ready candidate attachments can accompany completed questions", () => {
  const assets = [
    { kind: "cv", state: "ready", id: "a", approved: true },
    { kind: "certificate", state: "ready", id: "b", approved: false },
    { kind: "intro", state: "ready", id: "c", approved: true },
    { kind: "cv", state: "queued", id: "d", approved: true },
    { kind: "intro", state: "ready", id: "f", approved: true },
    { kind: "job", state: "ready", id: "g", approved: true },
    { kind: "intro", state: "ready", id: "h", approved: false },
  ];
  for (const id of ["b", "d", "e", "g", "h"])
    assert.equal(submission(false, [], [], "", [id], assets), null);
  assert.equal(submission(false, [], [], "", ["c", "f"], assets), null);
  assert.deepEqual(chooseAsset(["a", "c"], assets[4], assets), ["a", "f"]);
  for (const answers of [[], [" "], ["a", "b"]])
    assert.equal(submission(false, ["q"], answers, "", [], assets), null);
  assert.deepEqual(submission(false, ["q"], [" yes "], " Hi ", ["a", "c"], assets), {
    consent: true,
    anonymous: false,
    share_identity: true,
    answers: ["yes"],
    message: "Hi",
    documents: ["a", "c"],
  });
});
test("work preferences preserve date, currency and zero and can be cleared", () => {
  const p = workPreferences({ salary: 0, maximum: 45000, hours: 32, start: "2026-10-25",
    currency: "CHF", period: "year", permits: ["CH"], relocate: true });
  assert.deepEqual(workPreferencePatch(p), { salary: 0, maximum: 45000, hours: 32,
    start: "2026-10-25", currency: "CHF", period: "year", permits: ["CH"], relocate: true });
  assert.equal(workPreferencePatch({ ...p, hours: "", start: "" }).start, null);
  assert.equal(workPreferencePatch({ ...p, hours: "" }).hours, null);
  assert.throws(() => workPreferencePatch({ ...p, hours: "0" }));
  assert.throws(() => workPreferencePatch({ ...p, salary: "50000" }));
});
test("extended profile fields round trip without dropping explicit clears", () => {
  const p = extraProfile({first_name:"Ana", years:0, cities:["Berlin","Bonn"], interests:["QA"], distance:12});
  const result = extraProfilePatch(p);
  assert.equal(result.first_name,"Ana");
  assert.equal(result.years,0);
  assert.deepEqual(result.cities,["Berlin","Bonn"]);
  assert.equal(extraProfilePatch({...p,first_name:"",distance:""}).distance,null);
  assert.throws(()=>extraProfilePatch({...p,years:"101"}));
});
test("query encoding, tags and immutable toggles", () => {
  assert.equal(
    query({ q: "  C++ & UI", city: "", experience: "0" }),
    "q=C%2B%2B%20%26%20UI&experience=0",
  );
  assert.deepEqual(tags(" UX, QA,UX,  "), ["UX", "QA"]);
  assert.deepEqual(selected(["a", "b"], "a"), ["b"]);
});
test("release device endpoint must use HTTPS and an explicit API base", () => {
  assert.equal(
    normalizeRoot("https://example.test/api"),
    "https://example.test/api/",
  );
  for (const bad of [
    "http://localhost:8000/api",
    "http://example.test/api",
    "https://user:pw@example.test/api",
    "https://example.test/api/?test=1",
  ])
    assert.throws(() => normalizeRoot(bad));
  assert.equal(
    normalizeRoot("http://10.0.2.2:8000/api", true),
    "http://10.0.2.2:8000/api/",
  );
});
test("bearer sessions expire only after authentication fails, not on resource denial", async (t) => {
  let valid = true,
    ended = false;
  const api = client("https://example.test/api/", "fixture", () => {
    ended = true;
  });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.headers.Authorization, "Bearer fixture");
    assert.equal(options.credentials, "omit");
    return new Response("{}", {
      status: valid && url.endsWith("me/") ? 200 : 403,
    });
  });
  await assert.rejects(api("private/"));
  assert.equal(ended, false);
  valid = false;
  await assert.rejects(api("private/"));
  assert.equal(ended, true);
});

import { feedPath, meetingProposal } from "./core.ts";
test("coordinates only leave the device in nearby mode", () => {
  const filters = { mode: "nearby", lat: "0", lon: "13", q: " UI " };
  assert.equal(
    feedPath(filters),
    "jobs/?q=UI&mode=nearby&lat=0&lon=13&radius=30&offset=0",
  );
  assert.equal(feedPath({ ...filters, lon: "" }), null);
  assert.equal(feedPath({ ...filters, radius: "-1" }), null);
  assert.equal(
    feedPath({ ...filters, mode: "saved" }, 25),
    "jobs/?q=UI&mode=saved&offset=25",
  );
});
test("internship, apprenticeship and DACH filters stay distinct", () => {
  const base = { mode: "for-you", q: "", country: "AT", employment: "internship" };
  assert.equal(feedPath(base), "jobs/?country=AT&employment=internship&mode=for-you&offset=0");
  assert.equal(
    feedPath({ ...base, employment: "apprenticeship", country: "CH" }, 25),
    "jobs/?country=CH&employment=apprenticeship&mode=for-you&offset=25",
  );
  assert.equal(
    feedPath({ ...base, country: "", employment: "" }),
    "jobs/?mode=for-you&offset=0",
  );
  assert.equal(feedPath({ ...base, employment: "training" }), null);
  assert.equal(feedPath({ ...base, country: "US" }), null);
});
test("meeting proposals validate duration and carry a UTC instant", () => {
  assert.equal(meetingProposal("hi", "2026-03-29 02:10", "30", "phone"), null);
  assert.equal(meetingProposal("hi", "2026-04-04 10:00", "4", "phone"), null);
  assert.deepEqual(
    meetingProposal(" hi ", "2026-04-04 10:00", "45", "onsite"),
    {
      kind: "interview",
      meeting: "onsite",
      text: "hi",
      starts: "2026-04-04T08:00:00.000Z",
      minutes: 45,
    },
  );
});
test("device role switch includes CSRF and existing device authorization", async (t) => {
  const root = "https://example.test/api/";
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.credentials, "include");
    if (url === root + "csrf/") return Response.json({ csrf: "csrf" });
    assert.equal(options.headers.Authorization, "Bearer old");
    assert.equal(options.headers["X-CSRFToken"], "csrf");
    assert.equal(options.headers.Referer, root);
    return Response.json({ token: "next" });
  });
  assert.equal(
    (await client(root, "old")("demo/", { device: true, role: "employer" }))
      .token,
    "next",
  );
});

import { instantApplication, appendJobs, clipQueue } from "./core.ts";
test("instant apply requires explicit visibility, consent and completed profile", () => {
  const p = {
    role: "candidate",
    adult: true,
    visibility: "visible",
    preferences: { instant: true },
    city: "Bonn",
    profession: "QA",
  };
  const job = { questions: [] };
  for (const patch of [
    { role: "employer" },
    { adult: false },
    { visibility: "anonymous" },
    { visibility: "private" },
    { city: " " },
    { profession: "" },
    { preferences: { instant: "false" } },
    { preferences: {} },
  ])
    assert.equal(instantApplication({ ...p, ...patch }, job), null);
  assert.equal(instantApplication(p, { questions: ["Why?"] }), null);
  assert.deepEqual(instantApplication(p, job), {
    instant: true,
    consent: true,
    anonymous: false,
    share_identity: true,
    answers: [],
    documents: [],
    message: "",
  });
});
test("duplicate or empty last page stays put, additional jobs advance once", () => {
  const jobs = [{ id: 1 }, { id: 2 }];
  for (const page of [[], jobs, Array(25).fill(jobs[1])])
    assert.deepEqual(appendJobs(jobs, page, 1), {
      items: jobs,
      index: 1,
      more: false,
    });
  assert.deepEqual(appendJobs(jobs, [jobs[1], { id: 3 }, { id: 3 }], 1), {
    items: [...jobs, { id: 3 }],
    index: 2,
    more: false,
  });
});
test("only current feed player is active and only its immediate successor warms", () => {
  const jobs = [
    { id: 1, videos: [] },
    { id: 2, videos: ["a", "b"] },
    { id: 3, videos: ["c"] },
    { id: 4, videos: ["d"] },
  ];
  assert.deepEqual(clipQueue(jobs, 0), [{ job: 2, id: "a", active: false }]);
  assert.deepEqual(clipQueue(jobs, 1), [
    { job: 2, id: "a", active: true },
    { job: 3, id: "c", active: false },
  ]);
  assert.deepEqual(clipQueue(jobs, 3), [{ job: 4, id: "d", active: true }]);
});
test("salary only narrows results together with a currency and gross period", () => {
  const values = { mode: "for-you", currency: "CHF", period: "hour" };
  assert.equal(feedPath(values), "jobs/?mode=for-you&offset=0");
  assert.equal(
    feedPath({ ...values, salary: "20" }),
    "jobs/?currency=CHF&period=hour&salary=20&mode=for-you&offset=0",
  );
  for (const patch of [{ period: "" }, { currency: "USD" }, { salary: "NaN" }])
    assert.equal(feedPath({ ...values, salary: "20", ...patch }), null);
});

import { resumeAction, linkRequest } from "./core.ts";
test("draft CVs cannot become profile snapshots without approval", () => {
  const draft = { id: 4, title: "my title", body: "private", approved: false };
  assert.equal(resumeAction("use", draft), null);
  assert.deepEqual(resumeAction("approve", draft), {
    id: 4,
    action: "approve",
    consent: true,
  });
  assert.deepEqual(resumeAction("use", { ...draft, approved: true }), {
    id: 4,
    action: "use",
    consent: true,
  });
  assert.deepEqual(resumeAction("delete", draft), {
    id: 4,
    action: "delete",
    consent: false,
  });
});
test("restricted email invitations never include login credentials", () => {
  assert.deepEqual(linkRequest(" a@example.test ", "verify", true), {
    email: "a@example.test",
    purpose: "verify",
    language: "en",
  });
  assert.deepEqual(linkRequest("a@example.test", "reset", false), {
    email: "a@example.test",
    purpose: "reset",
    language: "de",
  });
  assert.equal(linkRequest("", "verify", false), null);
});
test("folder names only leave the device in saved mode", () => {
  assert.equal(
    feedPath({ mode: "for-you", folder: "private" }),
    "jobs/?mode=for-you&offset=0",
  );
  assert.equal(
    feedPath({ mode: "saved", folder: " New & old " }),
    "jobs/?folder=New%20%26%20old&mode=saved&offset=0",
  );
});
import { freshThread, calendar } from "./core.ts";
test("withdrawal re-fetches the server-redacted snapshot and revoked membership cannot fall through to another applicant", async () => {
  const seen = [];
  let id = 5;
  const api = async (path) => {
    seen.push(path);
    if (path === "applications/?limit=1&before=6")
      return [{ id, status: "withdrawn", profile: {} }];
    if (path === "applications/5/messages/?limit=40") return [];
    throw Error("unexpected route");
  };
  assert.deepEqual(await freshThread(api, 5), {
    application: { id: 5, status: "withdrawn", profile: {} },
    messages: [],
  });
  id = 4;
  await assert.rejects(freshThread(api, 5), { status: 404 });
  assert.equal(seen.length, 3);
});
test("calendar suppresses cancelled and disabled reminders even if delivery races a refresh", async () => {
  const api = async (path, data, method) => {
    if (path === "calendar/") return [{ id: 1 }];
    assert.equal(path, "hiring/reminders/");
    assert.equal(method, data ? "PATCH" : "GET");
    return { enabled: data?.enabled ?? true, due: [{ id: 1 }, { id: 2 }] };
  };
  assert.deepEqual((await calendar(api)).due, [{ id: 1 }]);
  assert.deepEqual((await calendar(api, false)).due, []);
});
import { chooseAsset } from "./core.ts";
test("profile photo is optional, replaceable, approved and never sent anonymously", () => {
  const assets = ["a", "b", "c"].map((id) => ({
    id,
    kind: "photo",
    state: "ready",
    approved: id !== "c",
  }));
  assert.deepEqual(chooseAsset(["cv", "a"], assets[1], assets), ["cv", "b"]);
  assert.deepEqual(chooseAsset(["a"], assets[0], assets), []);
  assert.equal(submission(false, [], [], "", ["a", "b"], assets), null);
  assert.equal(submission(false, [], [], "", ["c"], assets), null);
  assert.deepEqual(submission(false, [], [], "", ["a"], assets).documents, [
    "a",
  ]);
  assert.equal(
    submission(true, [], [], "", ["a"], assets).documents,
    undefined,
  );
});


import {salaryComparisonPath} from "./core.ts";
test("salary comparisons preserve the exact comparable pay dimensions",()=>{
 const job={title:"QA & Test",currency:"CHF",period:"month",employment:"part"};
 const path=salaryComparisonPath(job);
 assert.ok(path);
 assert.deepEqual(Object.fromEntries(new URLSearchParams(path.split("?")[1])),job);
 assert.equal(salaryComparisonPath({...job,currency:"USD"}),null);
 assert.equal(salaryComparisonPath({...job,period:""}),null);
});

test("HTML at the CSRF endpoint blocks the write without exposing markup", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    calls.push(url);
    return new Response("<!doctype html>", {headers: {"Content-Type": "text/html"}});
  });
  const api = client("https://example.test/api/");
  await assert.rejects(api("demo/", {device:true}), {status:502});
  assert.deepEqual(calls, ["https://example.test/api/csrf/"]);
  await assert.rejects(api("me/"), {status:502});
});
test("chat refresh keeps paged history, updates responses and resets on gaps", () => {
  const previous = Array.from({length:80}, (_,id)=>({id}));
  const fresh = Array.from({length:40}, (_,i)=>({id:i+41,accepted:true}));
  const {items} = mergePage(previous,fresh);
  assert.deepEqual(items.map(m=>m.id),Array.from({length:81},(_,i)=>i));
  assert.equal(items[41].accepted,true);
  assert.equal(mergePage(previous,fresh.map(m=>({id:m.id+100}))).overlap,false);
  assert.deepEqual(mergePage(previous,[]).items,[]);
});
