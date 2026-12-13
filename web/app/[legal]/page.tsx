import { notFound } from "next/navigation";
import { legalPages, type LegalPath } from "../legalContent";
import { ReadingPage } from "../ReadingPage";
import { LegalNotice } from "../legalLinks";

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
  const content = (en: boolean) => (
    <>
      <h1>{en ? page.englishTitle : page.title}</h1>
      <LegalNotice en={en} />
      {(en ? page.en : page.de).map(([heading, body]) => (
        <section key={heading}><h2>{heading}</h2><p>{body}</p></section>
      ))}
      {legal === "privacy" && (
        <a href={en ? "/account-deletion#english" : "/account-deletion"}>
          {en ? "Delete your account" : "Konto löschen"}
        </a>
      )}
    </>
  );
  return <ReadingPage german={content(false)} english={content(true)} />;
}
