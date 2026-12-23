// Everything the office says. The 3D room, the paper overlays and the plain page all read from here.

export type Photo = { src: string; alt: string; note?: string };

export type Case = {
  id: string;
  no: string;
  drawer: number;
  title: string;
  kind: string;
  year: string;
  status: string;
  stamp?: string;
  body: string[];
  /** The longer story, for the file itself. */
  more?: { title: string; text: string[] }[];
  facts: [string, string][];
  link?: string;
  linkLabel?: string;
  photos: Photo[];
  video?: string;
  pen?: string;
  redacted?: string[];
};

const m = (name: string) => `/room/media/${name}.webp`;

export const drawers = [
  "Unexplained",
  "Games",
  "Tools",
  "Things that talk",
  "Day jobs",
  "Clients",
  "Research",
  "The locked one",
];

export const cases: Case[] = [
  {
    id: "taken", no: "AF-0117", drawer: 0, title: "TAKEN", kind: "Horror game", year: "2026", status: "In development", stamp: "OPEN",
    body: [
      "UFO horror survival on a remote Montana farm. You work the land by day. At night something comes back for you, and it gets better at it.",
      "It started as a browser game and is being rebuilt in Unreal Engine 5, one system at a time in C++, with the whole town baked straight out of the original so both builds share the same streets.",
    ],
    facts: [["Engine", "Unreal Engine 5, C++"], ["Full release", "January 2028"], ["Playable now", "Browser and desktop build with a pre-order"]],
    link: "https://www.taken-game.com", linkLabel: "taken-game.com",
    photos: [{ src: m("taken"), alt: "A saucer pulling a beam of light up from a farmhouse at night", note: "the usual one" }, { src: m("taken2"), alt: "Concept art of an abduction over a farm", note: "farm, 2 am" }],
    pen: "keep the porch light on",
  },
  {
    id: "solar", no: "AF-0098", drawer: 0, title: "Our Solar System", kind: "3D simulator", year: "2025", status: "Live",
    body: [
      "A solar system you can fly through in a browser. I wrote the shaders that give each planet its surface and atmosphere, and modelled how gravity bends your flight path.",
      "It has 164,776 asteroids on their real orbits, an engine that sounds different when you push the throttle, and a mode that turns the whole thing into turn-based strategy.",
    ],
    facts: [["Asteroids", "164,776"], ["Built with", "Three.js, GLSL, Tone.js"], ["Runs on", "Web and desktop"]],
    link: "https://3dsolarsystem.online", linkLabel: "3dsolarsystem.online", video: "/room/media/solar.mp4",
    photos: [{ src: m("solar"), alt: "Saturn and its rings, rendered in the simulator", note: "still my favourite" }, { src: m("solar2"), alt: "The Moon, half in shadow", note: "nobody home" }],
  },
  {
    id: "history", no: "AF-0121", drawer: 0, title: "World History Timeline", kind: "Interactive chart", year: "2026", status: "Live",
    body: [
      "Every state, empire and people from 3200 BCE to today on one chart. Zoom from five thousand years down to a single dynasty.",
      "Rows are coloured by language family, and there is a source behind every one of them.",
    ],
    facts: [["Covers", "3200 BCE to today"], ["Guided tour", "15 filmed scenes"], ["Built with", "TypeScript, Canvas"]],
    link: "https://entireworldhistorytimeline.com", linkLabel: "entireworldhistorytimeline.com", video: "/room/media/history.mp4",
    photos: [{ src: m("history"), alt: "The timeline zoomed to the Roman Republic, Venice and Byzantium", note: "everybody, ever" }, { src: m("history2"), alt: "A scene of Persepolis from the guided tour", note: "Persepolis, good light" }],
  },
  {
    id: "kumite", no: "AF-0119", drawer: 1, title: "Kumite", kind: "Fighting game", year: "2026", status: "On the App Store",
    body: [
      "A stick figure fighting game. You go up a building floor by floor to a boss called the Iron Hat.",
      "Your commentator is Dave, who took the job to pay child support and is falling apart on air. The first two floors are free in a browser.",
    ],
    facts: [["Plays on", "iPhone, iPad, Mac, web"], ["Price", "$1.99 once, no ads"], ["Swearing", "Has a switch"]],
    link: "https://kumitegame.com", linkLabel: "kumitegame.com", video: "/room/media/kumite.mp4",
    photos: [{ src: m("kumite"), alt: "Two stick figures fighting in an office lobby", note: "Dave is not okay" }],
  },
  {
    id: "shellbound", no: "AF-0120", drawer: 1, title: "ShellBound", kind: "Artillery game", year: "2026", status: "On the App Store",
    body: [
      "Turn-based 3D artillery in the spirit of Gunbound. Read the wind, dial in angle and power, and blow chunks out of the ground the other side is standing on.",
      "Twelve fighters, four battlefields, and a daily challenge that everybody gets the same shot at.",
    ],
    facts: [["Plays on", "iPhone, iPad, Mac"], ["Price", "$1.99 once, no ads"], ["Free match", "In the browser"]],
    link: "https://shellbound-game.com", linkLabel: "shellbound-game.com",
    photos: [{ src: m("shellbound"), alt: "A volcanic ShellBound battlefield with a crater blown out of the ground", note: "wind: 14, left" }],
  },
  {
    id: "velocity", no: "AF-0091", drawer: 1, title: "Velocity GP", kind: "Racing game", year: "2025", status: "Live",
    body: [
      "An anti-gravity racer in the browser, for anyone who still misses WipEout. Procedural tracks, an original soundtrack, and ghosts of people faster than you.",
    ],
    facts: [["Circuits", "Twenty"], ["Install", "None"], ["Leaderboards", "Global and per track"]],
    link: "https://www.velocity-gp.com", linkLabel: "velocity-gp.com", video: "/room/media/velocity.mp4",
    photos: [{ src: m("velocity"), alt: "Velocity GP title screen with a ship on a neon track", note: "5th. again" }],
  },
  {
    id: "unspoken", no: "AF-0123", drawer: 2, title: "Unspoken Map", kind: "Field guide", year: "2026", status: "Public beta",
    body: [
      "A field guide to human behaviour and the unwritten rules of social life, for people who learned the social world the hard way.",
      "Decode everyday phrases, practise situations, and work through a conversation of your own in private. That last part runs on the browser's own AI, so it stays on your device.",
    ],
    facts: [["Phrases decoded", "32"], ["Scenarios", "30, all branching"], ["Companion to", "A book in progress"]],
    link: "https://unspokenmap.com", linkLabel: "unspokenmap.com",
    photos: [{ src: m("unspoken"), alt: "The Unspoken Map index page", note: "wish I had this at 15" }, { src: m("unspoken2"), alt: "Decoding the phrase 'That's an ambitious timeline'", note: "it means no" }],
  },
  {
    id: "usher", no: "AF-0124", drawer: 2, title: "Usher for Plex", kind: "Mac app", year: "2026", status: "Coming soon",
    body: [
      "A Mac app for Plex that plays each film straight from the file on your server, on the Mac's own hardware decoder.",
      "Resume points, watched state and subtitle choices sync back to Plex. One purchase, no subscription.",
    ],
    facts: [["Built with", "Swift, SwiftUI, libmpv"], ["Trial", "7 days"], ["Status", "In App Store review"]],
    link: "https://usherplayer.app", linkLabel: "usherplayer.app",
    photos: [{ src: m("usher"), alt: "Usher showing the page for the film Tears of Steel", note: "HDR, finally" }],
  },
  {
    id: "jsoneditor", no: "AF-0102", drawer: 2, title: "JSONEditor.io", kind: "Web tool", year: "2026", status: "Live",
    body: [
      "An online editor for JSON, YAML, XML and friends that feels like VS Code. Tabs, conversion both ways, and it stays upright when you paste something enormous.",
    ],
    facts: [["Languages", "13"], ["Built with", "Next.js, Monaco"], ["Free tier", "Editing and conversion"]],
    link: "https://jsoneditor.io", linkLabel: "jsoneditor.io",
    photos: [{ src: m("jsoneditor"), alt: "JSONEditor.io with a file open in a dark editor", note: "missing comma, line 4012" }],
  },
  {
    id: "tax", no: "AF-0126", drawer: 2, title: "Best UK Tax Calculator", kind: "Web tool", year: "2026", status: "Live",
    body: [
      "Every UK tax and pension calculator in one place, worked out the way payroll and HMRC do it. It can check a payslip from a photo.",
    ],
    facts: [["Calculators", "37"], ["Checked against", "HMRC, Scottish Government"], ["Excitement", "Moderate"]],
    link: "https://bestuktaxcalculator.com", linkLabel: "bestuktaxcalculator.com",
    photos: [{ src: m("tax"), alt: "The Best UK Tax Calculator home page", note: "the scariest file in here" }],
  },
  {
    id: "wayframer", no: "AF-0108", drawer: 3, title: "Wayframer", kind: "Strategy workspace", year: "2026", status: "Public beta",
    body: [
      "Tell Huxley, the AI coach, where the business is and where it needs to go. Weigh real alternatives against what matters. Leave with a plan the team can run.",
      "Huxley assesses every cell of the matrix and writes down why, so you can argue with it properly.",
    ],
    facts: [["Built with", "Laravel, Vue, pgvector"], ["Teams", "Edit together, live"], ["Output", "A plan you can export"]],
    link: "https://wayframer.com", linkLabel: "wayframer.com",
    photos: [{ src: m("wayframer"), alt: "A Wayframer matrix weighing strategies against criteria", note: "Huxley disagrees" }],
  },
  {
    id: "mitchs", no: "AF-0088", drawer: 3, title: "mitchs.ai", kind: "AI writing tool", year: "2025", status: "Live",
    body: [
      "An AI trained on Mitch Sullivan's copywriting method that writes job ads people want to answer.",
    ],
    facts: [["Built with", "Python, Vue, PostgreSQL"], ["Launched", "July 2025"], ["Voice", "Mitch's, mostly"]],
    link: "https://mitchs.ai", linkLabel: "mitchs.ai",
    photos: [{ src: m("mitchs"), alt: "The mitchs.ai home page", note: "it argues about adjectives" }],
  },
  {
    id: "footbalance", no: "AF-0125", drawer: 4, title: "FootBalance", kind: "Head of Engineering", year: "2026", status: "Current", stamp: "ACTIVE",
    body: [
      "Head of Engineering at FootBalance, a Finnish company that scans feet and makes insoles shaped to them.",
      "Software, hardware, shops and human ankles, all in the same system. I like problems with edges like that.",
    ],
    facts: [["Role", "Head of Engineering"], ["Since", "2026"], ["Based", "Guildford, UK"]],
    link: "https://www.footbalance.com", linkLabel: "footbalance.com",
    photos: [], pen: "left foot is always the difficult one",
  },
  {
    id: "eagleeye", no: "AF-0040", drawer: 4, title: "Eagle Eye Solutions", kind: "Principal Engineer", year: "2016 to 2026", status: "Closed", stamp: "CLOSED",
    body: [
      "Loyalty and promotions behind the tills at Tesco, ASDA and Loblaws. I designed the event system that writes down what happens, more than seven billion times a year.",
      "I also built the Go framework that let us move services out of an old PHP application one at a time, and swapped the wallet engine while the shops stayed open.",
    ],
    more: [
      { title: "Seven billion of anything", text: [
        "Somebody scans a loyalty card, spends a voucher or earns a point, and other systems want to hear about it. The event system records each one and passes it on. Workers feed Google Pub/Sub, and every message can be shaped to suit whatever is listening at the other end.",
        "Spread evenly, seven billion a year is 222 every second. Nobody shops evenly. You build for the Saturday before Christmas and let February look after itself.",
      ] },
      { title: "Getting out of the big PHP application", text: [
        "You can't close the shops for a year while you do a rewrite. I built a Go framework that gave every new service the same bones, and our engineers used it to lift pieces out one at a time.",
      ] },
      { title: "Changing the wallet engine", text: [
        "The wallet is the part that knows what you've saved up. I led the move to a new engine underneath it with no downtime. If you were at a till that day, you didn't notice, and that was the job.",
      ] },
    ],
    facts: [["Events a year", "7 billion and up"], ["That is", "222 every second"], ["Wallet downtime", "None"], ["Built with", "Go, PHP, SQL, Pub/Sub"]],
    photos: [{ src: m("eagleeye"), alt: "Two hundred and twenty-two tally marks drawn in biro on squared paper, labelled one second", note: "one second, to scale" }, { src: m("eagleeye2"), alt: "A sketch of three shop tills wired through a switch, with the old wallet crossed out and the new one connected", note: "the plan, more or less" }],
    pen: "including Christmas Day",
  },
  {
    id: "watchshop", no: "AF-0031", drawer: 4, title: "Watchshop", kind: "Engineer", year: "2014 to 2016", status: "Closed", stamp: "CLOSED",
    body: [
      "One of the UK's biggest watch retailers, in Reading. We rebuilt the whole shop while it was still selling watches.",
      "Before that: Whistl, Holla@Me and MintTwist, which is where I learned that every system is somebody's Monday morning.",
    ],
    facts: [["Where", "Reading"], ["Years", "2014 to 2016"], ["Time", "Always 10:10 in the photos"]],
    photos: [],
  },
  {
    id: "trap", no: "AF-0066", drawer: 5, title: "Trap Music Museum", kind: "Client", year: "2022", status: "Delivered", stamp: "CLOSED",
    body: [
      "T.I.'s museum in Atlanta. I connected the gift shop tills to the online store, and brought ticketing, waivers and memberships into one system.",
      "One building, one set of numbers, considerably fewer spreadsheets.",
    ],
    facts: [["Where", "Atlanta"], ["Built with", "Node.js, Vue, Square, Stripe"], ["Year", "2022"]],
    photos: [{ src: m("trap"), alt: "The museum's merch store", note: "gift shop, exhibit A" }],
  },
  {
    id: "voidmode", no: "AF-0001", drawer: 5, title: "Voidmode Studios", kind: "My own studio", year: "2006 to now", status: "Current", stamp: "ACTIVE",
    body: [
      "I went out on my own in 2006 as Polyxmedia and spent years building other people's ideas. The name changed to Voidmode Studios and so did the job.",
      "These days it makes my own things: the games, the tools, and whatever keeps me up at night. The client work is finished.",
    ],
    facts: [["Founded", "2006"], ["Formerly", "Polyxmedia"], ["Staff", "Me, some machines"]],
    link: "https://voidmodestudios.com", linkLabel: "voidmodestudios.com", photos: [],
  },
  {
    id: "isc", no: "AF-0000", drawer: 6, title: "Informational Substrate Convergence", kind: "Independent research", year: "Ongoing", status: "Open", stamp: "UNPROVEN",
    body: [
      "One question has followed me around for years: what is a system made of, all the way down? If you keep taking things apart, do you end up holding matter, or do you end up holding information?",
      "ISC is my attempt to state that carefully enough that it could be wrong. It borrows from the holographic principle, quantum information and theories of consciousness, which is a dangerous group to invite to one party.",
      "Nothing in this file is proven. It stays open until it survives a proper test, or doesn't.",
    ],
    facts: [["Field", "Informational ontology"], ["Method", "Evenings"], ["Verdict", "Pending"]],
    photos: [],
    redacted: ["I would love to be right", "I would settle for being interesting", "mostly I want to know what the noise is"],
    pen: "what is the noise made of",
  },
];

export const filePath = (id: string) => `/files/${id}/`;
export const caseById = (id: string) => cases.find((c) => c.id === id);
export const inDrawer = (d: number) => cases.filter((c) => c.drawer === d);

/** The cardboard boxes on the shelves. All of it is real and most of it is still on GitHub. */
export type Junk = { name: string; year: string; text: string; repo?: string };
export type EvidenceBox = { id: string; label: string; note: string; items: Junk[] };
export const boxes: EvidenceBox[] = [
  {
    id: "early", label: "The early years", note: "PHP, mostly. Handle with care, it was a different time.",
    items: [
      { name: "GuruCoder Tutorials", year: "2012", text: "I had a YouTube channel teaching PHP. This is all the source code from it.", repo: "GuruCoder-Tutorials" },
      { name: "Contact Importer", year: "2012", text: "Pulled your address book out of Yahoo and Gmail. People used to agree to that.", repo: "Contact-Importer" },
      { name: "PHP WebSockets Chat", year: "2013", text: "A chat room in PHP, which is a strange place to keep a chat room. I rewrote it twelve years later because it was bothering me.", repo: "PHP-MySQL-WebSockets-Chat" },
      { name: "Memcache Monitor", year: "2013", text: "The readme asks you not to base any of your own code on it. I stand by that.", repo: "memcache-monitor" },
      { name: "Schematic", year: "2013", text: "Database migrations, never quite finished. Then I found Laravel, which had finished them.", repo: "Schematic" },
      { name: "Vine", year: "2014", text: "A PHP client for Vine. The client outlived Vine.", repo: "Vine" },
    ],
  },
  {
    id: "a-f", label: "Side projects, A to F", note: "Filed under a full stop, which tells you how the filing went.",
    items: [
      { name: ".context", year: "2025", text: "The most popular thing I've put on GitHub. I tested the idea properly, it didn't hold up, so I archived it and wrote down everything I got wrong.", repo: ".context" },
      { name: "Autocompleter", year: "2015", text: "Finishes your sentences, whether or not you were finished.", repo: "autocompleter" },
      { name: "Blog Article Faker", year: "2016", text: "Writes fake blog posts for testing. The whole internet does this now.", repo: "BlogArticleFaker" },
      { name: "Brain Computer Interface", year: "2026", text: "A name, a description and no files. The brain half is still in progress.", repo: "brain-computer-interface" },
      { name: "fields.js", year: "2012", text: "Replaces the browser's ugly dropdowns. I've been fighting that dropdown since 2012 and I'm not done.", repo: "fields.js" },
    ],
  },
  {
    id: "g-z", label: "Side projects, G to Z", note: "Overflow. The lid doesn't close.",
    items: [
      { name: "Gargantua", year: "2026", text: "The black hole from Interstellar in a browser tab, worked out pixel by pixel with no textures at all.", repo: "gargantua" },
      { name: "Laralite", year: "2020", text: "I wrote my own CMS. Everybody does it once.", repo: "laralite-module" },
      { name: "LimitCounter", year: "2012", text: "Counts how many characters you have left. One job.", repo: "LimitCounter" },
      { name: "Supervisord Manager", year: "2016", text: "A web page for minding background processes. I built it again in 2018 and called it Supervisor Manager, having learned nothing about names.", repo: "supervisord-manager" },
      { name: "SUSAN", year: "2026", text: "An experiment to see whether a language model behaves differently when it can feel its own state. The first run made four predictions and got none of them right. I published it anyway.", repo: "susan" },
      { name: "Unimatrix", year: "2025", text: "Reads symbols out of brainwaves through a headset. Thinking louder doesn't help.", repo: "unimatrix" },
    ],
  },
];
export const boxById = (id: string) => boxes.find((b) => b.id === id);

export type Pin = { title: string; text: string; caseId?: string };
export const pins: Record<string, Pin> = {
  card2003: { title: "2003", text: "First software somebody paid for. I was self-taught, so nobody had told me it was hard." },
  card2006: { title: "2006", text: "Went out on my own as Polyxmedia. It's called Voidmode Studios now.", caseId: "voidmode" },
  card2014: { title: "2014", text: "Watchshop, Reading. Rebuilt the whole shop while it was still selling watches.", caseId: "watchshop" },
  clip7b: { title: "2016 to 2026", text: "Ten years at Eagle Eye. The event system I designed grew past seven billion events a year for shops like Tesco, ASDA and Loblaws.", caseId: "eagleeye" },
  sums: { title: "The sums", text: "Seven billion a year is 222 every second. Including Christmas Day.", caseId: "eagleeye" },
  card2022: { title: "2022", text: "Trap Music Museum, Atlanta. Tills, tickets and waivers in one place.", caseId: "trap" },
  postcard: { title: "2026", text: "Head of Engineering at FootBalance. Finnish company, remarkable number of feet.", caseId: "footbalance" },
  portrait: { title: "André Figueira", text: "Me. I lead engineering by day and build games, tools and odd things at night, from Guildford in the UK." },
  map: { title: "Coldwater, Montana", text: "The farm from TAKEN. Every building on this map exists in the game, including the one people keep reporting.", caseId: "taken" },
  taken: { title: "Exhibit T", text: "A beam, a farmhouse and no explanation. This one became a horror game.", caseId: "taken" },
  saturn: { title: "Saturn", text: "Rendered in a browser tab, rings and all. Still my favourite thing I've drawn with maths.", caseId: "solar" },
  kumite: { title: "The Kumite", text: "Four floors, one Iron Hat, and a commentator who needs a hug.", caseId: "kumite" },
  clipfarm: { title: "Lights over farm, again", text: "Local press, page four.", caseId: "taken" },
  clipsolar: { title: "Solar system built in browser", text: "Pluto has yet to reply.", caseId: "solar" },
  clipdave: { title: "Commentator \"fine\", says commentator", text: "The Iron Hat remains undefeated on the top floor.", caseId: "kumite" },
  stickyq: { title: "Note to self", text: "What is a system made of, all the way down?", caseId: "isc" },
  stickycall: { title: "Note", text: "Call after dark. 020 7946 0113. There is a phone on the desk." },
  stickytv: { title: "Note", text: "Why does channel 13 get a picture? There is no channel 13." },
  ufo1: { title: "1950", text: "Seen over Montana by eleven people and one horse. The horse has not changed its story." },
};

export const slides: { src?: string; title: string; text: string; caseId?: string }[] = [
  { src: m("solar"), title: "Our Solar System", text: "You can fly it. Gravity works.", caseId: "solar" },
  { src: m("taken2"), title: "TAKEN", text: "Farming by day. Hiding by night.", caseId: "taken" },
  { src: m("kumite"), title: "Kumite", text: "Fight your way up a building. Ignore Dave.", caseId: "kumite" },
  { src: m("history3"), title: "World History Timeline", text: "Five thousand years, one chart.", caseId: "history" },
  { src: m("shellbound"), title: "ShellBound", text: "Wind, angle, power, regret.", caseId: "shellbound" },
  { src: m("velocity"), title: "Velocity GP", text: "Very fast. No wheels.", caseId: "velocity" },
  { src: m("unspoken2"), title: "Unspoken Map", text: "What people mean when they say things.", caseId: "unspoken" },
  { src: m("wayframer"), title: "Wayframer", text: "Strategy with the arguments written down.", caseId: "wayframer" },
  { src: m("ninth"), title: "", text: "You didn't load this one." },
];

export const channels: { no: number; name: string; video?: string; still?: string[]; text: string; caseId?: string }[] = [
  { no: 2, name: "TAKEN", still: [m("taken3"), m("taken"), m("taken2")], text: "UFO horror on a Montana farm.", caseId: "taken" },
  { no: 3, name: "OUR SOLAR SYSTEM", video: "/room/media/solar.mp4", text: "A solar system you can fly through.", caseId: "solar" },
  { no: 4, name: "KUMITE", video: "/room/media/kumite.mp4", text: "Live from the lobby, with Dave.", caseId: "kumite" },
  { no: 5, name: "VELOCITY GP", video: "/room/media/velocity.mp4", text: "Anti-gravity racing, twenty circuits.", caseId: "velocity" },
  { no: 6, name: "WORLD HISTORY", video: "/room/media/history.mp4", text: "Everybody, ever, on one chart.", caseId: "history" },
  { no: 9, name: "CLOSEDOWN", text: "Programmes have finished for the night." },
  { no: 13, name: "", text: "There is no channel 13." },
];

export const contact = [
  { label: "Email", value: "andre.figueira@me.com", href: "mailto:andre.figueira@me.com" },
  { label: "GitHub", value: "andrefigueira", href: "https://github.com/andrefigueira" },
  { label: "LinkedIn", value: "in/andrefigueira", href: "https://linkedin.com/in/andrefigueira" },
  { label: "X", value: "@voidmode", href: "https://x.com/voidmode" },
];

export const intro = {
  name: "André Figueira",
  hello: "I'm André Figueira, a software engineer in Guildford, UK.",
  line: "Head of Engineering by day. Games, tools and unexplained things by night.",
  about: [
    "I've been building software since 2003. These days I'm Head of Engineering at FootBalance, and before that I spent ten years at Eagle Eye, where I designed the event system behind some very large supermarkets.",
    "At night I run Voidmode Studios, which makes my own games and tools. I live in Guildford, and I have a soft spot for problems nobody can explain yet.",
  ],
};

export const discoveries: { id: string; title: string; hint: string }[] = [
  { id: "poster", title: "Behind the poster", hint: "One of the posters is hiding a hole." },
  { id: "torch", title: "Not a normal torch", hint: "Top drawer of the desk, right-hand side." },
  { id: "ink", title: "Writing in the dark", hint: "Point the torch where the poster used to be." },
  { id: "ch13", title: "Channel 13", hint: "Keep turning the dial on the television." },
  { id: "call", title: "Somebody picked up", hint: "There's a phone number on the corkboard." },
  { id: "figurine", title: "It was on the shelf", hint: "Something small moves when you look away." },
  { id: "ninth", title: "The ninth slide", hint: "I loaded eight slides. Keep clicking." },
  { id: "door", title: "Someone at the door", hint: "Watch the glass for a while." },
  { id: "log", title: "The visitor log", hint: "Some files on the computer start with a dot." },
  { id: "pencils", title: "Under investigation", hint: "Boredom, a tin of pencils and a soft ceiling." },
  { id: "clock", title: "10:13", hint: "The clock doesn't like being touched." },
  { id: "seeds", title: "Sunflower seeds", hint: "Have a few. Nobody's counting. I'm counting." },
  { id: "redacted", title: "Declassified", hint: "Marker pen wears off the research file if you rub it." },
  { id: "drawer", title: "The locked drawer", hint: "Four digits. The year all this started." },
];

export const letter = [
  "You opened it.",
  "Most people read the front page of somebody's website and leave. You moved a poster, borrowed a torch, rang a number you found on a sticky note and guessed my padlock. I like you already.",
  "The truth is that this room is how I work. Every project in those cabinets began as something I couldn't leave alone. Pull the drawer, find the odd thing at the back, stay up too late.",
  "If you have one of those, a problem nobody can explain or an idea that won't let you sleep, I'd like to hear about it. Write to me and put \"drawer eight\" in the subject. I'll know what you did to get here.",
];

export const letterMail = "mailto:andre.figueira@me.com?subject=Drawer%20eight";

export const books: [string, string][] = [
  ["Cache Invalidation, vol. 2", "Volume one is out of date."],
  ["Off by One", "There are ten books on this shelf. Eleven."],
  ["How to Name Things", "Working title."],
  ["The Shape of Information", "Heavily annotated. Mostly question marks."],
  ["Go, Mostly", "And some PHP we don't discuss."],
  ["Consciousness: A Mess", "Three authors, five conclusions."],
  ["What the Stick Man Saw", "Dave's memoir. Unfinished."],
];
