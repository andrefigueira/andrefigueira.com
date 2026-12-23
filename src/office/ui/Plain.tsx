/* eslint-disable @next/next/no-img-element -- static export, already sized */
import { contact, drawers, inDrawer, intro, pins } from "../content";

const years = ["card2003", "card2006", "card2014", "clip7b", "card2022", "postcard"];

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
                  <h4>{c.link ? <a href={c.link}>{c.title}</a> : c.title}</h4>
                  <p className="plain-meta">{c.kind}, {c.year}. {c.status}.</p>
                  {c.photos[0] && <img src={c.photos[0].src} loading="lazy" decoding="async" alt={c.photos[0].alt} />}
                  {c.body.map((b) => <p key={b.slice(0, 20)}>{b}</p>)}
                  <dl>{c.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
                </article>
              ))}
            </div>
          ))}
        </section>
        <section id="research">
          <h2>Research</h2>
          {inDrawer(6).map((c) => <div key={c.id}><h3>{c.title}</h3>{c.body.map((b) => <p key={b.slice(0, 20)}>{b}</p>)}</div>)}
        </section>
        <section id="contact">
          <h2>Contact</h2>
          <ul>{contact.map((c) => <li key={c.label}><span>{c.label}</span><a href={c.href}>{c.value}</a></li>)}</ul>
        </section>
      </main>
    </div>
  );
}
