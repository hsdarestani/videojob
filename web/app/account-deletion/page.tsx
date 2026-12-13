import { ReadingPage } from "../ReadingPage";
export const metadata = { title: "VideoJob · Account deletion" };

export default function AccountDeletion() {
  return <ReadingPage
    german={<>
      <h1>Konto löschen</h1>
      <p>Melde dich bei VideoJob an und bestätige die Löschung mit deinem Passwort. Wenn du eine Firma verwaltest, bearbeitet der Support deinen Antrag.</p>
      <a href="/#delete-account">Zur Kontolöschung</a>
    </>}
    english={<>
      <h1>Delete your account</h1>
      <p lang="en">Sign in to VideoJob and confirm deletion with your password. If you own a company account, support will review your request.</p>
      <a href="/#delete-account">Open account deletion</a>
    </>}
  />;
}
