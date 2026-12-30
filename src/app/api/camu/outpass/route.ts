import { z } from "zod";
import { createDayOut, createLeave } from "@/server/camu/client";
import { camuSession } from "@/server/camu/route";

/** Checked again and sent to MyCamu four times at most, a second apart. */
export const maxDuration = 60;

const s = (max: number) => z.string().max(max).default("");
/** Vercel takes 4.5 MB in one request; the phone shrinks a screenshot far below that. */
const MAX_BYTES = 4 * 1024 * 1024;
const Body = z.object({ kind: s(10), day: s(10), fromDay: s(10), toDay: s(10), from: s(5), to: s(5), reason: s(500), fileName: s(200), fileType: z.string().regex(/^image\/(jpeg|png|webp)$/).default("image/jpeg"), file: s(MAX_BYTES) });

/** Makes an outpass: a day out, or a leave with its mail screenshot (`file`, base64). Answers what MyCamu's own list then says. */
export const POST = camuSession("outpass", { body: Body, maxBytes: MAX_BYTES, perHour: 20 }, (session, { body: b }) =>
  b.kind === "leave"
    ? createLeave(session, { fromDay: b.fromDay, from: b.from, toDay: b.toDay, to: b.to, reason: b.reason, file: { name: b.fileName, type: b.fileType, data: new Uint8Array(Buffer.from(b.file, "base64")) } })
    : createDayOut(session, { day: b.day, from: b.from, to: b.to, reason: b.reason }),
);
