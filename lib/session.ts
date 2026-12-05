import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type Role = "owner" | "team_lead" | "agent";

export interface Session {
  userId: string;
  email: string;
  fullName: string | null;
  orgId: string;
  orgName: string;
  orgType: "solo" | "agency" | "provider";
  role: Role;
}

/** Přihlášený uživatel + jeho aktivní organizace. Bez přihlášení přesměruje na /login. */
export const requireSession = cache(async (): Promise<Session> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: membership }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).single(),
    supabase
      .from("memberships")
      .select("role, org_id, organizations(name, type)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .single(),
  ]);

  if (!membership) {
    throw new Error("Účet nemá přiřazenou organizaci. Kontaktujte podporu.");
  }

  const org = membership.organizations as unknown as { name: string; type: Session["orgType"] };

  return {
    userId: user.id,
    email: user.email ?? "",
    fullName: profile?.full_name ?? null,
    orgId: membership.org_id,
    orgName: org.name,
    orgType: org.type,
    role: membership.role as Role,
  };
});
