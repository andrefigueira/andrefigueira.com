/* eslint-disable @next/next/no-html-link-for-pages -- static export, and the office needs a fresh page load */
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Wrong door | André Figueira", description: "There's no room at this address.", robots: { index: false, follow: true } };

// The picture of the door is in globals.css. As an <img> it would be fetched on every page, because
// Next sends this component along with all of them.
export default function NotFound() {
  return (
    <main className="lost">
      <div>
        <h1>Wrong door</h1>
        <p>This one&apos;s been locked for as long as anybody can remember. The office is further along, second door, the one with the light off.</p>
        <a href="/">Go to the office</a>
        <p className="lost-alt">Or read the <a href="/?plain">plain version</a>.</p>
      </div>
    </main>
  );
}
