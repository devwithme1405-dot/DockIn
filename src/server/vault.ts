import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { env } from "./env";

/**
 * Locks what must never be readable in the database: saved MyCamu and LMS
 * passwords and sessions. AES-256-GCM with a key only the server has, so
 * neither the database alone nor the key alone is enough.
 */
function key(): Buffer | null {
  const raw = env.vaultKey();
  if (!raw) return null;
  const b = Buffer.from(raw, /^[0-9a-f]{64}$/i.test(raw) ? "hex" : "base64");
  return b.length === 32 ? b : null;
}
export const vaultReady = () => key() !== null;

/** "iv:text:tag", each base64. Throws without a key: a secret is never stored open. */
export function seal(plain: string): string {
  const k = key();
  if (!k) throw new Error("CAMU_ENC_KEY is not set on the server");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, body, c.getAuthTag()].map((b) => b.toString("base64")).join(":");
}

/** What was sealed, or null when the key or the text is not right. */
export function open(blob: string | null | undefined): string | null {
  const k = key();
  const [iv, body, tag] = (blob ?? "").split(":");
  if (!k || !iv || !body || !tag) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", k, Buffer.from(iv, "base64"), { authTagLength: 16 });
    d.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(body, "base64")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
