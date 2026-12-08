"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Pos = { top: number; left: number; below: boolean; arrow: number };
const GAP = 8;
const MARGIN = 8;

/**
 * Info-bulle « i » : au survol, au focus clavier ou au toucher (bascule).
 * La bulle est rendue dans <body> en position fixe : jamais coupée par un tableau
 * à défilement ou une carte, recadrée dans l'écran, et placée dessous s'il manque de place au-dessus.
 */
export function Tip({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<Pos | null>(null);
  const trigger = useRef<HTMLSpanElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);
  const id = useId();

  const show = useCallback((v: boolean) => { setOpen(v); if (!v) setPos(null); }, []);

  const place = useCallback(() => {
    const t = trigger.current?.getBoundingClientRect();
    const b = bubble.current;
    if (!t || !b) return;
    const w = b.offsetWidth, h = b.offsetHeight, vw = window.innerWidth;
    const center = t.left + t.width / 2;
    const left = Math.max(MARGIN, Math.min(center - w / 2, vw - w - MARGIN));
    const below = t.top - h - GAP < MARGIN;
    setPos({ top: below ? t.bottom + GAP : t.top - h - GAP, left, below, arrow: Math.max(10, Math.min(center - left, w - 10)) });
  }, []);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const close = () => { show(false); setPinned(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const onDown = (e: PointerEvent) => { if (!trigger.current?.contains(e.target as Node)) close(); };
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open, place, show]);

  return (
    <span
      ref={trigger}
      tabIndex={0}
      role="button"
      aria-label="Aide"
      aria-describedby={open ? id : undefined}
      aria-expanded={open}
      className="tip-trigger"
      onMouseEnter={() => show(true)}
      onMouseLeave={() => { if (!pinned) show(false); }}
      onFocus={() => show(true)}
      onBlur={() => { show(false); setPinned(false); }}
      onClick={(e) => {
        e.preventDefault(); e.stopPropagation();
        if (pinned) { setPinned(false); show(false); } else { setPinned(true); show(true); }
      }}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(!open); } }}
    >
      <span aria-hidden>i</span>
      {open && typeof document !== "undefined" && createPortal(
        <span
          ref={bubble}
          id={id}
          role="tooltip"
          className="tip-bubble"
          data-below={pos?.below ? "" : undefined}
          style={{
            top: pos?.top ?? 0, left: pos?.left ?? 0,
            visibility: pos ? "visible" : "hidden",
            width: `min(${wide ? 20 : 15}rem, calc(100vw - ${MARGIN * 2}px))`,
            ["--arrow" as string]: `${pos?.arrow ?? 0}px`,
          }}
        >
          {children}
        </span>,
        document.body,
      )}
    </span>
  );
}
