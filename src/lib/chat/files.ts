"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ensureMe, myId } from "@/lib/chat/me";
import { networkish } from "@/lib/chat/outbox";
import type { ChatFile, ThreadId } from "@/lib/chat/types";
import { db } from "@/lib/db";
import { mimeOf } from "@/lib/files";
import { getSupabase } from "@/lib/supabase";

/** The storage folder of a chat: "g:…" → "g_…". Only its members can open what is in it. */
export const threadFolder = (thread: ThreadId) => thread.replace(/:/g, "_");

/**
 * A document only opens for the members of the chat whose folder it is in. So
 * forwarding one puts a copy in the other chat's folder — otherwise the people
 * there get a card they can never open ("That file is no longer there").
 */
export async function fileFor(to: ThreadId, f: ChatFile): Promise<ChatFile> {
  const folder = threadFolder(to);
  if (f.path.startsWith(`${folder}/`)) return f;
  const sb = getSupabase();
  if (!sb || !(await ensureMe()) || !myId) throw new Error("Sign in to forward files.");
  const path = `${folder}/${crypto.randomUUID()}/${f.path.split("/").pop() || f.name}`;
  // A copy on the server: nothing passes through the phone.
  let copied = false;
  for (let attempt = 0; attempt < 3 && !copied; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 1200 * attempt));
    const { error } = await sb.storage.from("chat-files").copy(f.path, path);
    copied = !error;
    if (error && !networkish(error.message)) break;
  }
  if (copied) {
    const hit = await db.fileCache.get(f.path).catch(() => undefined);
    if (hit) void db.fileCache.put({ path, blob: hit.blob, at: Date.now() }).catch(() => {});
    return { ...f, path };
  }
  // No server copy (older server rules): send the file again from this phone.
  const blob = await downloadChatFile(f);
  const sent = await uploadChatFile(to, new File([blob], f.name, { type: f.type }));
  const out: ChatFile = { ...f, ...sent, name: f.name };
  if (!sent.gz) delete out.gz;
  return out;
}

export const CHAT_FILE_TYPES =
  ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,application/pdf,text/plain";
const CHAT_MAX = 50 * 1024 * 1024;
/** Above this, files are gzipped before upload (the server takes up to 50 MB). */
const SQUEEZE_AT = 8 * 1024 * 1024;

async function squeeze(file: Blob): Promise<Blob | null> {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const out = await new Response(file.stream().pipeThrough(new CompressionStream("gzip"))).blob();
    // Already-compressed files (most PDFs, .docx/.pptx) barely shrink: not worth it.
    return out.size < file.size * 0.95 ? out : null;
  } catch {
    return null;
  }
}

async function unsqueeze(data: Blob, type: string): Promise<Blob> {
  const raw = await new Response(data.stream().pipeThrough(new DecompressionStream("gzip"))).blob();
  return new Blob([raw], { type });
}

/** Uploads a document for a chat (PDF/Word/PowerPoint/Excel/text). Big ones are compressed first. */
export async function uploadChatFile(thread: ThreadId, file: File): Promise<ChatFile> {
  const sb = getSupabase();
  if (!sb || !(await ensureMe()) || !myId) throw new Error("Sign in to send files.");
  if (!/\.(pdf|docx?|pptx?|xlsx?|txt)$/i.test(file.name)) throw new Error("Only documents: PDF, Word, PowerPoint, Excel or text.");
  const small = file.size > SQUEEZE_AT ? await squeeze(file) : null;
  const body: Blob = small ?? file;
  if (body.size > CHAT_MAX) throw new Error("That file is over 50 MB, even compressed.");
  const clean = file.name.normalize("NFKD").replace(/[^\w.\- ]+/g, "").replace(/\s+/g, " ").trim().slice(-80) || "document";
  const path = `${threadFolder(thread)}/${crypto.randomUUID()}/${clean}`;
  const contentType = mimeOf(file.name, file.type);
  // A weak line drops uploads: try again a few times before giving up.
  let error: { message: string } | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 1500 * attempt));
    ({ error } = await sb.storage.from("chat-files").upload(path, body, { contentType, upsert: false }));
    // An earlier try did get through (only its answer was lost): that's a success.
    if (error && attempt && /exists|duplicate/i.test(error.message)) error = null;
    if (!error || !networkish(error.message)) break;
  }
  if (error) {
    if (networkish(error.message)) throw new Error("The network is too weak to send this file right now — try again in a bit.");
    if (/Bucket not found/i.test(error.message)) throw new Error("Documents are not set up on the server yet.");
    if (/mime type/i.test(error.message)) throw new Error("Only documents: PDF, Word, PowerPoint, Excel or text.");
    if (/maximum allowed size|too large|413/i.test(error.message)) throw new Error("That file is too big for the server right now (limit 10 MB until the update is applied).");
    throw new Error(error.message);
  }
  void db.fileCache.put({ path, blob: file, at: Date.now() }).catch(() => {});
  return { name: clean, size: file.size, type: contentType, path, ...(small ? { gz: true } : {}) };
}

/**
 * Sends a photo or a voice message that is waiting on this phone. "refused" when
 * the server says no, null when the line did: try again later. Sent twice by a
 * lost answer is still one file.
 */
export async function uploadWaiting(f: ChatFile): Promise<"sent" | "refused" | "setup" | null> {
  const sb = getSupabase();
  const hit = await db.fileCache.get(f.path).catch(() => undefined);
  if (!sb) return null;
  if (!hit) return "refused";
  const gaveUp = new Promise<{ error: { message: string } }>((ok) => setTimeout(() => ok({ error: { message: "timeout" } }), 60_000));
  const { error } = await Promise.race([sb.storage.from("chat-files").upload(f.path, hit.blob, { contentType: f.type, upsert: false }), gaveUp]);
  if (!error || /exists|duplicate/i.test(error.message)) return "sent";
  if (/mime type/i.test(error.message)) return "setup";
  return networkish(error.message) ? null : "refused";
}

/** Keeps the newest ~120 MB of documents on the phone. */
async function trimFileCache() {
  const all = await db.fileCache.orderBy("at").reverse().toArray();
  let used = 0;
  const drop: string[] = [];
  for (const f of all) {
    used += f.blob.size;
    if (used > 120 * 1024 * 1024) drop.push(f.path);
  }
  if (drop.length) await db.fileCache.bulkDelete(drop);
}

/** True when this document is already on the phone. */
export function useFileCached(path: string | undefined): boolean {
  return useLiveQuery(async () => (path ? (await db.fileCache.where("path").equals(path).count()) > 0 : false), [path]) ?? false;
}

/** Downloads a chat document once; after that it opens from the phone, even offline. */
export async function downloadChatFile(f: ChatFile): Promise<Blob> {
  const hit = await db.fileCache.get(f.path).catch(() => undefined);
  if (hit) {
    void db.fileCache.update(f.path, { at: Date.now() }).catch(() => {});
    return hit.blob;
  }
  const sb = getSupabase();
  if (!sb) throw new Error("Offline.");
  const { data, error } = await sb.storage.from("chat-files").download(f.path);
  if (error || !data) {
    if (error && networkish(error.message)) throw new Error("The network is too weak to open this file right now — try again in a bit.");
    throw new Error("This file can't be opened here — it may have been deleted. Ask them to send it again.");
  }
  const blob = f.gz ? await unsqueeze(data, f.type) : data;
  await db.fileCache.put({ path: f.path, blob, at: Date.now() }).catch(() => {});
  void trimFileCache().catch(() => {});
  return blob;
}
