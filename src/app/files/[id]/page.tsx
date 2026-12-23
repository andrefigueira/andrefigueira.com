import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { caseById, cases, filePath, intro } from "@/office/content";
import { fileDescription, fileStructured, fileTitle } from "@/office/seo";
import { Office } from "@/office/ui/Office";
import { PlainFile } from "@/office/ui/Plain";

type Props = { params: Promise<{ id: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => cases.map((c) => ({ id: c.id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = caseById((await params).id);
  if (!c) return {};
  const title = fileTitle(c), description = fileDescription(c), image = { url: `/og/${c.id}.jpg`, width: 1200, height: 630, alt: `The ${c.title} case file` };
  return {
    title, description, alternates: { canonical: filePath(c.id) },
    openGraph: { title, description, url: filePath(c.id), siteName: intro.name, locale: "en_GB", type: "article", images: [image] },
    twitter: { card: "summary_large_image", title, description, creator: "@voidmode", images: [image] },
  };
}

export default async function File({ params }: Props) {
  const c = caseById((await params).id);
  if (!c) notFound();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(fileStructured(c)).replace(/</g, "\\u003c") }} />
      <PlainFile c={c} />
      <Office file={c.id} />
    </>
  );
}
