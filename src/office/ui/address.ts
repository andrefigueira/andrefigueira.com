import { useEffect } from "react";
import type { Office as Engine } from "../engine/office";
import { caseById, filePath, intro } from "../content";
import { store } from "../store";

const fromPath = () => /^\/files\/([\w-]+)\/?$/.exec(location.pathname)?.[1] ?? null;
const open = () => { const p = store.get().panel; return p?.type === "case" ? p.id : null; };

/** Keeps the address bar on whichever file is open, so it can be shared, and lets Back put the file away. */
export function useAddress(engine: Engine | null, start?: string) {
  useEffect(() => {
    if (!engine) return;
    const home = document.title;
    let at: string | null = start ?? null; // the file the address names
    let pushed = false; // whether Back from here lands in the room, or leaves the site
    // the address already names the file, but it isn't in anybody's hands until the lamp is on
    let owed = !!start;
    // ?office and ?debug have to survive a reload, anything else in the address has done its job
    const keep = /[?&](office|debug)\b/.test(location.search) ? location.search : "";
    const name = (id: string | null) => { const c = id ? caseById(id) : undefined; document.title = c ? `${c.title} | ${intro.name}` : start ? `${intro.name}'s basement office` : home; };

    const sync = () => {
      const id = open();
      if (owed) { if (id !== at && !store.get().panel) return; owed = false; }
      if (id === at) return;
      const was = at;
      at = id;
      name(id);
      if (id && !was) { history.pushState(null, "", filePath(id) + keep); pushed = true; }
      else if (id) history.replaceState(null, "", filePath(id) + keep);
      else if (pushed) { pushed = false; history.back(); }
      else history.replaceState(null, "", `/${keep}`);
    };
    const travel = () => {
      const id = fromPath();
      if (id === at) return;
      at = id; pushed = !!id;
      name(id);
      if (store.get().phase !== "room" || id === open()) return;
      if (id) engine.openCase(id); else engine.back();
    };
    const un = store.subscribe(sync);
    addEventListener("popstate", travel);
    return () => { un(); removeEventListener("popstate", travel); };
  }, [engine, start]);
}
