import type { MetadataRoute } from "next";
import { cases } from "@/office/content";
import { site } from "@/office/seo";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const images = ["/og.jpg", "/profile.jpg", "/room/still.webp", ...cases.flatMap((c) => c.photos.map((p) => p.src))];
  return [{ url: `${site}/`, lastModified: new Date(), images: images.map((i) => site + i) }];
}
