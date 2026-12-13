"use client";
import { useState, useEffect } from "react";
import { api, Company, Profile } from "./api";

type Statement = {
  available: boolean;
  until: string | null;
  invoices: { invoice: string; hosted: string }[];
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
  return (
    <StatementView key={path} path={path} en={en}>
      {employer && (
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
      )}
    </StatementView>
  );
}

function StatementView({
  path,
  en,
  children,
}: {
  path: string;
  en: boolean;
  children: React.ReactNode;
}) {
  const [statement, show] = useState<Statement>();
  const [busy, wait] = useState(false);
  const [failed, fail] = useState(false);
  useEffect(() => {
    let mounted = true;
    api<Statement>(path)
      .then((value) => {
        if (mounted) show(value);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [path]);
  if (!statement) return null;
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
        {en ? "Subscriptions & invoices · Test" : "Abos & Rechnungen · Test"}
      </summary>
      <div className="stack">
        {children}
        {statement.until ? (
          <p>
            {en ? "Paid through " : "Bezahlt bis "}
            {new Date(statement.until).toLocaleString(en ? "en-GB" : "de-DE")}
          </p>
        ) : (
          statement.available && (
            <>
              <p>
                {en
                  ? "Use test data only. Review the price and renewal terms on Stripe."
                  : "Nur Testdaten verwenden. Preis und Verlängerung bei Stripe prüfen."}
              </p>
              <button type="button" disabled={busy} onClick={checkout}>
                {en
                  ? "Continue to Stripe test checkout"
                  : "Zum Stripe-Test-Checkout"}
              </button>
            </>
          )
        )}
        {failed && (
          <p role="alert">
            {en ? "Checkout unavailable." : "Checkout nicht verfügbar."}
          </p>
        )}
        <h3>{en ? "Invoices" : "Rechnungen"}</h3>
        {!statement.invoices.length && (
          <p>{en ? "No invoices yet." : "Noch keine Rechnungen."}</p>
        )}
        {statement.invoices.map(({ invoice, hosted }) =>
          hosted ? (
            <a key={invoice} href={hosted} rel="noreferrer" target="_blank">
              {invoice}
            </a>
          ) : (
            <span key={invoice}>{invoice}</span>
          ),
        )}
      </div>
    </details>
  );
}
