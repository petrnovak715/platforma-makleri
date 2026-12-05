import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { PropertyForm } from "@/components/property-form";
import { updateProperty } from "../../actions";

export const metadata = { title: "Upravit nemovitost" };

export default async function EditPropertyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: property } = await supabase
    .from("properties")
    .select("title, street, city, postal_code, type, disposition, area_m2, price, status, description")
    .eq("id", id)
    .maybeSingle();

  if (!property) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Upravit nemovitost" description={property.title} />
      <PropertyForm action={updateProperty.bind(null, id)} initial={property} submitLabel="Uložit změny" />
    </div>
  );
}
