// What search engines are told about the site, built from the same copy the office uses.
import { cases, contact, intro } from "./content";

export const site = "https://andrefigueira.com";
export const title = "André Figueira, Head of Engineering and game developer";
export const description = "I'm André Figueira, Head of Engineering at FootBalance and the maker of TAKEN, Kumite and Our Solar System. Come down to my basement office.";

const me = { "@id": `${site}/#andre` }, studio = { "@id": "https://voidmodestudios.com/#studio" };
// My own things. mitchs.ai carries Mitch Sullivan's name, so it isn't claimed here.
const made = cases.filter((c) => c.drawer <= 3 && c.link && c.id !== "mitchs");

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
        item: { "@type": c.drawer === 1 || c.id === "taken" ? "VideoGame" : "CreativeWork", name: c.title, url: c.link, description: c.body[0], creator: me, ...(c.photos[0] ? { image: site + c.photos[0].src } : {}) },
      })),
    },
  ],
};
