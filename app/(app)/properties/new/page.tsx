import { PageHeader } from "@/components/ui";
import { PropertyForm } from "@/components/property-form";
import { createProperty } from "../actions";

export const metadata = { title: "Nová nemovitost" };

export default function NewPropertyPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Nová nemovitost" description="Fotky a videa nahrajete v dalším kroku." />
      <PropertyForm action={createProperty} submitLabel="Založit nemovitost" />
    </div>
  );
}
