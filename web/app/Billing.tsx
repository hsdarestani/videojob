"use client";
import { DemoCommerce } from "./Demo";
import { Boosts } from "./Boosts";
import { useState, useEffect } from "react";
import { api, Company, Profile } from "./api";

type Statement = {
  available: boolean;
  subscription: string | null;
  until: string | null;
  invoices: {
    invoice: string;
    hosted: string;
    created?: string;
    amount_minor?: number | null;
    currency?: string;
  }[];
};

export function Billing({
  en,
  me,
  companies,
}: {
  en: boolean;
  me: Profile;
  companies: Company[];
}) {
  const owners = companies.filter((c) => c.approved && c.owner);
  const [selected, select] = useState<number>();
  const company = owners.find((c) => c.id === selected) || owners[0];
  const employer = me.role === "employer";
  if (employer && !company) return null;
  const path = "billing/" + (employer ? "?company=" + company.id : "");
  const selector = employer && (
        <label>
          {en ? "Company" : "Unternehmen"}
          <select
            value={company.id}
            onChange={(e) => select(Number(e.target.value))}
          >
            {owners.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      );
  return (
    <div key={path}>
      {selector}
      {process.env.NODE_ENV === "development" && <DemoCommerce en={en} company={employer ? company.id : undefined} />}
      {employer && <Boosts company={company.id} en={en} selector={selector} />}
      <PostingPlan path={path} en={en} selector={selector} />
      <StatementView path={path} en={en} selector={selector} />
    </div>
  );
}

function StatementView({
  selector,
  path,
  en,
}: {
  selector: React.ReactNode;
  path: string;
  en: boolean;
}) {
  const [pending, mark] = useState(false);
  const [statement, show] = useState<Statement>();
  const [busy, wait] = useState(false);
  const [failed, fail] = useState(false);
  useEffect(() => {
    let mounted = true;
    api<Statement>(path)
      .then((value) => {
        if (mounted) show(value);
      })
      .catch(() => {
        if (mounted) fail(true);
      });
    return () => {
      mounted = false;
    };
  }, [path]);
  if (!statement) return failed ? (
    <p role="status">{en ? "Billing information could not be loaded." : "Die Abrechnung konnte nicht geladen werden."}</p>
  ) : null;
  async function checkout() {
    wait(true);
    fail(false);
    try {
      const { url } = await api<{ url: string }>(path, { consent: true });
      if (!url.startsWith("https://checkout.stripe.com/")) throw Error();
      window.location.assign(url);
    } catch {
      fail(true);
      wait(false);
    }
  }
  return (
    <details>
      <summary>
        {en ? "Subscriptions & invoices" : "Abos & Rechnungen"}
      </summary>
      <div className="stack">
        {selector}
        {statement.until ? (
          <div>
            {en ? "Paid through " : "Bezahlt bis "}
            {new Date(statement.until).toLocaleString(en ? "en-GB" : "de-DE")}
            <button type="button" disabled={busy || pending} onClick={async () => {
              if (!window.confirm(en ? "Cancel this subscription immediately?" : "Dieses Abo sofort kündigen?")) return;
              wait(true); fail(false);
              try {
                await api(path, { action: "cancel", subscription: statement.subscription, consent: true });
                mark(true);
              } catch { fail(true); }
              finally { wait(false); }
            }}>{pending ? (en ? "Cancellation requested" : "Kündigung angefragt") : (en ? "Cancel subscription" : "Abo kündigen")}</button>
          </div>
        ) : (
          statement.available && (
            <>
              <p>
                {en
                  ? "Review the price and renewal terms on Stripe."
                  : "Preis und Verlängerung bei Stripe prüfen."}
              </p>
              <button type="button" disabled={busy} onClick={checkout}>
                {en
                  ? "Continue to Stripe checkout"
                  : "Zum Stripe-Checkout"}
              </button>
            </>
          )
        )}
        {failed && (
          <p role="alert">
            {en ? "Request failed. Check your subscription before trying again." : "Anfrage fehlgeschlagen. Prüfe vor dem nächsten Versuch dein Abo."}
          </p>
        )}
        <h3>{en ? "Invoices" : "Rechnungen"}</h3>
        {!statement.invoices.length && (
          <p>{en ? "No invoices yet." : "Noch keine Rechnungen."}</p>
        )}
        {statement.invoices.length > 0 && (
          <ul className="stack">
            {statement.invoices.map(({ invoice, hosted, created, amount_minor, currency }) => {
              const locale = en ? "en-GB" : "de-DE";
              const amount = typeof amount_minor === "number" &&
                (currency === "eur" || currency === "chf")
                ? new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount_minor / 100)
                : null;
              const recorded = created ? new Date(created).toLocaleDateString(locale) : null;
              return (
                <li key={invoice}>
                  {hosted ? (
                    <a href={hosted} rel="noreferrer" target="_blank">
                      {en ? "View invoice" : "Rechnung ansehen"} · {invoice}
                    </a>
                  ) : <span>{invoice} · {en ? "Link unavailable" : "Link nicht verfügbar"}</span>}
                  {(amount || recorded) && <div>
                    {[amount, recorded && ((en ? "Recorded " : "Erfasst am ") + recorded)].filter(Boolean).join(" · ")}
                  </div>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </details>
  );
}

type Plan = { tier: "basic" | "employer"; basic: number; contract: number; credits: number; purchase: boolean };

function PostingPlan({ path, en, selector }: { path: string; en: boolean; selector: React.ReactNode }) {
  const [attempt, retry] = useState("");
  const [plan, show] = useState<Plan>();
  const [code, setCode] = useState("");
  const [busy, wait] = useState(false);
  const [failed, fail] = useState(false);
  const endpoint = path.replace("billing/", "plan/");
  useEffect(() => {
    let mounted = true;
    api<Plan>(endpoint).then(result => { if (mounted) show(result); }).catch(() => {});
    return () => { mounted = false; };
  }, [endpoint]);
  if (!plan) return null;
  if (plan.tier === "basic")
    return <p>{en ? "Free basic access" : "Kostenloser Basiszugang"}</p>;
  return <section className="stack">
    {selector}
    <strong>{process.env.NODE_ENV==="development" && "Test · "}{en ? "Available postings" : "Verfügbare Anzeigen"}</strong>
    <p>{en ? "Free" : "Kostenlos"} {plan.basic} · {en ? "Contract" : "Vertrag"} {plan.contract} · {en ? "Credits" : "Guthaben"} {plan.credits}</p>
    {plan.purchase && <button type="button" disabled={busy} onClick={async () => {
      const key = attempt || crypto.randomUUID();
      retry(key); wait(true); fail(false);
      try {
        const { url } = await api<{url: string}>(endpoint.replace("plan/", "plan/buy/"), {consent:true, attempt:key});
        if (!url.startsWith("https://checkout.stripe.com/")) throw Error();
        window.location.assign(url);
      } catch { fail(true); wait(false); }
    }}>{en ? "One posting · Review price in Stripe checkout" : "Eine Anzeige · Preis im Stripe-Checkout prüfen"}</button>}
    <label>{en ? "Voucher for one posting" : "Gutschein für eine Anzeige"}
      <input maxLength={64} value={code} onChange={event => setCode(event.target.value)} />
    </label>
    <button type="button" disabled={busy || !code.trim()} onClick={async () => {
      wait(true); fail(false);
      try {
        show(await api<Plan>(endpoint, {code}));
        setCode("");
      } catch { fail(true); }
      finally { wait(false); }
    }}>{en ? "Redeem" : "Einlösen"}</button>
    {failed && <p role="alert">{en ? "Request failed." : "Anfrage fehlgeschlagen."}</p>}
  </section>;
}
