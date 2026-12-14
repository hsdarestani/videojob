import React, { useContext, useEffect, useState } from "react";
import { Alert, Text, View } from "react-native";
import type { Api, Asset, Company, Job } from "./core";
import { Button, Field, Theme } from "./ui";

type Props = {
  api: Api;
  en: boolean;
  run: (fn: () => Promise<void>) => void;
  videos: () => void;
  candidates: (job: Job) => void;
};

const blank = {
  title: "", description: "", city: "", office: "", industry: "",
  country: "DE", employment: "full", salary: "", period: "month", currency: "EUR",
  benefits: "", questions: "", remote: false, videos: [] as string[],
};

export function Vacancies({ api, en, run, videos, candidates }: Props) {
  const c = useContext(Theme);
  const t = (de: string, english: string) => en ? english : de;
  const [companies, setCompanies] = useState<Company[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [companyId, select] = useState<number>();
  const [editing, setEditing] = useState<Job | null>();
  const [draft, setDraft] = useState(blank);
  const [createCompany, showCompany] = useState(false);
  const [companyName, nameCompany] = useState("");
  const [locations, setLocations] = useState("");
  const [loaded, setLoaded] = useState(false);
  const company = companies.find((row) => row.id === companyId);
  const groups = {flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8};

  async function load() {
    const [orgs, vacancies, media] = await Promise.all([
      api<Company[]>("companies/"), api<Job[]>("jobs/"), api<Asset[]>("assets/"),
    ]);
    setCompanies(orgs);
    setJobs(vacancies);
    setAssets(media.filter((asset) => asset.kind === "job" && asset.state === "ready" && asset.approved));
    select((old) => orgs.some((o) => o.id === old) ? old : orgs[0]?.id);
    setLoaded(true);
  }
  useEffect(() => {
    run(load);
  }, []);

  function form(job: Job | null) {
    setEditing(job);
    setDraft(job ? {...blank, title: job.title, description: job.description, office: job.office ?? "", videos: job.videos} : blank);
  }
  function write<K extends keyof typeof blank>(key: K, value: (typeof blank)[K]) {
    setDraft((current) => ({...current, [key]: value}));
  }
  function field(key: "title" | "description" | "city" | "industry" | "salary" | "benefits" | "questions",
                 label: string, maxLength: number, multiline = false) {
    return <Field label={label} value={draft[key]} maxLength={maxLength} multiline={multiline}
      keyboardType={key === "salary" ? "number-pad" : "default"} onChangeText={(text) => write(key, text)} />;
  }
  function choice(key: "office" | "country" | "employment" | "period" | "currency", values: [string, string][]) {
    return <View style={groups}>{values.map(([value, label]) => <Button key={value} label={label}
      variant={draft[key] === value ? "primary" : "soft"} action={() => write(key, value)} />)}</View>;
  }
  function confirm(title: string, message: string, action: () => Promise<void>) {
    Alert.alert(title, message, [
      {text: t("Abbrechen", "Cancel"), style: "cancel"},
      {text: title, onPress: () => run(action)},
    ]);
  }
  async function submit() {
    if (!company?.approved || !draft.title.trim() || !draft.description.trim()) return;
    const edit = {title: draft.title.trim(), description: draft.description.trim(), videos: draft.videos,
      ...(draft.office !== (editing?.office ?? "") ? {office: draft.office} : {})};
    if (editing) await api(`jobs/${editing.id}/manage/`, edit, "PATCH");
    else {
      const questions = draft.questions.split("\n").map((row) => row.trim()).filter(Boolean);
      if (questions.length > 3 || questions.some((row) => row.length > 200)) {
        Alert.alert(t("Maximal drei Fragen mit je 200 Zeichen.", "Enter up to three questions of 200 characters each."));
        return;
      }
      if (draft.salary && !/^\d{1,8}$/.test(draft.salary)) {
        Alert.alert(t("Bruttogehalt prüfen", "Check gross salary"));
        return;
      }
      await api("jobs/", {
        ...edit, company: company.id, city: draft.city.trim(), country: draft.country,
        employment: draft.employment, industry: draft.industry.trim(), currency: draft.currency,
        period: draft.period, salary: draft.salary === "" ? null : Number(draft.salary),
        remote: draft.remote, benefits: draft.benefits.split(",").map((row) => row.trim()).filter(Boolean),
        questions,
      });
    }
    setEditing(undefined);
    await load();
  }
  return <View style={{gap: 14}}>
    <Text accessibilityRole="header" style={{color: c.ink, fontSize: 24, fontWeight: "700"}}>
      {t("Stellen verwalten", "Manage vacancies")}
    </Text>
    {!loaded && <Button label={t("Stellen laden", "Load vacancies")} action={() => run(load)} />}
    {companies.map((org) => <Button key={org.id} label={org.name + (org.approved ? "" : t(" · In Prüfung", " · Pending review"))}
      variant={companyId === org.id ? "primary" : "soft"}
      action={() => {select(org.id); setEditing(undefined); showCompany(false);}} />)}
    {loaded && <Button label={t("Unternehmen hinzufügen", "Add company")} action={() => {showCompany(!createCompany); setEditing(undefined);}} />}
    {createCompany && <>
      <Field label={t("Firmenname", "Company name")} value={companyName} onChangeText={nameCompany} maxLength={140} />
      <Field label={t("Niederlassungen, eine pro Zeile", "Offices, one per line")} value={locations}
        onChangeText={setLocations} multiline maxLength={2500} />
      <Button variant="primary" label={t("Zur Prüfung senden", "Submit for review")} disabled={!companyName.trim()}
        action={() => run(async () => {
          const created = await api<Company>("companies/", {
            name: companyName.trim(), locations: locations.split("\n").map((row) => row.trim()).filter(Boolean),
          });
          showCompany(false); nameCompany(""); setLocations(""); select(created.id); await load();
        })} />
    </>}
    {company?.approved && !createCompany && <>
      <View style={groups}>
        <Button label={t("Neue Stelle", "New vacancy")} action={() => form(null)} />
        <Button label={t("Jobvideos", "Job videos")} action={videos} />
        <Button label={t("Aktualisieren", "Refresh")} variant="ghost" action={() => run(load)} />
      </View>
      {editing !== undefined && <View style={{backgroundColor:c.panel, padding:16, borderRadius:16, gap:12}}>
        <Text accessibilityRole="header" style={{color:c.ink, fontSize:18, fontWeight:"700"}}>
          {editing ? t("Stelle bearbeiten", "Edit vacancy") : t("Neue Stelle", "New vacancy")}
        </Text>
        {field("title", t("Stellentitel", "Vacancy title"), 140)}
        {field("description", t("Beschreibung", "Description"), 10000, true)}
        {!editing && field("city", t("Arbeitsort", "Job city"), 100)}
        <Text style={{color:c.ink}}>{t("Niederlassung", "Office")}</Text>
        {choice("office", [["",t("Wie Arbeitsort", "Same as job city")], ...company.locations.map((office): [string, string] => [office, office])])}
        {!editing && <>
          {choice("country", [["DE","Deutschland"],["AT","Österreich"],["CH","Schweiz"]])}
          <Text style={{color:c.ink}}>{t("Arbeitsmodell", "Employment")}</Text>
          {choice("employment", [
            ["full",t("Vollzeit","Full time")],["part",t("Teilzeit","Part time")],
            ["mini","Minijob"],["temporary",t("Befristet","Temporary")],
            ["apprenticeship",t("Ausbildung","Apprenticeship")],["internship",t("Praktikum","Internship")],
          ])}
          {field("industry", t("Branche", "Industry"), 80)}
          {field("salary", t("Bruttogehalt", "Gross salary"), 8)}
          {choice("currency", [["EUR","EUR"],["CHF","CHF"]])}
          {choice("period", [["hour",t("Stunde","Hour")],["month",t("Monat","Month")],["year",t("Jahr","Year")]])}
          <Button label={t("Remote möglich", "Remote available")} variant={draft.remote ? "primary" : "soft"}
            action={() => write("remote", !draft.remote)} />
          {field("benefits", t("Vorteile, kommagetrennt", "Benefits, comma separated"), 1000)}
          {field("questions", t("Bewerbungsfragen, eine pro Zeile", "Application questions, one per line"), 602, true)}
        </>}
        <Text style={{color:c.ink}}>{t("Freigegebene Videos in Anzeigereihenfolge", "Approved videos in display order")}</Text>
        {[...new Set([...draft.videos, ...assets.map((asset) => asset.id)])].map((id) => {
          const image = assets.find((asset) => asset.id === id);
          const position = draft.videos.indexOf(id);
          const label = image?.created ? new Date(image.created).toLocaleString(en ? "en-GB" : "de-DE") : id.slice(0, 8);
          return <Button key={id} label={position < 0 ? label : `${position + 1} · ${label}`}
            variant={position < 0 ? "soft" : "primary"} disabled={position < 0 && draft.videos.length >= 3}
            action={() => write("videos", position < 0 ? [...draft.videos, id] : draft.videos.filter((clip) => clip !== id))} />;
        })}
        <Button variant="primary" label={editing ? t("Änderungen speichern", "Save changes") : t("Veröffentlichen", "Publish")}
          disabled={!draft.title.trim() || !draft.description.trim() || (!editing && !draft.city.trim())}
          action={() => editing ? run(submit) : confirm(t("Stelle veröffentlichen", "Publish vacancy"), draft.title, submit)} />
        <Button label={t("Abbrechen", "Cancel")} variant="ghost" action={() => setEditing(undefined)} />
      </View>}
      {jobs.filter((job) => job.company === company.id).map((job) => <View key={job.id}
        style={{backgroundColor:c.panel, borderRadius:16, padding:14, gap:8}}>
        <Text style={{color:c.ink, fontSize:17, fontWeight:"700"}}>{job.title}</Text>
        <Text style={{color:c.muted}}>{[job.city, job.office].filter(Boolean).join(" · ")}</Text>
        <View style={groups}>
          <Button label={t("Talente suchen", "Find candidates")} action={() => candidates(job)} />
          {company.owner && <Button label={t("Bearbeiten", "Edit")} action={() => form(job)} />}
          {company.owner && (!job.expires || new Date(job.expires).getTime() > Date.now()) &&
            <Button variant="ghost" label={t("Schließen", "Close")} action={() => confirm(
              t("Stelle schließen", "Close vacancy"),
              t("Bestehende Bewerbungen bleiben verfügbar.", "Existing applications remain available."),
              async () => {await api(`jobs/${job.id}/manage/`, {close:true, consent:true}, "PATCH"); setEditing(undefined); await load();},
            )} />}
        </View>
      </View>)}
    </>}
  </View>;
}
