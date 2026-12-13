import { LegalLinks } from "./legalLinks";
import type { ReactNode } from "react";

export function ReadingPage({ german, english }: { german: ReactNode; english: ReactNode }) {
  return (
    <main className="readingPage">
      {[true, false].map(en => (
        <article key={String(en)} id={en ? "english" : "deutsch"} lang={en ? "en" : "de"} tabIndex={-1}>
          <header>
            <a href="/">VideoJob</a>
            <a href={en ? "#deutsch" : "#english"} lang={en ? "de" : "en"}>
              {en ? "Deutsch" : "English"}
            </a>
          </header>
          {en ? english : german}
          <footer><LegalLinks en={en}/></footer>
        </article>
      ))}
    </main>
  );
}
