"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import clsx from "clsx";
import {
  Building2, Camera, Clapperboard, LayoutDashboard, LayoutGrid, LogOut, Menu, Settings, Sofa, Users, X,
} from "lucide-react";
import { logout } from "@/app/(auth)/actions";

const main = [
  { href: "/dashboard", label: "Přehled", icon: LayoutDashboard },
  { href: "/properties", label: "Moje nemovitosti", icon: Building2 },
];

// Moduly dalších etap – v menu viditelné, ale jasně označené a neklikací.
const upcoming = [
  { label: "Půdorysy", icon: LayoutGrid, stage: 2 },
  { label: "AI fotografie", icon: Camera, stage: 3 },
  { label: "Virtual staging", icon: Sofa, stage: 3 },
  { label: "Videa", icon: Clapperboard, stage: 4 },
  { label: "Fotografové", icon: Users, stage: 5 },
];

export function Sidebar({ user, orgName }: { user: { name: string; email: string }; orgName: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const nav = (
    <nav className="flex h-full flex-col gap-6 p-4">
      <Link href="/dashboard" className="px-2 text-lg font-semibold tracking-tight">
        Platforma<span className="text-accent">.</span>
      </Link>

      <div className="space-y-1">
        {main.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              className={clsx(
                "flex items-center gap-3 rounded-[var(--radius-control)] px-2 py-2 text-sm transition-colors",
                active ? "bg-accent-soft font-medium text-accent" : "text-ink hover:bg-line/60",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </Link>
          );
        })}
      </div>

      <div>
        <p className="px-2 pb-1 text-xs font-medium uppercase tracking-wide text-muted">Připravujeme</p>
        <ul className="space-y-1">
          {upcoming.map(({ label, icon: Icon, stage }) => (
            <li
              key={label}
              className="flex items-center gap-3 px-2 py-2 text-sm text-muted"
              title={`Dostupné v etapě ${stage}`}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-auto space-y-1 border-t border-line pt-4">
        <Link
          href="/settings"
          onClick={() => setOpen(false)}
          className={clsx(
            "flex items-center gap-3 rounded-[var(--radius-control)] px-2 py-2 text-sm",
            pathname.startsWith("/settings") ? "bg-accent-soft font-medium text-accent" : "hover:bg-line/60",
          )}
        >
          <Settings className="size-4" aria-hidden /> Nastavení
        </Link>
        <div className="px-2 py-2">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="truncate text-xs text-muted">{orgName}</p>
        </div>
        <form action={logout}>
          <button className="flex w-full items-center gap-3 rounded-[var(--radius-control)] px-2 py-2 text-sm text-muted hover:bg-line/60 hover:text-ink">
            <LogOut className="size-4" aria-hidden /> Odhlásit
          </button>
        </form>
      </div>
    </nav>
  );

  return (
    <>
      {/* Mobil: horní lišta + vysouvací menu */}
      <div className="flex items-center justify-between border-b border-line bg-surface px-4 py-3 md:hidden">
        <Link href="/dashboard" className="font-semibold">Platforma<span className="text-accent">.</span></Link>
        <button onClick={() => setOpen(true)} aria-label="Otevřít menu" className="p-1">
          <Menu className="size-5" />
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/30" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-surface shadow-xl">
            <button onClick={() => setOpen(false)} aria-label="Zavřít menu" className="absolute right-3 top-4 p-1">
              <X className="size-5" />
            </button>
            {nav}
          </aside>
        </div>
      )}

      {/* Desktop */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 border-r border-line bg-surface md:block">{nav}</aside>
    </>
  );
}
