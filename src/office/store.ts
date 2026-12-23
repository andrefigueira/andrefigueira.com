import { useSyncExternalStore } from "react";

export type Action = { label: string; run?: () => void; href?: string };
export type Panel =
  | { type: "case"; id: string }
  | { type: "box"; id: string }
  | { type: "caption"; title: string; text: string; actions?: Action[]; key?: string }
  | { type: "typewriter" }
  | { type: "contact" }
  | { type: "lock" }
  | { type: "phone" }
  | { type: "letter" }
  | { type: "notebook" }
  | { type: "index" }
  | null;

export type Spot = { id: string; label: string };
export type State = {
  phase: "loading" | "dark" | "room" | "failed";
  progress: number;
  focus: string | null;
  panel: Panel;
  hover: string | null;
  found: string[];
  sound: boolean;
  toast: string | null;
  dialled: string;
  hasTorch: boolean;
  torch: boolean;
  spots: Spot[];
  busy: boolean;
};

const KEY = "basement-found";
const initial: State = { phase: "loading", progress: 0, focus: null, panel: null, hover: null, found: [], sound: true, toast: null, dialled: "", hasTorch: false, torch: false, spots: [], busy: false };

let state = initial;
const subs = new Set<() => void>();
let toastTimer = 0;

export const store = {
  get: () => state,
  set(p: Partial<State>) {
    state = { ...state, ...p };
    subs.forEach((f) => f());
  },
  subscribe(f: () => void) {
    subs.add(f);
    return () => { subs.delete(f); };
  },
  restore() {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
      if (Array.isArray(v)) store.set({ found: v.filter((x): x is string => typeof x === "string") });
    } catch { /* private mode: the notebook just starts empty */ }
  },
  /** Returns true the first time something is found. */
  find(id: string) {
    if (state.found.includes(id)) return false;
    const found = [...state.found, id];
    store.set({ found });
    try { localStorage.setItem(KEY, JSON.stringify(found)); } catch { /* same */ }
    return true;
  },
  forget() {
    store.set({ found: [] });
    try { localStorage.removeItem(KEY); } catch { /* same */ }
  },
  toast(t: string, ms = 3200) {
    window.clearTimeout(toastTimer);
    store.set({ toast: t });
    toastTimer = window.setTimeout(() => store.set({ toast: null }), ms);
  },
};

export function useOffice<T>(pick: (s: State) => T): T {
  return useSyncExternalStore(store.subscribe, () => pick(state), () => pick(initial));
}
