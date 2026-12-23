/* eslint-disable @next/next/no-img-element -- static export, already sized */
import { cases, contact, drawers, inDrawer, intro, pins } from "../content";

const years = ["card2003", "card2006", "card2014", "clip7b", "card2022", "postcard"];

/** Everything in the office as an ordinary page. This is what search engines, screen readers and slow connections get. */
export function Plain() {
  return (
    <div className="plain">
      <header>
        <p className="plain-name">{intro.name}</p>
        <nav aria-label="Sections"><a href="#work">Work</a><a href="#about">About</a><a href="#research">Research</a><a href="#contact">Contact</a></nav>
      </header>
      <main>
        <section className="plain-hero">
          <h1>{intro.line}</h1>
          <a href="./" className="plain-enter" data-enter>
            <img src="/room/still.webp" width={1600} height={840} alt="A basement office at night: a desk with a lit green lamp, a typewriter and an old computer, a corkboard strung with red thread, and a poster of a flying saucer." />
            <span>This site is also a basement office. Go down and have a look around.</span>
          </a>
        </section>
        <section id="work">
          <h2>Work</h2>
          <p>{cases.length} files. The good ones are at the top.</p>
          {drawers.slice(0, 6).map((d, i) => (
            <div className="plain-drawer" key={d}>
              <h3>{d}</h3>
              {inDrawer(i).map((c) => (
                <article key={c.id} id={c.id}>
                  <h4>{c.link ? <a href={c.link}>{c.title}</a> : c.title}</h4>
                  <p className="plain-meta">{c.kind}, {c.year}. {c.status}.</p>
                  <p>{c.body[0]}</p>
                </article>
              ))}
            </div>
          ))}
        </section>
        <section id="about">
          <h2>About</h2>
          {intro.about.map((p) => <p key={p.slice(0, 20)}>{p}</p>)}
          <dl>{years.map((y) => <div key={y}><dt>{pins[y].title}</dt><dd>{pins[y].text}</dd></div>)}</dl>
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
