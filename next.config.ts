import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import type { NextConfig } from "next";

/** One hash for everything the room is built from, so browsers can keep the files until the room changes. */
function roomVersion() {
  const h = createHash("sha256");
  for (const dir of ["public/room", "public/room/audio"]) {
    for (const f of readdirSync(dir, { withFileTypes: true }).filter((f) => f.isFile()).map((f) => f.name).sort()) h.update(f).update(readFileSync(`${dir}/${f}`));
  }
  return h.digest("hex").slice(0, 10);
}

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true, // files/taken/ becomes files/taken/index.html, which the server already knows how to serve
  env: { NEXT_PUBLIC_ROOM: process.env.NODE_ENV === "production" ? roomVersion() : "" },
  devIndicators: false, // the badge covers the "Sit back" button
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
