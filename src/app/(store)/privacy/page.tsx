import { getSetting } from "@/lib/settings";
import { LegalDocument } from "@/components/LegalDocument";

export const metadata = { title: "Privacy Policy" };

export default async function PrivacyPage() {
  return (
    <LegalDocument
      title="Privacy Policy"
      description="What we collect, why we collect it, and the choices you have."
      content={await getSetting("privacy_content", "The privacy policy has not been configured yet.")}
    />
  );
}
