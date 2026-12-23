"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Office as Engine } from "../engine/office";
import { caseById, discoveries, intro } from "../content";
import { useAddress } from "./address";
import { store, useOffice } from "../store";
import { Panels } from "./Panels";

const family = (v: string) => getComputedStyle(document.body).getPropertyValue(v).trim() || "monospace";

/** `file` is the case this address is about, for somebody who followed a link straight to it. */
export function Office({ file }: { file?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [on, setOn] = useState(false);
  const s = useOffice((x) => x);

  useEffect(() => {
    const root = document.documentElement;
    if (!root.classList.contains("office")) {
      // from the plain page, "go down and have a look" means it, whatever we think of the graphics card
      const enter = document.querySelector<HTMLAnchorElement>("[data-enter]");
      const go = (ev: Event) => { ev.preventDefault(); location.href = "./?office"; };
      enter?.addEventListener("click", go);
      return () => enter?.removeEventListener("click", go);
    }
    let dead = false;
    let e: Engine | null = null;
    const plain = () => { root.classList.remove("office"); };
    void (async () => {
      setOn(true);
      store.restore();
      try {
        const fonts = { type: family("--f-type"), pen: family("--f-pen"), label: family("--f-label") };
        const [mod] = await Promise.all([
          import("../engine/office"),
          ...Object.values(fonts).map((f) => document.fonts.load(`700 20px ${f}`).catch(() => [])),
        ]);
        if (dead || !canvas.current) return;
        e = new mod.Office(canvas.current, fonts);
        e.waiting = file ?? null;
        setEngine(e);
        if (new URLSearchParams(location.search).has("debug")) Object.assign(window, { office: e, officeStore: store });
        await e.boot();
      } catch (err) {
        console.error("The office wouldn't open, showing the plain version.", err);
        if (!dead) plain();
      }
    })();
    const un = store.subscribe(() => { if (store.get().phase === "failed") plain(); });
    return () => { dead = true; un(); e?.dispose(); };
  }, [file]);
  useAddress(engine, file);

  useEffect(() => {
    const move = (e: PointerEvent) => { if (label.current) label.current.style.transform = `translate(${Math.min(e.clientX + 18, innerWidth - 190)}px, ${Math.min(e.clientY + 20, innerHeight - 40)}px)`; };
    const keys = () => { if (label.current) label.current.style.transform = "translateX(-400px)"; };
    addEventListener("pointermove", move, { passive: true });
    addEventListener("keydown", keys);
    return () => { removeEventListener("pointermove", move); removeEventListener("keydown", keys); };
  }, []);

  const toggleSound = useCallback(() => {
    const v = !store.get().sound;
    store.set({ sound: v });
    engine?.sound.setOn(v);
  }, [engine]);

  if (!on) return null;
  const room = s.phase === "room", dark = s.phase === "dark";

  return (
    <div className={`of ${s.busy ? "of-busy" : ""}`}>
      <canvas ref={canvas} className="of-canvas" aria-label="André's basement office. Everything in it is also in the list of things to look at." role="img" />

      {!room && <Dark dark={dark} progress={s.progress} file={file} onLight={() => engine?.wake()} />}

      {room && engine && (
        <>
          <header className="of-top">
            <h1><button type="button" onClick={() => engine.goSeat(0)}>André Figueira</button></h1>
            <nav aria-label="Main">
              <button type="button" onClick={() => engine.goIndex()}>Work</button>
              <button type="button" onClick={() => engine.goBoard()}>About</button>
              <button type="button" onClick={() => engine.goResearch()}>Research</button>
              <button type="button" onClick={() => engine.goContact()}>Contact</button>
            </nav>
          </header>

          <div className="of-tools">
            {s.hasTorch && <button type="button" onClick={() => engine.setTorch(!s.torch)}>{s.torch ? "Torch off" : "Torch"}</button>}
            <button type="button" onClick={() => engine.notebook()}>Notebook {s.found.length}/{discoveries.length}</button>
            <button type="button" onClick={toggleSound}>{s.sound ? "Sound off" : "Sound on"}</button>
            <a href="?plain">Plain version</a>
          </div>

          {(s.focus || s.panel?.type === "notebook") && !s.busy && <button type="button" className="of-back" onClick={() => engine.back()}>{s.panel?.type === "case" || s.panel?.type === "notebook" ? "Put it back" : "Sit back"}</button>}

          <ul className="of-list" aria-label="Things to look at">
            {s.spots.map((p) => <li key={p.id}><button type="button" onFocus={() => engine.point(p.id)} onBlur={() => engine.point(null)} onClick={() => engine.use(p.id)}>{p.label}</button></li>)}
          </ul>

          <Panels engine={engine} panel={s.panel} focus={s.focus} dialled={s.dialled} found={s.found} />
        </>
      )}

      <div ref={label} className={`of-label ${s.hover && !s.panel ? "is-on" : ""}`} aria-hidden="true">{s.hover}</div>
      <p className={`of-toast ${s.toast ? "is-on" : ""}`} role="status">{s.toast}</p>
    </div>
  );
}

const lines = ["Down the stairs.", "Past the boiler.", "Second door. The one with the light off."];

function Dark({ dark, progress, file, onLight }: { dark: boolean; progress: number; file?: string; onLight: () => void }) {
  const c = file ? caseById(file) : undefined;
  const n = Math.min(lines.length, 1 + Math.floor(progress * lines.length));
  return (
    <div className="of-dark">
      <div className="of-who">
        <h1>{intro.name}</h1>
        <p>{intro.line}</p>
      </div>
      <div className="of-dark-in">
        <p className="of-steps">{lines.slice(0, dark ? lines.length : n).map((l) => <span key={l}>{l}</span>)}{c && dark && <span className="of-asked">The {c.title} file is out for you.</span>}</p>
        {dark
          ? <button type="button" className="of-light" autoFocus onClick={onLight}>Turn the lamp on</button>
          : <p className="of-wait" role="status">Feeling for the handle, {Math.round(progress * 100)}%</p>}
        <p className="of-alt">Sounds better with sound. Or read the <a href="?plain">plain version</a>.</p>
      </div>
    </div>
  );
}
