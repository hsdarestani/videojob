import { ReadingPage } from "../ReadingPage";
export const metadata = { title: "VideoJob · Account deletion" };

export default function AccountDeletion() {
  return <ReadingPage
    german={<>
      <h1>Konto löschen</h1>
      <p>Melde dich bei VideoJob an und bestätige die Löschung mit deinem Passwort. Wenn du eine Firma verwaltest, bearbeitet der Support deinen Antrag.</p>
      <h2>Was wird gelöscht?</h2>
      <p>Bei einem persönlichen Konto entfernen wir das Konto und die hochgeladenen Dateien. Unterlagen, die ein Unternehmen bereits außerhalb von VideoJob gespeichert hat, kannst du direkt bei diesem Unternehmen anfragen.</p>
      <p>Kein Zugriff mehr? Nutze die Passwortzurücksetzung auf der Anmeldeseite. Gib dein Passwort oder deinen Anmeldelink niemals an Dritte weiter.</p>
      <a href="/#delete-account">Zur Kontolöschung</a>
      <p><a href="/support">Hilfe beim Kontozugriff</a></p>
    </>}
    english={<>
      <h1>Delete your account</h1>
      <p lang="en">Sign in to VideoJob and confirm deletion with your password. If you own a company account, support will review your request.</p>
      <h2>What gets deleted?</h2>
      <p>For a personal account we remove the account and its uploaded files. Contact the employer directly about copies they have already saved outside VideoJob.</p>
      <p>Locked out? Use password reset on the sign-in page. Never share your password or sign-in link.</p>
      <a href="/#delete-account">Open account deletion</a>
      <p><a href="/support#english">Get help accessing your account</a></p>
    </>}
  />;
}
