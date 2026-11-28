"use client";

import type { ReactNode } from "react";

/** A submit button that asks for confirmation before the form's action runs. */
export function ConfirmButton({
  message,
  children,
  className = "text-xs font-medium text-rose-600 hover:text-rose-800",
}: {
  message: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        if (!confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
