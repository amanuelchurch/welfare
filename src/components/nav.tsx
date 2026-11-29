"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";

const LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/members", label: "Members", icon: "members" },
  { href: "/payments", label: "Payments", icon: "payments" },
  { href: "/bereavements", label: "Bereavement", icon: "bereavement" },
  { href: "/expenses", label: "Expenses", icon: "expenses" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

/** The dark icon rail on wide screens, or a bar along the bottom on phones. */
export function Nav({ variant }: { variant: "rail" | "bar" }) {
  const path = usePathname();
  return (
    <nav className={variant === "rail" ? "flex flex-col gap-1 px-1.5" : "grid grid-cols-6"}>
      {LINKS.map((l) => {
        const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`flex flex-col items-center gap-1 rounded-md px-1 py-2 text-[11px] font-medium leading-none ${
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

/** A button that opens a small dropdown; it closes on an outside click, Escape, or after a choice. */
export function Menu({ button, label, children }: { button: ReactNode; label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center justify-center rounded-full text-stone-600 hover:text-indigo-700"
      >
        {button}
      </button>
      {open && (
        <div
          onClick={(e) => (e.target as HTMLElement).closest("a, button") && setOpen(false)}
          className="absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-md border border-stone-200 bg-white py-1 text-sm shadow-lg"
        >
          {children}
        </div>
      )}
    </div>
  );
}
