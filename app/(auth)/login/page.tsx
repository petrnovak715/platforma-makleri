import Link from "next/link";
import { LoginForm } from "./login-form";

export const metadata = { title: "Přihlášení" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <>
      <h1 className="text-xl font-semibold">Přihlášení</h1>
      <p className="mt-1 text-sm text-muted">
        Nemáte účet? <Link href="/register" className="font-medium text-accent">Zaregistrujte se</Link>
      </p>
      <LoginForm next={next} initialError={error ? "Odkaz je neplatný nebo vypršel." : undefined} />
    </>
  );
}
