import { getSetting } from "@/lib/settings";
import { LegalDocument } from "@/components/LegalDocument";

export const metadata = { title: "Terms & Conditions" };

export default async function TermsPage() {
  return (
    <LegalDocument
      title="Terms & Conditions"
      description="The rules that apply when you use NEXUS SHOP."
      content={await getSetting("terms_content", "Terms have not been configured yet.")}
    />
  );
}
