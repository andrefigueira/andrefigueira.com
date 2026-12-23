import type { Metadata, Viewport } from "next";
import { Archivo_Narrow, Courier_Prime, Reenie_Beanie } from "next/font/google";
import "./globals.css";

const type = Courier_Prime({ variable: "--f-type", subsets: ["latin"], weight: ["400", "700"], display: "swap" });
const pen = Reenie_Beanie({ variable: "--f-pen", subsets: ["latin"], weight: "400", display: "swap" });
const label = Archivo_Narrow({ variable: "--f-label", subsets: ["latin"], weight: ["400", "700"], display: "swap" });

const title = "André Figueira";
const description = "Head of Engineering by day. Games, tools and unexplained things by night. Come down to the basement and look around.";

export const metadata: Metadata = {
  metadataBase: new URL("https://andrefigueira.com"),
  title,
  description,
  authors: [{ name: "André Figueira" }],
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", siteName: title, locale: "en_GB", type: "website", images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "A basement office at night with a corkboard, a green lamp and a flying saucer poster" }] },
  twitter: { card: "summary_large_image", title, description, creator: "@voidmode", images: ["/og.jpg"] },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { themeColor: "#0b0c0b", width: "device-width", initialScale: 1, viewportFit: "cover" };

// Decide before first paint which version to show, so nobody sees one flash into the other.
const choose = `try{var d=document.documentElement,q=location.search,c=navigator.connection;if(q.indexOf("plain")<0&&!(c&&c.saveData)&&"DecompressionStream" in window&&document.createElement("canvas").getContext("webgl2"))d.classList.add("office")}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-GB" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: choose }} /></head>
      <body className={`${type.variable} ${pen.variable} ${label.variable}`}>{children}</body>
    </html>
  );
}
