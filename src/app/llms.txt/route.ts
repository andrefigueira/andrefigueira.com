import { boxes, cases, contact, drawers, filePath, intro } from "@/office/content";
import { site } from "@/office/seo";

export const dynamic = "force-static";

/** The site as plain Markdown, for assistants that would sooner read than render. */
export function GET() {
  const files = drawers.map((d, i) => {
    const inside = cases.filter((c) => c.drawer === i);
    return inside.length ? `## ${d}\n\n${inside.map((c) => `- ${c.link ? `[${c.title}](${c.link})` : c.title}: ${c.kind}, ${c.year}. ${c.body[0]} More: ${site}${filePath(c.id)}`).join("\n")}` : "";
  }).filter(Boolean);
  const text = [`# ${intro.name}`, `> ${intro.hello} ${intro.line}`, ...intro.about, `Website: ${site}/`, ...files, ...boxes.map((b) => `## ${b.label}\n\n${b.items.map((i) => `- ${i.repo ? `[${i.name}](https://github.com/andrefigueira/${i.repo})` : i.name}: ${i.year}. ${i.text}`).join("\n")}`), `## Contact\n\n${contact.map((c) => `- ${c.label}: ${c.href.replace("mailto:", "")}`).join("\n")}`].join("\n\n");
  return new Response(`${text}\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
