import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

/* ---------- Tlačítka ---------- */
type Variant = "primary" | "secondary" | "ghost" | "danger";

const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] px-4 h-10 text-sm font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-white hover:bg-accent-hover dark:text-stone-950",
  secondary: "bg-surface border border-line text-ink hover:bg-canvas",
  ghost: "text-ink hover:bg-line/60",
  danger: "bg-surface border border-line text-danger hover:bg-red-50 dark:hover:bg-red-950",
};

export function Button({
  variant = "primary",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={clsx(buttonBase, variants[variant], className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={clsx(buttonBase, variants[variant], className)} {...props} />;
}

/* ---------- Formuláře ---------- */
const fieldBase =
  "w-full rounded-[var(--radius-control)] border border-line bg-surface px-3 h-10 text-sm text-ink placeholder:text-muted focus:outline-2 focus:outline-accent focus:border-transparent";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={clsx(fieldBase, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={clsx(fieldBase, "pr-8", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={clsx(fieldBase, "h-auto min-h-28 py-2", className)} {...props} />;
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-[var(--radius-control)] bg-red-50 px-3 py-2 text-sm text-danger dark:bg-red-950">
      {message}
    </p>
  );
}

/* ---------- Karty a odznaky ---------- */
export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={clsx("rounded-[var(--radius-card)] border border-line bg-surface p-6", className)}
      {...props}
    />
  );
}

type Tone = "neutral" | "accent" | "ok" | "warn" | "danger" | "visual";
const tones: Record<Tone, string> = {
  neutral: "bg-line/70 text-ink",
  accent: "bg-accent-soft text-accent",
  ok: "bg-green-100 text-ok dark:bg-green-950",
  warn: "bg-amber-100 text-warn dark:bg-amber-950",
  danger: "bg-red-100 text-danger dark:bg-red-950",
  visual: "bg-violet-100 text-visual dark:bg-violet-950",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={clsx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", tones[tone])}>
      {children}
    </span>
  );
}

/** Funkce, která ještě není hotová – viditelně označená, nikdy falešné tlačítko. */
export function ComingSoon({ title, stage, description }: { title: string; stage: number; description: string }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-dashed border-line bg-surface/60 p-5">
      <div className="mb-1 flex items-center gap-2">
        <h3 className="font-medium">{title}</h3>
        <Badge tone="warn">Připravujeme · etapa {stage}</Badge>
      </div>
      <p className="text-sm text-muted">{description}</p>
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-line bg-surface px-6 py-16 text-center">
      <div className="mb-4 rounded-full bg-accent-soft p-3 text-accent">{icon}</div>
      <h3 className="font-medium">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
