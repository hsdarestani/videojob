import { ReadingPage } from "../ReadingPage";
export const metadata = { title: "VideoJob · Account deletion" };

export default function AccountDeletion() {
  return <ReadingPage
    german={<>
      <h1>Konto löschen</h1>
      <p>Melde dich bei VideoJob an und bestätige die Löschung mit deinem Passwort. Wenn du eine Firma verwaltest, bearbeitet der Support deinen Antrag.</p>
      <h2>Was wird gelöscht?</h2>
      <p>Bei einem persönlichen Konto entfernen wir das Konto und die hochgeladenen Dateien. Unterlagen, die ein Unternehmen bereits außerhalb von VideoJob gespeichert hat, kannst du direkt bei diesem Unternehmen anfragen.</p>
      <p>Für laufende Supportfälle, gesetzliche Nachweise oder Rechtsansprüche erforderliche Daten bleiben so lange gespeichert, wie dieser Zweck es erfordert. Details findest du in der <a href="/privacy#deutsch">Datenschutzerklärung</a>.</p>
      <p>Kein Zugriff mehr? Nutze die Passwortzurücksetzung auf der Anmeldeseite. Gib dein Passwort oder deinen Anmeldelink niemals an Dritte weiter.</p>
      <a href="/#delete-account">Zur Kontolöschung</a>
      <p><a href="/support">Hilfe beim Kontozugriff</a></p>
      <h2>Einzelne Daten löschen lassen</h2>
      <p>Wenn du dein Konto behalten möchtest, öffne <a href="/support">Hilfe und Support</a> und beschreibe, welche Daten du löschen lassen möchtest. Sende kein Passwort und keine Bewerbungsunterlagen.</p>
    </>}
    english={<>
      <h1>Delete your account</h1>
      <p lang="en">Sign in to VideoJob and confirm deletion with your password. If you own a company account, support will review your request.</p>
      <h2>What gets deleted?</h2>
      <p>For a personal account we remove the account and its uploaded files. Contact the employer directly about copies they have already saved outside VideoJob.</p>
      <p>We retain information needed for open support cases, legal recordkeeping or legal claims for as long as that purpose requires. See the <a href="/privacy#english">Privacy Policy</a> for details.</p>
      <p>Locked out? Use password reset on the sign-in page. Never share your password or sign-in link.</p>
      <a href="/#delete-account">Open account deletion</a>
      <p><a href="/support#english">Get help accessing your account</a></p>
      <h2>Request deletion of specific data</h2>
      <p>To keep your account, open <a href="/support#english">Help and support</a> and identify the data you want removed. Keep passwords and application documents out of your request.</p>
    </>}
  />;
}
