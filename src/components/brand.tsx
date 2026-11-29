/** Two hands holding a heart, on an indigo disc. */
export function Badge({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 96" className={className} aria-hidden>
      <circle cx="48" cy="48" r="46" className="fill-indigo-700" />
      <circle cx="48" cy="48" r="40" className="fill-none stroke-indigo-400" strokeWidth="1.5" />
      <path
        d="M48 58s-11-6.8-14.1-13.6C32 40 34.6 35 39.6 35c3 0 5.3 1.6 6.7 3.8h3.4c1.4-2.2 3.7-3.8 6.7-3.8 5 0 7.6 5 5.7 9.4C59 51.2 48 58 48 58z"
        className="fill-white"
      />
      <path
        d="M22 56c6 0 10 2 14 6l6 5c2 1.6 4 2.4 6 2.4M74 56c-6 0-10 2-14 6l-6 5c-2 1.6-4 2.4-6 2.4"
        className="fill-none stroke-sky-200"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}
