import { z } from "zod";
import { createDayOut, createLeave } from "@/server/camu/client";
import { camuSession } from "@/server/camu/route";

const s = (max: number) => z.string().max(max).default("");
const Body = z.object({ kind: z.string().max(10).optional(), day: s(10), fromDay: s(10), toDay: s(10), from: s(5), to: s(5), reason: s(500), fileName: s(200), attId: s(64), atchId: s(64) });

/** Makes an outpass: a day out, or a leave of one or more days. */
export const POST = camuSession("outpass", { body: Body, perHour: 20 }, (session, { body: b }) =>
  b.kind === "leave"
    ? createLeave(session, { fromDay: b.fromDay, from: b.from, toDay: b.toDay, to: b.to, reason: b.reason, fileName: b.fileName, attId: b.attId, atchId: b.atchId })
    : createDayOut(session, { day: b.day, from: b.from, to: b.to, reason: b.reason }),
);
