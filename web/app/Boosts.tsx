import { useEffect, useState } from "react";
import { api } from "./api";

type Offers = {
  hours: number;
  jobs: { id: number; title: string }[];
  paid: { job__title: string; expires: string; paused: boolean }[];
};

export function Boosts({
  company,
  en,
  selector,
}: {
  company: number;
  en: boolean;
  selector: React.ReactNode;
}) {
  const path = "boosts/?company=" + company;
  const [offers, set] = useState<Offers>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(false);
  useEffect(() => {
    let mounted = true;
    api<Offers>(path)
      .then((value) => {
        if (mounted) set(value);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [path]);
  if (!offers) return null;
  return (
    <details>
      <summary>
        {en ? "Sponsored videos · Test" : "Gesponserte Videos · Test"}
      </summary>
      {selector}
      <p>
        {en
          ? "Relevant jobs only. Review test price on Stripe."
          : "Nur passende Stellen. Testpreis bei Stripe prüfen."}{" "}
        · {offers.hours} h
      </p>
      {offers.paid.map((item, i) => (
        <p key={i}>
          {item.job__title} ·{" "}
          {item.paused
            ? en
              ? "Paused"
              : "Pausiert"
            : en
              ? "Paid through"
              : "Bezahlt bis"}{" "}
          {new Date(item.expires).toLocaleString(en ? "en-GB" : "de-DE")}
        </p>
      ))}
      {offers.jobs.map((job) => (
        <button
          type="button"
          disabled={busy}
          key={job.id}
          onClick={async () => {
            wait(true);
            fail(false);
            try {
              const { url } = await api<{ url: string }>(path, {
                job: job.id,
                consent: true,
              });
              if (!url.startsWith("https://checkout.stripe.com/"))
                throw Error();
              window.location.assign(url);
            } catch {
              fail(true);
              wait(false);
            }
          }}
        >
          {en ? "Boost" : "Bewerben"} · {job.title}
        </button>
      ))}
      {!offers.jobs.length && (
        <p>{en ? "No eligible videos" : "Keine geeigneten Videos"}</p>
      )}
      {error && (
        <p role="alert">
          {en ? "Checkout unavailable" : "Checkout nicht verfügbar"}
        </p>
      )}
    </details>
  );
}
