"use client";

import { Button } from "@/components/ui";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="py-20 text-center">
      <h1 className="text-xl font-semibold">Něco se pokazilo</h1>
      <p className="mt-2 text-sm text-muted">Zkuste akci zopakovat. Pokud chyba přetrvá, kontaktujte podporu.</p>
      <Button onClick={reset} className="mt-6">Zkusit znovu</Button>
    </div>
  );
}
