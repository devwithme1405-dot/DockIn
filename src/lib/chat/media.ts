"use client";

import { threadFolder } from "@/lib/chat/files";
import { ensureMe, myId } from "@/lib/chat/me";
import { sendMessage } from "@/lib/chat/outbox";
import type { ChatFile, ThreadId } from "@/lib/chat/types";
import { db } from "@/lib/db";

/**
 * Photos and voice messages. Both are made small on the phone, kept there, and
 * shown in the chat at once; the outbox sends the file and then the message, so
 * a weak line never loses one.
 */

/** The longer side of a photo that is sent: sharp on any phone, about 200 KB. */
const SIDE = 1600;
const TINY = 20;

export interface Photo {
  blob: Blob;
  w: number;
  h: number;
  tiny: string;
}

function paint(from: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("This phone could not open that photo.");
  // A see-through picture would turn black as a JPEG.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(from, 0, 0, c.width, c.height);
  return c;
}

/** Reads a picture, turned the right way up, makes it small, and leaves where it was taken behind. */
export async function readPhoto(file: Blob): Promise<Photo> {
  let pic: ImageBitmap;
  try {
    pic = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("This phone could not open that photo.");
  }
  const k = Math.min(1, SIDE / Math.max(pic.width, pic.height));
  const [w, h] = [Math.round(pic.width * k), Math.round(pic.height * k)];
  const full = paint(pic, w, h);
  const t = Math.min(1, TINY / Math.max(w, h));
  const tiny = paint(full, w * t, h * t).toDataURL("image/jpeg", 0.5);
  pic.close();
  const blob = await new Promise<Blob | null>((ok) => full.toBlob(ok, "image/jpeg", 0.78));
  if (!blob) throw new Error("This phone could not open that photo.");
  return { blob, w, h, tiny };
}

/** Puts a file in the chat now; it travels when the line lets it. */
async function sendFile(thread: ThreadId, blob: Blob, name: string, extra: Partial<ChatFile>, body = "", replyTo?: string | null): Promise<void> {
  if (!(await ensureMe()) || !myId) throw new Error("Sign in to chat.");
  const path = `${threadFolder(thread)}/${crypto.randomUUID()}/${name}`;
  await db.fileCache.put({ path, blob, at: Date.now() });
  await sendMessage(thread, body, { file: { name, size: blob.size, type: blob.type.split(";")[0], path, ...extra }, upload: true, replyTo });
}

export const sendPhoto = (thread: ThreadId, { blob, w, h, tiny }: Photo, caption = "", replyTo?: string | null) => sendFile(thread, blob, "photo.jpg", { w, h, tiny }, caption, replyTo);

export const sendVoice = (thread: ThreadId, { blob, secs, wave }: Voice, replyTo?: string | null) => sendFile(thread, blob, blob.type.includes("mp4") ? "voice.m4a" : "voice.webm", { secs, wave }, "", replyTo);

// ------------------------------------------------------------------ recording

export interface Voice {
  blob: Blob;
  secs: number;
  wave: number[];
}
export interface Recording {
  /** How loud it is now, 0 to 99. */
  level: () => number;
  stop: () => Promise<Voice | null>;
  cancel: () => void;
}
/** What nearly every phone plays first, then what Chrome always makes. */
const KINDS = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm"];
export const MAX_SECS = 5 * 60;
const BARS = 44;

export const canRecord = () => typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

/** The peaks of a recording as `n` bars, the loudest one full height. */
export function barsOf(levels: number[], n = BARS): number[] {
  if (!levels.length) return Array.from({ length: n }, () => 4);
  const top = Math.max(12, ...levels);
  return Array.from({ length: n }, (_, i) => {
    const from = Math.floor((i * levels.length) / n);
    const part = levels.slice(from, Math.max(from + 1, Math.floor(((i + 1) * levels.length) / n)));
    return Math.max(4, Math.min(99, Math.round((Math.max(...part) / top) * 99)));
  });
}

/** Starts listening. Throws in words a student can act on. */
export async function record(): Promise<Recording> {
  let mic: MediaStream;
  try {
    mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
  } catch (e) {
    throw new Error(e instanceof DOMException && e.name === "NotFoundError" ? "No microphone was found." : "DockIn may not use the microphone. Allow it in your settings, then try again.");
  }
  const kind = KINDS.find((k) => MediaRecorder.isTypeSupported(k));
  const rec = new MediaRecorder(mic, { ...(kind ? { mimeType: kind } : {}), audioBitsPerSecond: 32_000 });
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => void (e.data.size && parts.push(e.data));
  const sound = new AudioContext();
  const ear = sound.createAnalyser();
  ear.fftSize = 512;
  sound.createMediaStreamSource(mic).connect(ear);
  const wave = new Uint8Array(ear.fftSize);
  const levels: number[] = [];
  let now = 0;
  const listen = window.setInterval(() => {
    ear.getByteTimeDomainData(wave);
    let peak = 0;
    for (const v of wave) peak = Math.max(peak, Math.abs(v - 128));
    now = Math.min(99, Math.round((peak / 90) * 99));
    levels.push(now);
  }, 80);
  const from = Date.now();
  rec.start(1000);
  const over = () => {
    window.clearInterval(listen);
    mic.getTracks().forEach((t) => t.stop());
    void sound.close().catch(() => {});
  };
  return {
    level: () => now,
    cancel: () => {
      over();
      if (rec.state !== "inactive") rec.stop();
    },
    stop: async () => {
      const secs = (Date.now() - from) / 1000;
      if (rec.state !== "inactive")
        await new Promise<void>((ok) => {
          rec.onstop = () => ok();
          rec.stop();
        });
      over();
      // A slip of the finger, not a message.
      if (secs < 0.7 || !parts.length) return null;
      return { blob: new Blob(parts, { type: (rec.mimeType || kind || "audio/webm").split(";")[0] }), secs: Math.round(secs * 10) / 10, wave: barsOf(levels) };
    },
  };
}
