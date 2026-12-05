# Platforma pro makléře – Etapa 1

Základ SaaS platformy: registrace a přihlášení, samostatný makléř i realitní kancelář, dashboard, správa nemovitostí a nahrávání fotek a videí do soukromého úložiště. Moduly dalších etap (půdorysy, AI fotky, videa, marketplace) jsou v aplikaci viditelně označené „Připravujeme“.

**Technologie:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Supabase (PostgreSQL, Auth, Storage) · Zod

---

## Spuštění krok za krokem (Mac)

### 1. Nainstaluj Node.js
Stáhni verzi **LTS** z [nodejs.org](https://nodejs.org) a nainstaluj. Ověř v Terminálu:
```bash
node -v   # mělo by ukázat v20 nebo novější
```

### 2. Založ projekt v Supabase
1. Zaregistruj se na [supabase.com](https://supabase.com) → **New project**.
2. Region zvol **Central EU (Frankfurt)** – data zůstanou v EU.
3. Zapamatuj si heslo k databázi.

### 3. Vytvoř databázi
1. V Supabase otevři **SQL Editor** → **New query**.
2. Vlož celý obsah souboru `supabase/migrations/0001_zaklad.sql` a klikni **Run**.
3. Mělo by skončit „Success“. Vznikly tabulky, zabezpečení (RLS) i úložiště `media`.

### 4. Nastav přihlašování
V Supabase → **Authentication → URL Configuration**:
- **Site URL:** `http://localhost:3000`
- **Redirect URLs:** přidej `http://localhost:3000/auth/callback`

Pro rychlé testování můžeš v **Authentication → Providers → Email** vypnout „Confirm email“ (pak se po registraci přihlásíš hned). Před spuštěním pro veřejnost ho zase zapni.

### 5. Propoj aplikaci se Supabase
```bash
cd platforma
cp .env.example .env.local
```
Otevři `.env.local` a doplň hodnoty ze Supabase → **Project Settings → API**:
- `NEXT_PUBLIC_SUPABASE_URL` = Project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` = anon public key

### 6. Spusť
```bash
npm install
npm run dev
```
Otevři [http://localhost:3000](http://localhost:3000), zaregistruj se, založ nemovitost a nahraj fotky.

---

## Co je hotové

| Stránka | Adresa | Stav |
| --- | --- | --- |
| Veřejná úvodní stránka | `/` | hotovo |
| Registrace (makléř / kancelář) | `/register` | hotovo |
| Přihlášení, zapomenuté heslo | `/login`, `/forgot-password` | hotovo |
| Dashboard s přehledem | `/dashboard` | hotovo |
| Moje nemovitosti (filtr, hledání) | `/properties` | hotovo |
| Nová / úprava nemovitosti | `/properties/new`, `/properties/[id]/edit` | hotovo |
| Detail nemovitosti, nahrávání a galerie | `/properties/[id]` | hotovo |
| Nastavení (profil, kancelář, heslo) | `/settings` | hotovo |
| Sdílení s klientem, pozvánky do týmu, logo, export dat | – | připravujeme (zbytek Etapy 1) |

## Zabezpečení
- Každý záznam patří organizaci; **RLS v databázi** zajistí, že cizí kancelář data nevidí, ani kdyby se ve frontendu objevila chyba.
- Makléř v kanceláři vidí své nemovitosti, vlastník a vedoucí týmu vidí všechny.
- Soubory leží v soukromém úložišti pod cestou `{organizace}/{nemovitost}/…` a zobrazují se jen přes dočasné podepsané odkazy (1 hodina).
- Uživatel si nemůže sám přidělit administrátora.

Tato pravidla jsem otestoval na lokální PostgreSQL se dvěma účty (cizí nemovitosti, soubory i zápis do cizí organizace jsou zablokované).

## Struktura
```
app/
  page.tsx                 veřejná stránka
  (auth)/                  registrace, přihlášení, server actions
  (app)/                   přihlášená část: dashboard, properties, settings
  auth/callback/           návrat z e-mailových odkazů
components/                UI komponenty (design systém v ui.tsx)
lib/                       Supabase klienti, session, formátování
middleware.ts              obnova přihlášení, ochrana stránek
supabase/migrations/       databáze a RLS
```

## Další kroky
1. Dokončit Etapu 1: sdílení s klientem, pozvánky do týmu, logo kanceláře, export a smazání dat, základ administrace.
2. Nasadit na Vercel (propojit GitHub repozitář, doplnit stejné proměnné prostředí, v Supabase přidat produkční URL).
3. Etapa 2: skenovací iOS aplikace (RoomPlan) a editor půdorysů.

Pro pokračování doporučuji **Claude Code** na Macu – vidí celý projekt, umí ho spustit a opravit chyby přímo.
