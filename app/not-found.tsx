import { ButtonLink } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <p className="text-sm font-medium text-accent">404</p>
      <h1 className="mt-2 text-2xl font-semibold">Stránka nebyla nalezena</h1>
      <p className="mt-2 text-sm text-muted">Možná byla smazána, nebo k ní nemáte přístup.</p>
      <ButtonLink href="/dashboard" className="mt-6">Zpět na přehled</ButtonLink>
    </div>
  );
}
