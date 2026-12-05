"use client";

import type { ReactNode } from "react";

/**
 * A submit button that asks for confirmation before the form's action runs; `formAction` runs a
 * different action instead, e.g. a delete button inside an edit form.
 */
export function ConfirmButton({
  message,
  children,
  className = "text-xs font-medium text-rose-600 hover:text-rose-800",
  formAction,
}: {
  message: string;
  children: ReactNode;
  className?: string;
  formAction?: (form: FormData) => void | Promise<void>;
}) {
  return (
    <button
      type="submit"
      className={className}
      formAction={formAction}
      onClick={(e) => {
        if (!confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
