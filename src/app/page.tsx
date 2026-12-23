import { Office } from "@/office/ui/Office";
import { structured } from "@/office/seo";
import { Plain } from "@/office/ui/Plain";

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }} />
      <Plain />
      <Office />
    </>
  );
}
