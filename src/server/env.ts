import { projectOrigin } from "@/lib/supabase";

/**
 * Every secret and setting the server reads, in one place. A route asks for
 * what it needs; one that is not set makes that feature answer "not set up"
 * (503) and leaves everything else alone. Nothing here ever reaches a phone.
 */
const read = (name: string) => process.env[name]?.trim() || null;

export const env = {
  supabaseUrl: () => projectOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL) ?? null,
  anonKey: () => process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || null,
  /** Goes around every table rule: only for work the caller was already allowed. */
  serviceKey: () => read("SUPABASE_SERVICE_ROLE_KEY"),
  /** 32 bytes, base64 or hex: locks saved MyCamu and LMS sign-ins. */
  vaultKey: () => read("CAMU_ENC_KEY"),
  firebaseAccount: () => read("FIREBASE_SERVICE_ACCOUNT"),
  releaseKey: () => read("RELEASE_PUSH_KEY"),
  ai: () => {
    const key = read("ASSISTANT_API_KEY");
    const model = read("ASSISTANT_MODEL");
    if (!key || !model) return null;
    const more = (read("ASSISTANT_FALLBACK_MODELS") ?? "").split(",").map((m) => m.trim());
    return {
      key,
      models: [model, ...more].filter(Boolean),
      base: (read("ASSISTANT_BASE_URL") ?? "https://openrouter.ai/api/v1").replace(/\/$/, ""),
    };
  },
  vapid: () => {
    const publicKey = read("VAPID_PUBLIC_KEY") ?? process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
    const privateKey = read("VAPID_PRIVATE_KEY");
    return publicKey && privateKey ? { publicKey, privateKey, subject: read("VAPID_SUBJECT") ?? "mailto:dockin@dockin.app" } : null;
  },
};
