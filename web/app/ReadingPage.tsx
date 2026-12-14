"use client";

import { useEffect } from "react";
import { LegalLinks } from "./legalLinks";
import type { ReactNode } from "react";

export function ReadingPage({ german, english }: { german: ReactNode; english: ReactNode }) {
  useEffect(() => {
    function syncLanguage() {
      const { hash } = location;
      if (hash === "#english" || hash === "#deutsch") {
        const language = hash === "#english" ? "en" : "de";
        document.documentElement.lang = language;
        try {
          localStorage.setItem("lang", language);
        } catch {
          // A language link also works when browser storage is unavailable.
        }
        return;
      }
      document.documentElement.lang = "de";
      if (!hash) {
        try {
          if (localStorage.getItem("lang") === "en") location.replace("#english");
        } catch {
          // The German page is available without browser storage.
        }
      }
    }
    function onLanguageChange() {
      syncLanguage();
      if (location.hash === "#english" || location.hash === "#deutsch") {
        document.getElementById(location.hash.slice(1))?.focus();
      }
    }
    syncLanguage();
    window.addEventListener("hashchange", onLanguageChange);
    return () => window.removeEventListener("hashchange", onLanguageChange);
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
