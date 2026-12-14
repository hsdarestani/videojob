"use client";

import { useEffect } from "react";
import { LegalLinks } from "./legalLinks";
import type { ReactNode } from "react";

export function ReadingPage({ german, english }: { german: ReactNode; english: ReactNode }) {
  useEffect(() => {
    function syncLanguage() {
      const explicit = location.hash === "#english" ? "en" : location.hash === "#deutsch" ? "de" : null;
      if (explicit) {
        document.documentElement.lang = explicit;
        localStorage.setItem("lang", explicit);
        return;
      }
      if (!location.hash && localStorage.getItem("lang") === "en") {
        location.replace("#english");
      }
    }
    syncLanguage();
    window.addEventListener("hashchange", syncLanguage);
    return () => window.removeEventListener("hashchange", syncLanguage);
  }, []);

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
