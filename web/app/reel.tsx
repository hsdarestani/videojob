import { ReactNode, useRef, useState } from "react";
import { ArrowUpRight, ArrowLeft } from "lucide-react";
type Props = {
  children: ReactNode;
  en: boolean;
  disabled: boolean;
  details: boolean;
  id: number;
  next: (n: number) => void;
  apply: () => void;
  skip: () => void;
  close: () => void;
};
export function Reel({
  children,
  en,
  disabled,
  details,
  id,
  next,
  apply,
  skip,
  close,
}: Props) {
  const start = useRef<{
    x: number;
    y: number;
    pointer: number;
    job: number;
  } | null>(null);
  const [hint, show] = useState("");
  function clear(node: HTMLElement) {
    node.style.removeProperty("--dx");
    node.style.removeProperty("--dy");
    node.removeAttribute("data-drag");
    show("");
    start.current = null;
  }
  return (
    <article
      className={"reel tone" + (id % 3) + (details ? " expanded" : "")}
      tabIndex={0}
      aria-label={en ? "Job feed" : "Stellenfeed"}
      aria-keyshortcuts="ArrowDown ArrowUp"
      onKeyDown={(e) => {
        if (disabled || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
        if (e.key === "Escape" && details) {
          close();
          return;
        }
        if (details || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
        e.preventDefault();
        e.currentTarget.focus();
        next(e.key === "ArrowDown" ? 1 : -1);
      }}
      onPointerDown={(e) => {
        if (!e.isPrimary) {
          clear(e.currentTarget);
          return;
        }
        if (
          disabled ||
          details ||
          e.button !== 0 ||
          (e.target as HTMLElement).closest("button,a,input,select")
        )
          return;
        start.current = {
          x: e.clientX,
          y: e.clientY,
          pointer: e.pointerId,
          job: id,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const origin = start.current;
        if (!origin || origin.pointer !== e.pointerId) return;
        const x = e.clientX - origin.x,
          y = e.clientY - origin.y,
          node = e.currentTarget;
        node.dataset.drag = "true";
        node.style.setProperty(
          "--dx",
          Math.max(-80, Math.min(80, x * 0.35)) + "px",
        );
        node.style.setProperty(
          "--dy",
          Math.max(-75, Math.min(75, y * 0.28)) + "px",
        );
        show(
          Math.abs(x) > Math.max(45, Math.abs(y) * 1.3)
            ? x > 0
              ? "apply"
              : "skip"
            : "",
        );
      }}
      onPointerCancel={(e) => clear(e.currentTarget)}
      onLostPointerCapture={(e) => clear(e.currentTarget)}
      onPointerUp={(e) => {
        const origin = start.current;
        clear(e.currentTarget);
        if (
          disabled ||
          details ||
          origin?.pointer !== e.pointerId ||
          origin.job !== id
        )
          return;
        const x = e.clientX - origin.x,
          y = e.clientY - origin.y;
        if (
          Math.abs(x) >
          Math.max(65, e.currentTarget.clientWidth * 0.2, Math.abs(y) * 1.3)
        )
          x > 0 ? apply() : skip();
        else if (
          Math.abs(y) >
          Math.max(54, e.currentTarget.clientHeight * 0.09, Math.abs(x) * 1.2)
        )
          next(y < 0 ? 1 : -1);
      }}
    >
      {hint && (
        <span className={"gesture " + hint} aria-hidden>
          {hint === "apply" ? (
            <>
              <ArrowUpRight />
              {en ? "Apply" : "Bewerben"}
            </>
          ) : (
            <>
              <ArrowLeft />
              {en ? "Skip" : "Überspringen"}
            </>
          )}
        </span>
      )}
      {children}
    </article>
  );
}
