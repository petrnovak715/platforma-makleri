"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Check, Copy, ExternalLink, Link2, Plus, Trash2, X } from "lucide-react";
import { Badge, Button, FormError, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { createShare, deleteShare, revokeShare, type ShareState } from "@/app/(app)/properties/share-actions";

export interface ShareItem {
  id: string;
  kind: "media" | "output";
  url: string | null;
  label: string;
  isVideo: boolean;
  enhanced: boolean;
}

export interface ShareRow {
  id: string;
  token: string;
  expiresAt: string;
  revoked: boolean;
  views: number;
  count: number;
  createdAt: string;
}

function shareUrl(token: string) {
  return `${window.location.origin}/s/${token}`;
}

function CopyButton({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(shareUrl(token));
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className="rounded-md p-1.5 text-muted hover:bg-line/60 hover:text-ink"
      title="Zkopírovat odkaz"
    >
      {copied ? <Check className="size-4 text-ok" /> : <Copy className="size-4" />}
    </button>
  );
}

export function ShareManager({ propertyId, items, shares }: { propertyId: string; items: ShareItem[]; shares: ShareRow[] }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<ShareState, FormData>(createShare.bind(null, propertyId), undefined);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (state?.token) setOpen(false);
  }, [state]);

  // Výchozí výběr: upravené verze, a u fotek bez úpravy originál
  const enhancedCount = items.filter((i) => i.enhanced).length;
  const defaultChecked = (i: ShareItem) => i.enhanced || i.kind === "media";

  const now = Date.now();

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-medium"><Link2 className="size-4 text-accent" /> Sdílení s klientem</h2>
        {!open && items.length > 0 && (
          <Button variant="secondary" className="h-8 px-3" onClick={() => setOpen(true)}><Plus className="size-4" /> Nový odkaz</Button>
        )}
      </div>
      <p className="mb-4 text-sm text-muted">Klient otevře odkaz bez registrace. Platnost si určíte, odkaz můžete kdykoli zrušit.</p>

      {items.length === 0 && <p className="text-sm text-muted">Nejdřív nahrajte fotky nebo videa.</p>}

      {state?.token && (
        <div className="mb-4 rounded-[var(--radius-control)] border border-accent/40 bg-accent-soft p-3 text-sm">
          <div className="mb-1 font-medium text-accent">Odkaz je připravený</div>
          <div className="flex items-center gap-1">
            <code className="min-w-0 flex-1 truncate">/s/{state.token}</code>
            <CopyButton token={state.token} />
            <a href={`/s/${state.token}`} target="_blank" rel="noreferrer" className="rounded-md p-1.5 text-muted hover:bg-line/60 hover:text-ink" title="Otevřít">
              <ExternalLink className="size-4" />
            </a>
          </div>
        </div>
      )}

      {open && (
        <form
          action={action}
          className="mb-5 space-y-4 rounded-[var(--radius-control)] border border-line p-3"
        >
          <div>
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-medium">Co klient uvidí</span>
              <button type="button" onClick={() => setOpen(false)} className="text-muted hover:text-ink" title="Zavřít"><X className="size-4" /></button>
            </div>
            {enhancedCount > 0 && <p className="mb-2 text-xs text-muted">Předvybrané jsou originály i upravené verze – odškrtněte, co nechcete.</p>}
            <div className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto">
              {items.map((i) => (
                <label key={`${i.kind}-${i.id}`} className="relative block cursor-pointer overflow-hidden rounded-md bg-line/50">
                  <input
                    type="checkbox"
                    name={i.kind === "media" ? "media" : "outputs"}
                    value={i.id}
                    defaultChecked={defaultChecked(i)}
                    className="peer absolute left-1.5 top-1.5 z-10 size-4 accent-[var(--color-accent)]"
                  />
                  {i.isVideo || !i.url ? (
                    <div className="flex aspect-[4/3] items-center justify-center bg-ink/90 p-1 text-center text-[10px] text-canvas">{i.label}</div>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={i.url} alt={i.label} loading="lazy" className="aspect-[4/3] w-full object-cover opacity-40 peer-checked:opacity-100" />
                  )}
                  {i.enhanced && <span className="absolute bottom-1 right-1 rounded bg-accent px-1 text-[10px] text-white">upraveno</span>}
                </label>
              ))}
            </div>
          </div>

          <label className="block text-sm">
            <span className="mb-1 block font-medium">Platnost odkazu</span>
            <Select name="days" defaultValue="30">
              <option value="7">7 dní</option>
              <option value="30">30 dní</option>
              <option value="90">90 dní</option>
            </Select>
          </label>

          <label className="block text-sm">
            <span className="mb-1 block font-medium">Zpráva pro klienta <span className="font-normal text-muted">· nepovinné</span></span>
            <Textarea name="message" rows={2} maxLength={2000} placeholder="Dobrý den, posílám fotky z dnešního focení…" />
          </label>

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="show_price" defaultChecked className="size-4 accent-[var(--color-accent)]" />
            Zobrazit cenu
          </label>

          <FormError message={state?.error} />
          <SubmitButton>Vytvořit odkaz</SubmitButton>
        </form>
      )}

      {shares.length > 0 && (
        <ul className="divide-y divide-line text-sm">
          {shares.map((s) => {
            const expired = new Date(s.expiresAt).getTime() < now;
            const active = !s.revoked && !expired;
            return (
              <li key={s.id} className="flex items-center gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {active ? <Badge tone="ok">Aktivní</Badge> : <Badge>{s.revoked ? "Zrušený" : "Vypršel"}</Badge>}
                    <span className="text-muted">{s.count} souborů · {s.views}× otevřeno</span>
                  </div>
                  <div className="mt-0.5 text-xs text-muted">
                    {active ? `Platí do ${new Date(s.expiresAt).toLocaleDateString("cs-CZ")}` : `Vytvořeno ${new Date(s.createdAt).toLocaleDateString("cs-CZ")}`}
                  </div>
                </div>
                {active && <CopyButton token={s.token} />}
                {active && (
                  <a href={`/s/${s.token}`} target="_blank" rel="noreferrer" className="rounded-md p-1.5 text-muted hover:bg-line/60 hover:text-ink" title="Otevřít">
                    <ExternalLink className="size-4" />
                  </a>
                )}
                {active ? (
                  <button
                    disabled={pending}
                    onClick={() => confirm("Zrušit odkaz? Klient ho už neotevře.") && startTransition(() => revokeShare(s.id, propertyId))}
                    className="rounded-md p-1.5 text-danger hover:bg-line/60"
                    title="Zrušit odkaz"
                  >
                    <X className="size-4" />
                  </button>
                ) : (
                  <button
                    disabled={pending}
                    onClick={() => startTransition(() => deleteShare(s.id, propertyId))}
                    className="rounded-md p-1.5 text-muted hover:bg-line/60"
                    title="Odstranit ze seznamu"
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
