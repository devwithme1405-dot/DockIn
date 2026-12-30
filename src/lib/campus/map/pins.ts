import type { CampusMap } from "./engine";
import { mx, mz, placeById, PLACES, type Kind, type Place } from "./places";

/**
 * Names and faces over the map. Plain elements moved with transform: React
 * would be far too slow at sixty frames a second.
 */

export interface Face {
  id: string;
  /** Shown under the face when it is alone. */
  name: string;
  /** A trusted drawing (headArt) or null for a photo, an emoji or initials. */
  art: string | null;
  photo?: string;
  /** What stands in for a picture. */
  letter?: string;
  tint: string;
  place?: string;
  /** A live position, plan units. */
  at?: [number, number];
  me?: boolean;
}

export const KIND_COLOR: Record<Kind, string> = { study: "#d4571f", food: "#c8372c", sport: "#1f7a54", hostel: "#a86a00", gate: "#33404f", spot: "#17706c", service: "#46586b", site: "#8f5600" };
/** 16 by 16, white strokes. */
export const KIND_ICON: Record<Kind, string> = {
  study: `<path d="M8 4.200C6.300 3 4.200 2.800 2.300 3.200v9c1.900-.4 4-.2 5.700 1 1.700-1.200 3.800-1.400 5.700-1v-9C11.800 2.800 9.700 3 8 4.200zM8 4.200v9"/>`,
  food: `<path d="M4 2v4a1.800 1.800 0 0 0 3.600 0V2M5.800 2v12M11.500 14V2c-2 .8-2.700 3-2.500 6h2.500"/>`,
  sport: `<circle cx="8" cy="8" r="5.800"/><path d="M2.300 7c3 .8 5.500-.6 6-4.800M13.700 9c-3-.8-5.500.6-6 4.800"/>`,
  hostel: `<path d="M2 13V4M2 11h12v2M14 11V9a2 2 0 0 0-2-2H7v4M4.600 7.400h.01"/>`,
  gate: `<path d="M3 14V4.500a5 5 0 0 1 10 0V14M3 8h10M6.300 8v6M9.700 8v6"/>`,
  spot: `<path d="M8 14V9M8 10.500c-3 0-4.600-1.700-4.600-3.800S5.300 2 8 2s4.600 2.600 4.600 4.700S11 10.500 8 10.500z"/>`,
  service: `<circle cx="8" cy="8" r="2.600"/><path d="M8 2v2M8 12v2M2 8h2M12 8h2M3.800 3.800l1.400 1.400M10.800 10.800l1.400 1.400M3.800 12.200l1.400-1.400M10.800 5.200l1.400-1.400"/>`,
  site: `<path d="M2.500 13.500h11M4.500 13.500 7 3h2l2.500 10.500M5.900 7.500h4.200M5.200 10.500h5.600"/>`,
};
export const icon = (k: Kind, size = 14) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${KIND_ICON[k]}</svg>`;

interface Item {
  el: HTMLElement;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  /** Lower goes first. */
  order: number;
  rank: number;
  on: boolean;
  kind?: Kind;
  p?: Place;
  /** Faces stand on their point; names sit on it. */
  face: boolean;
}

export class Pins {
  private names = new Map<string, Item>();
  private faces = new Map<string, Item>();
  private roads: Item[] = [];
  private only: Kind | null = null;
  private picked: string | null = null;
  private count = 0;
  /** Pixels at the top and bottom covered by the screen's own bars. */
  inset = { top: 0, bottom: 0 };

  constructor(
    private layer: HTMLElement,
    private onPlace: (p: Place) => void,
    private onFaces: (ids: string[]) => void,
  ) {
    for (const p of PLACES) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "cm-name";
      el.style.setProperty("--k", KIND_COLOR[p.kind]);
      el.innerHTML = `<i>${icon(p.kind)}</i>`;
      const t = document.createElement("span");
      t.textContent = p.name;
      el.append(t);
      el.onclick = () => this.onPlace(p);
      const item = this.add(el, mx(p.at[0]), p.up, mz(p.at[1]), p.rank * 10 + (p.kind === "spot" ? 5 : 0), p.rank, false, p.kind);
      item.p = p;
      this.names.set(p.id, item);
    }
    for (const [text, x, z] of [
      ["Mahendra Bhati Road", -361, -120],
      ["Mahendra Bhati Road", -361, 380],
      ["Dabra Main Road", 60, -470],
      ["Kirpali Marg", 150, 541],
    ] as [string, number, number][]) {
      const el = document.createElement("span");
      el.className = "cm-road";
      el.textContent = text;
      this.roads.push(this.add(el, x, 0, z, 90, 1, false));
    }
    // Put in together and measured together: one layout, not one for each name.
    this.layer.append(...[...this.names.values(), ...this.roads].map((i) => i.el));
    this.remeasure();
  }

  private add(el: HTMLElement, x: number, y: number, z: number, order: number, rank: number, face: boolean, kind?: Kind): Item {
    return { el, x, y, z, w: 0, h: 0, order, rank, on: false, kind, face };
  }

  /** People, gathered by place. A live position gets a pin of its own. */
  setFaces(list: Face[]) {
    const groups = new Map<string, Face[]>();
    for (const f of list) {
      const key = f.at ? `live:${f.id}` : f.place && placeById.has(f.place) ? f.place : null;
      if (key) groups.set(key, [...(groups.get(key) ?? []), f]);
    }
    for (const [k, i] of this.faces) if (!groups.has(k)) {
      i.el.remove();
      this.faces.delete(k);
    }
    for (const [key, all] of groups) {
      const p = placeById.get(key);
      const at = all[0].at ?? p!.at;
      const sig = all.map((f) => f.id + f.tint + (f.photo ?? f.letter ?? "") + (f.art ?? "")).join("|");
      const old = this.faces.get(key);
      if (old && old.el.dataset.sig === sig) {
        [old.x, old.z] = [mx(at[0]), mz(at[1])];
        continue;
      }
      old?.el.remove();
      const el = document.createElement("button");
      el.type = "button";
      el.className = `cm-face${all[0].at ? " live" : ""}${all.some((f) => f.me) ? " me" : ""}`;
      el.dataset.sig = sig;
      el.setAttribute("aria-label", `${all.map((f) => f.name).join(", ")}${p ? ` at ${p.name}` : ""}`);
      const shown = [...all].sort((a, b) => Number(!!b.me) - Number(!!a.me)).slice(0, 3);
      for (const f of shown) {
        const h = document.createElement("b");
        h.style.background = f.tint;
        if (f.art) h.innerHTML = `<svg viewBox="-17 -20 34 34" aria-hidden="true">${f.art}</svg>`;
        else if (f.photo) {
          const img = new Image();
          img.src = f.photo;
          img.alt = "";
          h.append(img);
        } else h.textContent = f.letter ?? f.name.slice(0, 1).toUpperCase();
        el.append(h);
      }
      if (all.length > shown.length) {
        const more = document.createElement("em");
        more.textContent = `+${all.length - shown.length}`;
        el.append(more);
      }
      el.onclick = () => this.onFaces(all.map((f) => f.id));
      this.layer.append(el);
      this.faces.set(key, this.add(el, mx(at[0]), all[0].at ? 3 : p!.up, mz(at[1]), all.some((f) => f.me) ? 0 : 1, 0, true));
    }
    for (const i of this.faces.values()) if (!i.w) [i.w, i.h] = [i.el.offsetWidth, i.el.offsetHeight];
    this.count = 0;
  }
  moveFace(id: string, at: [number, number]) {
    const i = this.faces.get(`live:${id}`);
    if (i) [i.x, i.z] = [mx(at[0]), mz(at[1])];
  }

  filter(k: Kind | null) {
    this.only = k;
    this.count = 0;
  }
  pick(id: string | null) {
    this.picked = id;
    this.count = 0;
    for (const [k, i] of this.names) i.el.classList.toggle("picked", k === id);
  }
  /** Sizes change once the font arrives. */
  remeasure() {
    for (const i of [...this.names.values(), ...this.roads]) [i.w, i.h] = [i.el.offsetWidth, i.el.offsetHeight];
    this.count = 0;
  }

  frame(m: CampusMap) {
    const check = this.count++ % 8 === 0;
    const all: { i: Item; x: number; y: number; id?: string }[] = [];
    const put = (i: Item, dy: number, id?: string) => {
      const q = m.project(i.x, i.y, i.z);
      if (!q) return this.show(i, false);
      const [x, y] = [Math.round(q.x - i.w / 2), Math.round(q.y - i.h - dy)];
      // Hidden ones are only moved when it is time to ask who may show.
      if (i.on || check) i.el.style.transform = `translate3d(${x}px,${y}px,0)`;
      all.push({ i, x, y, id });
    };
    for (const i of this.faces.values()) put(i, 4);
    for (const [id, i] of this.names) put(i, this.faces.has(id) ? -i.h - 5 : 2, id);
    for (const i of this.roads) put(i, -8);
    // Who may show is worked out a few times a second; moving is every frame.
    if (!check) return;
    const far = m.view.dist;
    const seen: [number, number, number, number][] = [];
    const rank = (a: { i: Item; id?: string }) => (a.id && a.id === this.picked ? -2 : a.id && this.faces.has(a.id) ? 2 : a.i.order) - (a.i.on ? 0.5 : 0);
    all.sort((a, b) => rank(a) - rank(b));
    for (const { i, x, y, id } of all) {
      const mine = !!id && (id === this.picked || this.faces.has(id));
      let ok = x > -i.w * 0.6 && y > this.inset.top - (i.face ? 60 : 4) && x < m.width - i.w * 0.4 && y < m.height - this.inset.bottom + 4;
      if (ok && !i.face && !mine) {
        ok = this.only ? i.kind === this.only || i.p?.second === this.only : i.rank === 1 || (i.rank === 2 && far < 620) || far < 330;
        if (i.p?.far) ok &&= far >= 560;
        // A wing has its number on the roof; the tag comes when hostels are asked for.
        else if (i.kind === "hostel" && i.p?.id !== "h") ok &&= far < 560 && this.only === "hostel";
      }
      if (ok && !i.face) ok = !seen.some(([a, b, c, d]) => x < c && x + i.w > a && y < d && y + i.h > b);
      if (ok) seen.push([x - 5, y - 2, x + i.w + 5, y + i.h + 2]);
      this.show(i, ok);
    }
  }
  private show(i: Item, on: boolean) {
    if (i.on === on) return;
    i.on = on;
    i.el.classList.toggle("on", on);
  }
}
