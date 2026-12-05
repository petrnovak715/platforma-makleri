import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <Link href="/" className="mb-8 text-lg font-semibold tracking-tight">
        Platforma<span className="text-accent">.</span>
      </Link>
      <div className="w-full max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-6 sm:p-8">{children}</div>
    </div>
  );
}
