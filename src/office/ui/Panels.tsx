"use client";
/* eslint-disable @next/next/no-img-element -- static export, already sized */

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Office as Engine } from "../engine/office";
import { boxById, boxes, caseById, cases, contact, discoveries, drawers, filePath, inDrawer, letter, letterMail, type Case, type EvidenceBox } from "../content";
import { store, type Panel } from "../store";

type Props = { engine: Engine; panel: Panel; focus: string | null; dialled: string; found: string[] };

export function Panels({ engine, panel, focus, dialled, found }: Props) {
  if (panel) {
    switch (panel.type) {
      case "case": { const c = caseById(panel.id); return c ? <CaseFile key={c.id} c={c} engine={engine} /> : null; }
      case "box": { const b = boxById(panel.id); return b ? <Evidence key={b.id} b={b} engine={engine} /> : null; }
      case "caption":
        return (
          <aside className="of-card" key={panel.key ?? panel.title} aria-live="polite">
            <h2>{panel.title}</h2>
            <p>{panel.text}</p>
            {!!panel.actions?.length && <div className="of-acts">{panel.actions.map((a) => a.href ? <a key={a.label} href={a.href}>{a.label}</a> : <button type="button" key={a.label} onClick={a.run}>{a.label}</button>)}</div>}
          </aside>
        );
      case "contact": return <Contact />;
      case "typewriter": return <Typewriter engine={engine} />;
      case "lock": return <Lock engine={engine} />;
      case "phone":
        return (
          <aside className="of-side of-phone">
            <h2>Outside line</h2>
            <p className="of-digits" aria-live="polite">{dialled || "Dial tone"}</p>
            <p>Press the keys, or type a number. Someone wrote one down on the corkboard.</p>
          </aside>
        );
      case "letter": return <Letter />;
      case "notebook": return <Notebook found={found} />;
      case "index": return <Index engine={engine} />;
    }
  }
  if (focus === "pc") return <TouchKeys engine={engine} />;
  return null;
}

/** Paper that slides up into your hands. */
function Sheet({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  return <section ref={ref} tabIndex={-1} className={`of-sheet ${className}`} aria-label={label}>{children}</section>;
}

function CaseFile({ c, engine }: { c: Case; engine: Engine }) {
  const group = inDrawer(c.drawer), next = group[(group.indexOf(c) + 1) % group.length];
  return (
    <Sheet label={`${c.title}, case file`} className="of-file">
      <div className="of-page">
        <header>
          <p className="of-no">File {c.no}<span>{drawers[c.drawer]}</span></p>
          <h2>{c.title}</h2>
          <p className="of-kind">{c.kind}, {c.year}. {c.status}.</p>
          {c.stamp && <span className="of-stamp" aria-hidden="true">{c.stamp}</span>}
        </header>
        {(c.photos.length > 0 || c.video) && (
          <div className={`of-photos n${c.photos.length}`}>
            {c.photos.map((p, i) => (
              <figure key={p.src}>
                {i === 0 && c.video ? <video src={c.video} poster={p.src} muted loop playsInline autoPlay={!engine.reduced} controls={engine.reduced} aria-label={p.alt} /> : <img src={p.src} alt={p.alt} loading="lazy" />}
                {p.note && <figcaption>{p.note}</figcaption>}
              </figure>
            ))}
          </div>
        )}
        {c.body.map((b) => <p key={b.slice(0, 24)}>{b}</p>)}
        {c.more?.map((s) => <section key={s.title}><h3>{s.title}</h3>{s.text.map((t) => <p key={t.slice(0, 24)}>{t}</p>)}</section>)}
        {c.redacted && <Redacted lines={c.redacted} engine={engine} />}
        <dl>{c.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {c.pen && <p className="of-pen">{c.pen}</p>}
        <footer>
          {c.link && <a href={c.link} target="_blank" rel="noopener">Visit {c.linkLabel}</a>}
          {next !== c && <button type="button" onClick={() => engine.openCase(next.id)}>Next file: {next.title}</button>}
          <CopyLink path={filePath(c.id)} />
        </footer>
      </div>
    </Sheet>
  );
}

function CopyLink({ path }: { path: string }) {
  const copy = async () => {
    const url = location.origin + path;
    try { await navigator.clipboard.writeText(url); store.toast("Link copied. It opens on this file."); } catch { store.toast(url, 8000); }
  };
  return <button type="button" onClick={() => void copy()}>Copy a link to this file</button>;
}

function Evidence({ b, engine }: { b: EvidenceBox; engine: Engine }) {
  const next = boxes[(boxes.indexOf(b) + 1) % boxes.length];
  return (
    <Sheet label={`Evidence box, ${b.label}`} className="of-file of-box">
      <div className="of-page">
        <header>
          <p className="of-no">Evidence</p>
          <h2>{b.label}</h2>
          <p className="of-kind">{b.note}</p>
        </header>
        <ul className="of-junk">
          {b.items.map((i) => (
            <li key={i.name}>
              <h3>{i.repo ? <a href={`https://github.com/andrefigueira/${i.repo}`} target="_blank" rel="noopener">{i.name}</a> : i.name}<span>{i.year}</span></h3>
              <p>{i.text}</p>
            </li>
          ))}
        </ul>
        <footer><button type="button" onClick={() => engine.openBox(next.id)}>Next box: {next.label}</button></footer>
      </div>
    </Sheet>
  );
}

function Redacted({ lines, engine }: { lines: string[]; engine: Engine }) {
  const [rub, setRub] = useState<number[]>(() => lines.map(() => 0));
  const scrub = (i: number, by: number) => {
    const next = rub.map((v, k) => (k === i ? Math.min(1, v + by) : v));
    setRub(next);
    if (next.every((v) => v >= 1) && rub.some((v) => v < 1)) engine.found("redacted");
  };
  return (
    <p className="of-redacted">
      {lines.map((l, i) => (
        <button type="button" key={l} aria-label={rub[i] >= 1 ? l : "Redacted line. Press to rub it out."} onPointerMove={(e) => { if (rub[i] < 1 && (e.pointerType === "mouse" || e.buttons)) scrub(i, 0.045); }} onClick={() => scrub(i, 0.4)}>
          <span aria-hidden="true">{l}.</span>
          <i style={{ opacity: 1 - rub[i] }} />
        </button>
      ))}
    </p>
  );
}

function Index({ engine }: { engine: Engine }) {
  return (
    <Sheet label="Index of files" className="of-file">
      <div className="of-page of-index">
        <h2>Index of files</h2>
        <p>{cases.length} on record. Pull any of them, or open the drawers yourself. <button type="button" onClick={() => engine.goSlides()}>There are slides, too.</button></p>
        {drawers.slice(0, 7).map((d, i) => (
          <section key={d}>
            <h3>{d}</h3>
            <ul>{inDrawer(i).map((c) => <li key={c.id}><button type="button" onClick={() => engine.openCase(c.id)}><b>{c.title}</b><span>{c.kind}, {c.year}</span></button></li>)}</ul>
          </section>
        ))}
        <section>
          <h3>On the shelves</h3>
          <ul>{boxes.map((b) => <li key={b.id}><button type="button" onClick={() => engine.openBox(b.id)}><b>{b.label}</b><span>Evidence box, {b.items.length} things</span></button></li>)}</ul>
        </section>
        <section><h3>Bottom right</h3><p className="of-pen">locked. ask yourself what year it started</p></section>
      </div>
    </Sheet>
  );
}

function Contact() {
  return (
    <aside className="of-side">
      <h2>Under F, for Figueira</h2>
      <ul className="of-contact">{contact.map((c) => <li key={c.label}><span>{c.label}</span><a href={c.href} {...(c.href.startsWith("http") ? { target: "_blank", rel: "me noopener" } : {})}>{c.value}</a></li>)}</ul>
      <p>I&apos;m in Guildford, in the UK. I don&apos;t take on client work these days, but I always read strange email.</p>
    </aside>
  );
}

function Typewriter({ engine }: { engine: Engine }) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  const href = `mailto:andre.figueira@me.com?subject=${encodeURIComponent("From the basement")}&body=${encodeURIComponent(text)}`;
  return (
    <aside className="of-type">
      <label htmlFor="of-letter">To: André Figueira, the basement</label>
      <textarea id="of-letter" ref={ref} value={text} maxLength={1500} placeholder="Dear André," spellCheck
        onChange={(e) => { const v = e.target.value; if (v.length > text.length && v.endsWith("\n")) engine.sound.bell(); else engine.sound.key(); setText(v); }} />
      <div className="of-acts">
        {text.trim() ? <a href={href} onClick={() => engine.sound.bell()}>Post it</a> : <span>Write something and I&apos;ll post it.</span>}
        {text && <button type="button" onClick={() => { engine.sound.paper(); setText(""); ref.current?.focus(); }}>Tear it up</button>}
      </div>
    </aside>
  );
}

function Lock({ engine }: { engine: Engine }) {
  const [d, setD] = useState([1, 9, 4, 7]);
  const [no, setNo] = useState(0);
  const turn = (i: number, by: number) => { engine.sound.dial(); setD((v) => v.map((x, k) => (k === i ? (x + by + 10) % 10 : x))); };
  return (
    <aside className="of-side of-lock">
      <h2>Four digits</h2>
      <div className={`of-wheels ${no ? "is-no" : ""}`} key={no}>
        {d.map((v, i) => (
          <div key={i} role="spinbutton" tabIndex={0} aria-label={`Digit ${i + 1}`} aria-valuenow={v} aria-valuemin={0} aria-valuemax={9}
            onKeyDown={(e) => { if (e.key === "ArrowUp") { e.preventDefault(); turn(i, 1); } else if (e.key === "ArrowDown") { e.preventDefault(); turn(i, -1); } else if (/^\d$/.test(e.key)) { engine.sound.dial(); setD((q) => q.map((x, k) => (k === i ? Number(e.key) : x))); (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus(); } else if (e.key === "Enter" && !engine.tryCode(d.join(""))) setNo((n) => n + 1); }}
            onWheel={(e) => turn(i, e.deltaY > 0 ? 1 : -1)}>
            <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => turn(i, 1)}><svg viewBox="0 0 20 10"><path d="M2 9 10 2l8 7" /></svg></button>
            <b>{v}</b>
            <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => turn(i, -1)}><svg viewBox="0 0 20 10"><path d="M2 1l8 7 8-7" /></svg></button>
          </div>
        ))}
      </div>
      <div className="of-acts"><button type="button" onClick={() => { if (!engine.tryCode(d.join(""))) setNo((n) => n + 1); }}>Pull</button></div>
      <p role="status">{no === 0 ? "I don't remember locking this one." : no < 3 ? "It doesn't budge." : "There's a year all over this room. The corkboard starts with it."}</p>
    </aside>
  );
}

function Letter() {
  return (
    <Sheet label="A letter" className="of-file">
      <div className="of-page of-letter">
        {letter.map((l) => <p key={l.slice(0, 20)}>{l}</p>)}
        <p className="of-pen of-sign">André</p>
        <footer><a href={letterMail}>Write back</a></footer>
      </div>
    </Sheet>
  );
}

function Notebook({ found }: { found: string[] }) {
  const all = found.length === discoveries.length;
  return (
    <Sheet label="Field notebook" className="of-note">
      <div className="of-lines">
        <h2>Field notes</h2>
        <p>{all ? "That's everything. Go outside for a bit." : `${found.length} of ${discoveries.length} accounted for.`}</p>
        <ol>{discoveries.map((d) => { const y = found.includes(d.id); return <li key={d.id} className={y ? "is-found" : ""}>{y ? <><b>{d.title}</b><svg viewBox="0 0 24 20" aria-label="found"><path d="M2 11l7 7L22 2" /></svg></> : d.hint}</li>; })}</ol>
        {found.length > 0 && <button type="button" onClick={() => store.forget()}>Tear the page out and start again</button>}
      </div>
    </Sheet>
  );
}

/** Phones need a real input before they'll show a keyboard. */
function TouchKeys({ engine }: { engine: Engine }) {
  const [v, setV] = useState("");
  return (
    <form className="of-keys" onSubmit={(e) => { e.preventDefault(); engine.term.type(v); engine.term.key({ key: "Enter" }); setV(""); }}>
      <label htmlFor="of-cmd">Type a command</label>
      <input id="of-cmd" value={v} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="send" onChange={(e) => { setV(e.target.value); engine.term.type(e.target.value); engine.sound.pcKey(); }} />
      <button type="submit">Return</button>
      <div>{["help", "ls -a", "cases", "whoami"].map((c) => <button type="button" key={c} onClick={() => { engine.term.type(c); engine.term.key({ key: "Enter" }); }}>{c}</button>)}</div>
    </form>
  );
}
