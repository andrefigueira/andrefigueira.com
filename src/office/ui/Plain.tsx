/* eslint-disable @next/next/no-img-element, @next/next/no-html-link-for-pages -- static export, already sized, and every page decides afresh whether to show the office */
import { boxes, cases, contact, drawers, filePath, inDrawer, intro, pins, type Case } from "../content";

const years = ["card2003", "card2006", "card2014", "clip7b", "card2022", "postcard"];
const github = (repo: string) => `https://github.com/andrefigueira/${repo}`;

/** Everything in the office as an ordinary page. This is what search engines, screen readers and slow connections get. */
export function Plain() {
  return (
    <div className="plain">
      <header>
        <p className="plain-name">andrefigueira.com</p>
        <nav aria-label="Sections"><a href="#about">About</a><a href="#work">Work</a><a href="#research">Research</a><a href="#contact">Contact</a></nav>
      </header>
      <main>
        <section className="plain-hero">
          <h1>{intro.name}</h1>
          <p className="plain-line">{intro.line}</p>
          <a href="./" className="plain-enter" data-enter>
            <img src="/room/still.webp" srcSet="/room/still-800.webp 800w, /room/still.webp 1600w" sizes="(max-width: 780px) calc(100vw - 44px), 736px" width={1600} height={840} fetchPriority="high" alt="A basement office at night: a desk with a lit green lamp, a typewriter and an old computer, a corkboard strung with red thread, and a poster of a flying saucer." />
            <span>This site is also a basement office. Go down and have a look around.</span>
          </a>
        </section>
        <section id="about">
          <h2>About</h2>
          <div className="plain-about">
            <img src="/profile.jpg" width={400} height={400} loading="lazy" alt="André Figueira in blue light, wearing glasses" />
            <div>{[intro.hello, ...intro.about].map((p) => <p key={p.slice(0, 20)}>{p}</p>)}</div>
          </div>
          <dl>{years.map((y) => <div key={y}><dt>{pins[y].title}</dt><dd>{pins[y].text}</dd></div>)}</dl>
        </section>
        <section id="work">
          <h2>Work</h2>
          <p>{drawers.slice(0, 6).reduce((n, _, i) => n + inDrawer(i).length, 0)} files. The good ones are at the top.</p>
          {drawers.slice(0, 6).map((d, i) => (
            <div className="plain-drawer" key={d}>
              <h3>{d}</h3>
              {inDrawer(i).map((c) => (
                <article key={c.id} id={c.id}>
                  <h4><a href={`${filePath(c.id)}?plain`}>{c.title}</a></h4>
                  <p className="plain-meta">{c.kind}, {c.year}. {c.status}.</p>
                  {c.photos[0] && <img src={c.photos[0].src} loading="lazy" decoding="async" alt={c.photos[0].alt} />}
                  <p>{c.body[0]}</p>
                  {c.link && <p><a href={c.link}>Visit {c.linkLabel}</a></p>}
                </article>
              ))}
            </div>
          ))}
        </section>
        <section id="boxes">
          <h2>Evidence boxes</h2>
          <p>Old side projects and things I gave up on. Most of the code is still up.</p>
          {boxes.map((b) => (
            <div key={b.id}>
              <h3>{b.label}</h3>
              <dl className="plain-junk">{b.items.map((i) => <div key={i.name}><dt>{i.repo ? <a href={github(i.repo)}>{i.name}</a> : i.name}, {i.year}</dt><dd>{i.text}</dd></div>)}</dl>
            </div>
          ))}
        </section>
        <section id="research">
          <h2>Research</h2>
          {inDrawer(6).map((c) => <div key={c.id}><h3><a href={`${filePath(c.id)}?plain`}>{c.title}</a></h3>{c.body.map((b) => <p key={b.slice(0, 20)}>{b}</p>)}</div>)}
        </section>
        <Contact />
      </main>
    </div>
  );
}

/** One file on its own page, for anybody sent a link to it. */
export function PlainFile({ c }: { c: Case }) {
  const next = cases[(cases.indexOf(c) + 1) % cases.length];
  return (
    <div className="plain">
      <header>
        <p className="plain-name"><a href="/?plain">{intro.name}</a></p>
        <nav aria-label="Main"><a href="/?plain#work">Work</a><a href="/?plain#about">About</a><a href="#contact">Contact</a></nav>
      </header>
      <main>
        <article className="plain-file">
          <h1>{c.title}</h1>
          <p className="plain-line">{c.kind}, {c.year}. {c.status}.</p>
          {c.photos[0] && <img src={c.photos[0].src} alt={c.photos[0].alt} fetchPriority="high" />}
          {c.body.map((b) => <p key={b.slice(0, 20)}>{b}</p>)}
          {c.more?.map((s) => <section key={s.title}><h2>{s.title}</h2>{s.text.map((t) => <p key={t.slice(0, 20)}>{t}</p>)}</section>)}
          {c.photos.slice(1).map((p) => <img key={p.src} src={p.src} alt={p.alt} loading="lazy" />)}
          <dl>{c.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <p className="plain-onward">
            {c.link && <a href={c.link}>Visit {c.linkLabel}</a>}
            <a href="./" data-enter>See this file in the basement office</a>
            <a href={`${filePath(next.id)}?plain`}>Next file: {next.title}</a>
          </p>
        </article>
        <Contact />
      </main>
    </div>
  );
}

function Contact() {
  return (
    <section id="contact">
      <h2>Contact</h2>
      <ul>{contact.map((c) => <li key={c.label}><span>{c.label}</span><a href={c.href}>{c.value}</a></li>)}</ul>
    </section>
  );
}
