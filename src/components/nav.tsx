"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";

const LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/members", label: "Members", icon: "members" },
  { href: "/groups", label: "Cell groups", icon: "groups" },
  { href: "/volunteers", label: "Volunteers", icon: "volunteer" },
  { href: "/events", label: "Events", icon: "event" },
  { href: "/messages", label: "Messages", icon: "message" },
  { href: "/payments", label: "Payments", icon: "payments" },
  { href: "/bereavements", label: "Bereavement", icon: "bereavement" },
  { href: "/expenses", label: "Expenses", icon: "expenses" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

/** The dark icon rail on wide screens, or a bar along the bottom on phones (it scrolls sideways). */
export function Nav({ variant }: { variant: "rail" | "bar" }) {
  const path = usePathname();
  return (
    <nav className={variant === "rail" ? "flex flex-col gap-1 px-1.5" : "flex overflow-x-auto [scrollbar-width:none]"}>
      {LINKS.map((l) => {
        const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`flex flex-col items-center gap-1 rounded-md px-1 py-2 text-[11px] font-medium leading-none ${
              variant === "bar" ? "min-w-[4.5rem] flex-1 shrink-0" : ""
            } ${
              active ? "bg-white/15 text-white ring-1 ring-white/70" : "text-indigo-100/80 hover:bg-white/10 hover:text-white"
            }`}
          >
            <Icon name={l.icon} className="h-6 w-6" />
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * A button that opens a small dropdown; it closes on an outside click, Escape, scrolling, or after a
 * choice. The dropdown is placed on the screen itself, so it isn't cut off inside scrolling tables.
 */
export function Menu({
  button,
  label,
  children,
  align = "right",
  className = "flex items-center justify-center rounded-full text-stone-600 hover:text-indigo-700",
}: {
  button: ReactNode;
  label: string;
  children: ReactNode;
  align?: "left" | "right";
  className?: string;
}) {
  const [at, setAt] = useState<{ top: number; x: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!at) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setAt(null);
    };
    const onScroll = () => setAt(null);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [at]);

  function toggle() {
    if (at) return setAt(null);
    const r = trigger.current!.getBoundingClientRect();
    setAt({ top: r.bottom + 6, x: align === "right" ? window.innerWidth - r.right : r.left });
  }

  return (
    <div ref={ref}>
      <button ref={trigger} type="button" aria-label={label} aria-expanded={!!at} onClick={toggle} className={className}>
        {button}
      </button>
      {at && (
        <div
          style={{ top: at.top, [align]: at.x }}
          onClick={(e) => (e.target as HTMLElement).closest("a, button") && setAt(null)}
          className="fixed z-30 w-56 overflow-hidden rounded-md border border-stone-200 bg-white py-1 text-left text-sm font-normal normal-case tracking-normal shadow-lg"
        >
          {children}
        </div>
      )}
    </div>
  );
}
