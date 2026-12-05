"use client";

import type { ReactNode } from "react";

/** Formulář, který se odešle až po potvrzení (mazání apod.). */
export function ConfirmForm({ action, message, children }: { action: () => Promise<void>; message: string; children: ReactNode }) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </form>
  );
}
