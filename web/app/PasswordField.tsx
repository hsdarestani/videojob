import { useId, useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

export function PasswordField({ label, en, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; en: boolean }) {
  const id = useId();
  const [shown, toggle] = useState(false);
  const title = shown ? (en ? "Hide password" : "Passwort ausblenden") : (en ? "Show password" : "Passwort anzeigen");
  return <div className="passwordField">
    <label htmlFor={id}>{label}</label>
    <div>
      <input {...props} id={id} type={shown ? "text" : "password"} />
      <button type="button" title={title} aria-pressed={shown} aria-controls={id} onClick={() => toggle(!shown)}>
        {shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}<span className="sr">{title}</span>
      </button>
    </div>
  </div>;
}
