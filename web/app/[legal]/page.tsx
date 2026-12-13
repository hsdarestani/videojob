import { notFound } from "next/navigation";
import { legalPages, type LegalPath } from "../legalContent";
import { LegalNotice, LegalLinks } from "../legalLinks";

type Props = { params: Promise<{ legal: string }> };
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(legalPages).map((legal) => ({ legal }));
}

export async function generateMetadata({ params }: Props) {
  const { legal } = await params;
  const page = Object.hasOwn(legalPages, legal) ? legalPages[legal as LegalPath] : notFound();
  return { title: `VideoJob · ${page.title}` };
}

export default async function Legal({ params }: Props) {
  const { legal } = await params;
  const page = Object.hasOwn(legalPages, legal) ? legalPages[legal as LegalPath] : notFound();
  return (
    <main className="workspace">
      <a href="/">VideoJob</a>
      <LegalLinks />
      <h1>{page.title}</h1>
      <LegalNotice />
      <a href="#english" lang="en">English version</a>
      {page.de.map(([heading, body]) => (
        <section key={heading}><h2>{heading}</h2><p>{body}</p></section>
      ))}
      <section id="english" lang="en">
        <h2>{page.englishTitle}</h2>
        {page.en.map(([heading, body]) => (
          <section key={heading}><h3>{heading}</h3><p>{body}</p></section>
        ))}
      </section>
      {legal === "privacy" && (
        <a href="/account-deletion">Konto löschen <span lang="en">/ Delete your account</span></a>
      )}
    </main>
  );
}
