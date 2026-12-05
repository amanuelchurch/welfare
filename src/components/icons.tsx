import type { SVGProps } from "react";

// Simple 24×24 line icons used across the admin pages.
const PATHS = {
  home: "M3 11.5 12 4l9 7.5M5.5 9.5V20h5v-6h3v6h5V9.5",
  members:
    "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.3c1.8.8 3 2.8 3 5.2",
  member: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c0-3.9 3.1-7 7-7s7 3.1 7 7",
  payments:
    "M3 7.5C3 6.1 4.1 5 5.5 5h13C19.9 5 21 6.1 21 7.5v9c0 1.4-1.1 2.5-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9ZM3 10h18M7 15h4",
  bereavement:
    "M12 20s-7-4.4-8.9-8.6C1.8 8.3 3.6 5 6.8 5c1.9 0 3.4 1 4.3 2.4h1.8C13.8 6 15.3 5 17.2 5c3.2 0 5 3.3 3.7 6.4C19 15.6 12 20 12 20Z",
  expenses: "M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm3 5h6M9 11h6M9 14h4",
  settings:
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2-1.2L14.5 3h-4l-.4 2.6a7.6 7.6 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7.6 7.6 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 5 5",
  plus: "M12 5v14M5 12h14",
  chevron: "m6 9 6 6 6-6",
  pencil: "M4 20h4L19 9l-4-4L4 16v4Zm9-13 4 4",
  qr: "M4 4h6v6H4V4Zm10 0h6v6h-6V4ZM4 14h6v6H4v-6Zm10 0h2v2h-2v-2Zm4 0h2v2h-2v-2Zm-4 4h2v2h-2v-2Zm4 0h2v2h-2v-2Z",
  phone:
    "M5 4h3l2 5-2.5 1.5a11 11 0 0 0 5 5L14 13l5 2v3a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2Z",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-10v6m0-9.5v.5",
  calendar: "M4 6.5C4 5.7 4.7 5 5.5 5h13c.8 0 1.5.7 1.5 1.5v12c0 .8-.7 1.5-1.5 1.5h-13c-.8 0-1.5-.7-1.5-1.5v-12ZM4 10h16M8 3v4M16 3v4",
  logout: "M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10",
  refresh: "M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7",
  filter: "M4 5h16l-6 7.5V19l-4-2v-4.5L4 5Z",
  close: "M6 6l12 12M18 6 6 18",
  print: "M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v7H7v-7Z",
  signup: "M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9c0-3.9 3.1-7 7-7 1.3 0 2.5.3 3.5.9M18 14v6m-3-3h6",
  groups: "M3 11 12 4l9 7M5 9.5V20h14V9.5M12 15.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm-3.5 4c0-1.9 1.6-3.5 3.5-3.5s3.5 1.6 3.5 3.5",
  cake: "M4 20h16v-7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7Zm0-4c2 0 2 1.5 4 1.5s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5M12 11V7m0-4v1",
  check: "m5 12.5 4.5 4.5L19 7",
  volunteer:
    "M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-6V4a1.5 1.5 0 0 1 3 0v7m0-5.5a1.5 1.5 0 0 1 3 0V13c0 4-2.6 7-6.5 7-2.8 0-4.4-1.6-5.4-4l-1.4-3.3a1.4 1.4 0 0 1 2.5-1.3L8 13",
  event: "M4 6.5C4 5.7 4.7 5 5.5 5h13c.8 0 1.5.7 1.5 1.5v12c0 .8-.7 1.5-1.5 1.5h-13c-.8 0-1.5-.7-1.5-1.5v-12ZM4 10h16M8 3v4M16 3v4m-4.5 6.5 1 2 2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2-1.5-1.4 2-.3 1-2Z",
  message: "M4 5.5C4 4.7 4.7 4 5.5 4h13c.8 0 1.5.7 1.5 1.5v9c0 .8-.7 1.5-1.5 1.5H10l-4.5 4v-4A1.5 1.5 0 0 1 4 14.5v-9ZM8 8.5h8M8 11.5h5",
  megaphone: "M3 10v4h3l7 4.5v-13L6 10H3Zm13.5-1.5a4 4 0 0 1 0 7M19 6a7.5 7.5 0 0 1 0 12",
  door: "M6 21V4.5C6 3.7 6.7 3 7.5 3h9c.8 0 1.5.7 1.5 1.5V21M3.5 21h17M14.5 12.5v.5",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v4.5l3 2",
  send: "M4.5 12 20 4.5 14 20l-2.5-6.5L4.5 12Zm7 1.5L20 4.5",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "h-5 w-5", ...props }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
      {...props}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

// Each kind of record has its own colour, like a label on a folder.
const TONES = {
  indigo: "bg-indigo-600",
  emerald: "bg-emerald-600",
  violet: "bg-violet-600",
  amber: "bg-amber-500",
  sky: "bg-sky-600",
  cyan: "bg-cyan-600",
  rose: "bg-rose-500",
  slate: "bg-slate-600",
} as const;

export type Tone = keyof typeof TONES;

/** A coloured square with a white icon, used in page and card headers. */
export function ObjectIcon({ name, tone, size = "md" }: { name: IconName; tone: Tone; size?: "md" | "lg" }) {
  const box = size === "lg" ? "h-10 w-10 rounded-lg" : "h-7 w-7 rounded-md";
  const icon = size === "lg" ? "h-6 w-6" : "h-4 w-4";
  return (
    <span className={`inline-flex shrink-0 items-center justify-center text-white ${box} ${TONES[tone]}`}>
      <Icon name={name} className={icon} />
    </span>
  );
}
