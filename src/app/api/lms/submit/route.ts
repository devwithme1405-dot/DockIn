import { LmsError, submit } from "@/server/lms/client";
import { lmsEndpoint } from "@/server/lms/route";
import { withLms } from "@/server/lms/session";

export const maxDuration = 60;

/**
 * Hand a file in to the student's OWN assignment, with their saved LMS login.
 * Multipart form: file (the document), instance (assignment id), optional cmid
 * and title (the page's course-module id and name, to find the right assignment).
 */
const MAX = 20 * 1024 * 1024;

export const POST = lmsEndpoint("submit", { perHour: 30 }, async ({ req, me }) => {
    // Refused before it is read into memory; the form's own fields need a little room on top.
    if (Number(req.headers.get("content-length") ?? 0) > MAX + 64 * 1024) throw new LmsError("That file is over 20 MB.", "lms");
    const fd = await req.formData().catch(() => null);
    if (!fd) throw new LmsError("No file was sent.", "lms");
    const file = fd.get("file");
    if (!(file instanceof Blob)) throw new LmsError("No file was sent.", "lms");
    const instance = Number(fd.get("instance") ?? 0);
    const cmid = Number(fd.get("cmid") ?? 0);
    const title = String(fd.get("title") ?? "").slice(0, 300);
    const fileName = String(fd.get("name") ?? (file as File).name ?? "submission").slice(0, 200);
    const mime = file.type || "application/octet-stream";
    if (!instance && !cmid && !title.trim()) throw new LmsError("DockIn doesn't know which assignment this is for.", "lms");

    const data = new Uint8Array(await file.arrayBuffer());
    if (data.length === 0) throw new LmsError("That file is empty.", "lms");
    if (data.length > MAX) throw new LmsError("That file is over 20 MB.", "lms");

    return withLms(me, (token) => submit(token, { assignId: instance, cmid, title, fileName, mime, data }));
});
