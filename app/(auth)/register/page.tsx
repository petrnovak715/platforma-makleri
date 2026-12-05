import Link from "next/link";
import { RegisterForm } from "./register-form";

export const metadata = { title: "Registrace" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-xl font-semibold">Vytvořit účet</h1>
      <p className="mt-1 text-sm text-muted">
        Už máte účet? <Link href="/login" className="font-medium text-accent">Přihlaste se</Link>
      </p>
      <RegisterForm />
    </>
  );
}
