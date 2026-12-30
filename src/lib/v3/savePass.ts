import { toDateStr } from "@/lib/dates";
import { DAYOUT_END, needsProof, PASS_START, type PassDraft } from "@/lib/outpass";
import { newId, type PassRecord, v3db } from "@/lib/v3/store";

/** A day out is one day, back by 7 PM; a leave never ends before it starts. */
export function tidyPass(d: PassDraft): PassDraft {
  const p = { ...d };
  if (p.kind === "dayout") {
    p.toDate = p.fromDate;
    if (!p.toTime || p.toTime > DAYOUT_END) p.toTime = DAYOUT_END;
  } else {
    if (p.toDate < p.fromDate) p.toDate = p.fromDate;
    if (p.toTime > DAYOUT_END) p.toTime = DAYOUT_END;
  }
  if (!p.reason || p.reason === ".") p.reason = p.kind === "dayout" ? "Personal work" : "Going home";
  return p;
}

/** Why an outpass can't be saved as it is, or null. */
export function passProblem(p: PassDraft, hasProof: boolean, now = new Date()): string | null {
  const today = toDateStr(now);
  if (p.fromDate < today) return "The start date has already gone.";
  if (p.toDate < p.fromDate || (p.toDate === p.fromDate && p.toTime <= p.fromTime)) return "It ends before it starts.";
  if (p.toTime > DAYOUT_END) return "A pass has to end by 7:00 pm — MyCamu won't take later.";
  if (p.fromTime < PASS_START) return "A pass can start from 6:00 am.";
  if (p.kind === "dayout" && p.fromDate !== p.toDate) return "A day out is for one day — use a leave for more.";
  const nowHm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  if (p.toDate === today && p.toTime <= nowHm) return "That time has already gone today.";
  if (needsProof(p) && !hasProof) return "A leave needs the parent-approval mail screenshot.";
  return null;
}

export async function savePass(draft: PassDraft, proof: Blob | undefined, via: PassRecord["via"]): Promise<string> {
  const now = Date.now();
  const rec: PassRecord = {
    ...tidyPass(draft),
    id: newId(),
    createdAt: now,
    updatedAt: now,
    status: "saved",
    via,
    proof,
    proofName: proof ? "mail-screenshot" : undefined,
  };
  await v3db.passes.put(rec);
  return rec.id;
}
