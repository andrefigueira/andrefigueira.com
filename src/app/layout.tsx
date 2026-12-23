import type { Metadata, Viewport } from "next";
import { Archivo_Narrow, Courier_Prime, Reenie_Beanie } from "next/font/google";
import { description, site, title } from "@/office/seo";
import "./globals.css";

const type = Courier_Prime({ variable: "--f-type", subsets: ["latin"], weight: ["400", "700"], display: "swap" });
const pen = Reenie_Beanie({ variable: "--f-pen", subsets: ["latin"], weight: "400", display: "swap", preload: false });
const label = Archivo_Narrow({ variable: "--f-label", subsets: ["latin"], weight: ["400", "700"], display: "swap", preload: false });

const name = "André Figueira";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title,
  description,
  applicationName: name,
  authors: [{ name, url: site }],
  creator: name,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", siteName: name, locale: "en_GB", type: "website", images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "A basement office at night with a corkboard, a green lamp and a flying saucer poster" }] },
  twitter: { card: "summary_large_image", title, description, creator: "@voidmode", images: ["/og.jpg"] },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
};

export const viewport: Viewport = { themeColor: "#0b0c0b", width: "device-width", initialScale: 1, viewportFit: "cover" };

// Decide before first paint which version to show, so nobody sees one flash into the other.
// The office needs real graphics hardware. Drawn in software it runs at about one frame a second,
// so those machines get the plain page unless they ask for the office with ?office.
const choose = `try{var d=document.documentElement,q=location.search,c=navigator.connection,g="DecompressionStream" in window&&document.createElement("canvas").getContext("webgl2");
if(g&&q.indexOf("plain")<0){var x=g.getExtension("WEBGL_debug_renderer_info"),n=String(g.getParameter(x?x.UNMASKED_RENDERER_WEBGL:g.RENDERER)),l=g.getExtension("WEBGL_lose_context");
if(q.indexOf("office")>0||!(c&&c.saveData)&&!/swiftshader|llvmpipe|softpipe|software|basic render/i.test(n))d.classList.add("office");l&&l.loseContext()}}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-GB" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: choose }} /></head>
      <body className={`${type.variable} ${pen.variable} ${label.variable}`}>{children}</body>
    </html>
  );
}
