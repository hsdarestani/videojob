import { ReadingPage } from "../ReadingPage";

export const metadata = { title: "VideoJob · Support" };

const companyContact = "https://aplus-solution.de/kontakt/";

export default function Support() {
  return (
    <ReadingPage
      german={<>
        <h1>VideoJob-Support</h1>
        <p>Öffne in deinem Profil oder Firmenkonto „Hilfe und Support“, um eine Anfrage zu senden oder eine Antwort zu lesen.</p>
        <p>Wenn du dich nicht anmelden kannst, wende dich über die Kontaktseite von A+ Solution an uns. Nenne VideoJob und beschreibe dein Anliegen. Sende kein Passwort und keine Bewerbungsunterlagen.</p>
        <p><a href={companyContact}>Kontakt zu A+ Solution</a></p>
        <p><a href="/account-deletion">Konto löschen</a></p>
      </>}
      english={<>
        <h1>VideoJob support</h1>
        <p>Open Help and support in your profile or company account to send a request or read a reply.</p>
        <p>If you cannot sign in, use the A+ Solution contact page. Mention VideoJob and describe the issue. Keep passwords and application documents out of your message.</p>
        <p><a href={companyContact}>Contact A+ Solution</a></p>
        <p><a href="/account-deletion#english">Delete an account</a></p>
      </>}
    />
  );
}
