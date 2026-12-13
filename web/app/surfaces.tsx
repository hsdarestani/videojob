import { type ReactNode } from "react";
import { type LucideIcon } from "lucide-react";

export function Heading({ icon: Icon, children, action }: {
  icon: LucideIcon;
  children: ReactNode;
  action?: ReactNode;
}) {
  return <div className="sectionTitle">
    <span className="symbol"><Icon size={21} aria-hidden /></span>
    <h1>{children}</h1>
    {action}
  </div>;
}

export function Blank({ icon: Icon, children, hint }: {
  icon: LucideIcon;
  children: ReactNode;
  hint?: string;
}) {
  return <div className="blank" role="status">
    <Icon aria-hidden size={26} />
    <strong>{children}</strong>
    {hint && <p>{hint}</p>}
  </div>;
}

export function Skeleton({ label }: { label: string }) {
  return <div className="skeleton" role="status">
    <span className="sr">{label}</span>
    <i /><i /><i />
  </div>;
}
