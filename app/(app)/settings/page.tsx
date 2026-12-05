import { requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { ComingSoon, PageHeader } from "@/components/ui";
import { SettingsForm } from "./settings-form";
import { changePassword, updateOrganization, updateProfile } from "./actions";

export const metadata = { title: "Nastavení" };

const roleLabel = { owner: "Vlastník účtu", team_lead: "Vedoucí týmu", agent: "Člen týmu" } as const;

export default async function SettingsPage() {
  const session = await requireSession();
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("full_name, phone").eq("id", session.userId).single();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Nastavení" description={`${session.email} · ${roleLabel[session.role]}`} />

      <div className="space-y-6">
        <SettingsForm
          title="Profil"
          description="Jméno a telefon se později zobrazí v prezentacích a videích."
          action={updateProfile}
          submitLabel="Uložit profil"
          fields={[
            { name: "full_name", label: "Jméno a příjmení", defaultValue: profile?.full_name ?? "", autoComplete: "name", required: true },
            { name: "phone", label: "Telefon", defaultValue: profile?.phone ?? "", autoComplete: "tel", type: "tel" },
          ]}
        />

        <SettingsForm
          title={session.orgType === "agency" ? "Firma nebo kancelář" : "Název účtu"}
          description={session.role === "owner" ? undefined : "Měnit může jen vlastník účtu."}
          action={updateOrganization}
          submitLabel="Uložit"
          disabled={session.role !== "owner"}
          fields={[{ name: "name", label: "Název", defaultValue: session.orgName, required: true }]}
        />

        <SettingsForm
          title="Heslo"
          action={changePassword}
          submitLabel="Změnit heslo"
          resetOnSuccess
          fields={[
            { name: "password", label: "Nové heslo", type: "password", autoComplete: "new-password", required: true },
            { name: "confirm", label: "Nové heslo znovu", type: "password", autoComplete: "new-password", required: true },
          ]}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <ComingSoon title="Tým a pozvánky" stage={1} description="Pozvěte kolegy do kanceláře a nastavte jim role." />
          <ComingSoon title="Logo a barvy kanceláře" stage={1} description="Použijí se v exportech, půdorysech a videích." />
          <ComingSoon title="Předplatné a kredity" stage={3} description="Tarify, nákup kreditů a faktury." />
          <ComingSoon title="Export a smazání dat" stage={1} description="Stažení všech dat a zrušení účtu podle GDPR. Do té doby napište na podporu." />
        </div>
      </div>
    </div>
  );
}
