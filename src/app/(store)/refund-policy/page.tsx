import { getSetting } from "@/lib/settings";
import { LegalDocument } from "@/components/LegalDocument";

export const metadata = { title: "Refund Policy" };

export default function RefundPage() {
  return (
    <LegalDocument
      title="Refund Policy"
      description="How refund requests are handled for digital products."
      content={getSetting("refund_content", "The refund policy has not been configured yet.")}
    />
  );
}
