// What search engines are told about the site, built from the same copy the office uses.
import { cases, contact, filePath, intro, type Case } from "./content";

export const site = "https://andrefigueira.com";
export const title = "André Figueira, Head of Engineering and game developer";
export const description = "I'm André Figueira, Head of Engineering at FootBalance and the maker of TAKEN, Kumite and Our Solar System. Come down to my basement office.";

const me = { "@id": `${site}/#andre` }, studio = { "@id": "https://voidmodestudios.com/#studio" };
// My own things. mitchs.ai carries Mitch Sullivan's name, so it isn't claimed here.
const made = cases.filter((c) => c.drawer <= 3 && c.link && c.id !== "mitchs");

const game = (c: Case) => c.drawer === 1 || c.id === "taken";
export const fileTitle = (c: Case) => `${c.title}, ${c.kind[0].toLowerCase()}${c.kind.slice(1)} | ${intro.name}`;
/** The first paragraph, or as many whole sentences of it as a search result will show. */
export const fileDescription = (c: Case) => {
  let out = "";
  for (const s of c.body[0].match(/[^.?!]+[.?!]+(?=\s|$)/g) ?? [c.body[0]]) { if (out && out.length + s.length > 160) break; out += s; }
  return out.trim();
};
export const fileStructured = (c: Case) => ({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage", "@id": `${site}${filePath(c.id)}#page`, url: site + filePath(c.id), name: fileTitle(c), description: fileDescription(c), inLanguage: "en-GB",
      isPartOf: { "@id": `${site}/#website` }, author: me, primaryImageOfPage: `${site}/og/${c.id}.jpg`, breadcrumb: { "@id": `${site}${filePath(c.id)}#trail` },
      ...(made.includes(c) ? { mainEntity: { "@type": game(c) ? "VideoGame" : "CreativeWork", name: c.title, url: c.link, description: c.body.join(" "), creator: me, ...(c.photos[0] ? { image: site + c.photos[0].src } : {}) } } : { about: me }),
    },
    { "@type": "BreadcrumbList", "@id": `${site}${filePath(c.id)}#trail`, itemListElement: [{ "@type": "ListItem", position: 1, name: intro.name, item: `${site}/` }, { "@type": "ListItem", position: 2, name: c.title, item: site + filePath(c.id) }] },
    { "@type": "Person", ...me, name: intro.name, url: `${site}/` },
  ],
});

export const structured = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", "@id": `${site}/#website`, url: `${site}/`, name: intro.name, alternateName: ["Andre Figueira", "andrefigueira.com"], inLanguage: "en-GB", publisher: me },
    { "@type": "ProfilePage", "@id": `${site}/#page`, url: `${site}/`, name: title, description, inLanguage: "en-GB", isPartOf: { "@id": `${site}/#website` }, mainEntity: me, primaryImageOfPage: `${site}/og.jpg` },
    {
      "@type": "Person", "@id": me["@id"], name: intro.name, alternateName: "Andre Figueira", givenName: "André", familyName: "Figueira",
      url: `${site}/`, image: `${site}/profile.jpg`, jobTitle: "Head of Engineering", description: `${intro.hello} ${intro.about[0]}`,
      worksFor: { "@type": "Organization", name: "FootBalance", url: "https://www.footbalance.com" },
      homeLocation: { "@type": "Place", name: "Guildford, United Kingdom" },
      knowsAbout: ["Software engineering", "Engineering leadership", "Event-driven systems", "Game development", "Three.js", "WebGL", "Unreal Engine", "Go", "PHP"],
      sameAs: [...contact.filter((c) => c.href.startsWith("http")).map((c) => c.href), "https://voidmodestudios.com/about"],
    },
    { "@type": "Organization", "@id": studio["@id"], name: "Voidmode Studios", alternateName: "Polyxmedia", url: "https://voidmodestudios.com/", foundingDate: "2006", founder: me },
    {
      "@type": "ItemList", "@id": `${site}/#made`, name: "Games and tools by André Figueira", numberOfItems: made.length,
      itemListElement: made.map((c, i) => ({
        "@type": "ListItem", position: i + 1,
        item: { "@type": game(c) ? "VideoGame" : "CreativeWork", name: c.title, url: c.link, description: c.body[0], creator: me, ...(c.photos[0] ? { image: site + c.photos[0].src } : {}) },
      })),
    },
  ],
};
