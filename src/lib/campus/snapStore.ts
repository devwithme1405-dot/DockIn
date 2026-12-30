import Dexie, { type Table } from "dexie";

/**
 * What snaps keep on this phone, apart from everything else: photos still on
 * their way out, and locked ones fetched ahead (unreadable without the key the
 * server gives on opening). A database of its own, so the everyday app's never
 * has to change for it.
 */
export interface OutSnap {
  id: string;
  me: string;
  /** The finished photo. Gone from here the moment it has been sent. */
  photo: Blob;
  /** Locked once and kept so: every try sends the very same bytes, whichever one got through. */
  locked?: { data: Blob; key: string };
  to: string[];
  story: boolean;
  secs: number;
  at: number;
}
class SnapDB extends Dexie {
  out!: Table<OutSnap, string>;
  locked!: Table<{ path: string; data: ArrayBuffer; at: number }, string>;
  constructor() {
    super("dockin-snaps");
    this.version(1).stores({ out: "id, at", locked: "path, at" });
  }
}
export const store = new SnapDB();

// ---------- the lock ----------

const TYPES = ["image/webp", "image/jpeg"];
const b64 = (a: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(a)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Locks a photo with a key made for it alone. */
export async function lock(photo: Blob): Promise<{ data: Blob; key: string }> {
  const k = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, await photo.arrayBuffer());
  return { data: new Blob([Uint8Array.of(Math.max(0, TYPES.indexOf(photo.type))), iv, body], { type: "application/octet-stream" }), key: b64(await crypto.subtle.exportKey("raw", k)) };
}
export async function unlock(data: ArrayBuffer, key: string): Promise<Blob> {
  const k = await crypto.subtle.importKey("raw", unb64(key), "AES-GCM", false, ["decrypt"]);
  const all = new Uint8Array(data);
  const body = await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(1, 13) }, k, all.slice(13));
  return new Blob([body], { type: TYPES[all[0]] ?? TYPES[0] });
}
