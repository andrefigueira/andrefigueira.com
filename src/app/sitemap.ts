import type { MetadataRoute } from "next";
import { cases, filePath } from "@/office/content";
import { site } from "@/office/seo";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const images = ["/og.jpg", "/profile.jpg", "/room/still.webp", ...cases.flatMap((c) => c.photos.map((p) => p.src))];
  const lastModified = new Date();
  return [
    { url: `${site}/`, lastModified, images: images.map((i) => site + i) },
    ...cases.map((c) => ({ url: site + filePath(c.id), lastModified, images: [`/og/${c.id}.jpg`, ...c.photos.map((p) => p.src)].map((i) => site + i) })),
  ];
}
