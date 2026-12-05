import Link from "next/link";
import { Building2, Camera, Clapperboard, LayoutGrid, Sofa, Users } from "lucide-react";
import { Badge, ButtonLink } from "@/components/ui";

const modules = [
  { icon: Building2, title: "Správa nemovitostí", text: "Každá nemovitost má vlastní pracovní prostor s fotkami, videi a výstupy.", ready: true },
  { icon: LayoutGrid, title: "Půdorysy z mobilu", text: "2D a 3D půdorys ze skenu LiDAR nebo z běžného videa, s editorem.", ready: false },
  { icon: Camera, title: "AI úprava fotografií", text: "Světlo, barvy a perspektiva připravené pro inzerci – bez klamání.", ready: false },
  { icon: Sofa, title: "Virtual staging", text: "Vybavení prázdných místností, vždy označené jako vizualizace.", ready: false },
  { icon: Clapperboard, title: "Videa a 3D průlety", text: "Reklamní video z fotek s logem a kontakty, průlety 3D modelem.", ready: false },
  { icon: Users, title: "Fotografové a kameramani", text: "Objednání profesionála s termínem, platbou a předáním přímo do nemovitosti.", ready: false },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Link href="/" className="font-semibold tracking-tight">
          Platforma<span className="text-accent">.</span>
        </Link>
        <nav className="flex items-center gap-2">
          <ButtonLink href="/login" variant="ghost">Přihlásit</ButtonLink>
          <ButtonLink href="/register">Začít zdarma</ButtonLink>
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 pb-20 pt-16 sm:px-6 sm:pt-24">
          <Badge tone="accent">Pro makléře, kanceláře i majitele nemovitostí</Badge>
          <h1 className="mt-5 max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">
            Celá prezentace nemovitosti z jednoho telefonu.
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-muted">
            Nafoťte a natočte nemovitost, platforma z toho připraví půdorys, upravené fotografie a video
            pro inzerci. Vše na jednom místě, sdílené s týmem i klientem.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/register" className="h-12 px-6 text-base">Vytvořit účet zdarma</ButtonLink>
            <ButtonLink href="/login" variant="secondary" className="h-12 px-6 text-base">Mám účet</ButtonLink>
          </div>
        </section>

        <section className="border-t border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <h2 className="text-2xl font-semibold tracking-tight">Co platforma umí</h2>
            <p className="mt-2 text-muted">Moduly přibývají postupně. U každého vidíte, zda je už dostupný.</p>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {modules.map(({ icon: Icon, title, text, ready }) => (
                <div key={title} className="rounded-[var(--radius-card)] border border-line bg-canvas p-6">
                  <div className="flex items-center justify-between">
                    <Icon className="size-6 text-accent" aria-hidden />
                    {ready ? <Badge tone="ok">Dostupné</Badge> : <Badge tone="warn">Připravujeme</Badge>}
                  </div>
                  <h3 className="mt-4 font-medium">{title}</h3>
                  <p className="mt-1 text-sm text-muted">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight">Poctivé výstupy</h2>
          <div className="mt-8 grid gap-8 sm:grid-cols-3">
            <p className="text-sm text-muted"><strong className="block text-ink">Odhad je označen jako odhad.</strong> Rozměry, které systém nezměřil, vždy vidíte a můžete opravit.</p>
            <p className="text-sm text-muted"><strong className="block text-ink">Vizualizace není realita.</strong> Virtuálně vybavené fotky a generovaná videa nesou viditelný štítek.</p>
            <p className="text-sm text-muted"><strong className="block text-ink">Data v EU.</strong> Fotky a videa jsou uložené soukromě a vidí je jen váš tým.</p>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto max-w-6xl px-4 py-8 text-sm text-muted sm:px-6">© {new Date().getFullYear()} Platforma pro nemovitosti</div>
      </footer>
    </div>
  );
}
