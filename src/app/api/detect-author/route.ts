import { z } from "zod";
import { askAi, jsonIn } from "@/server/ai";
import { env } from "@/server/env";
import { endpoint, wording } from "@/server/http";

/**
 * Pulls the AUTHOR's own name and enrollment out of an assignment's text,
 * exactly as they are written in the document, so the "Edit & submit" swap
 * changes only the name and roll and nothing around them. The app's own reader
 * (suggestNames / guessRolls) takes over on any failure here.
 */
const Body = z
  .object({
    // Name and roll sit near the top; the file name often carries the name too.
    text: z.string().default("").transform((t) => t.slice(0, 4000).trim()),
    fileName: z.string().default("").transform((t) => t.slice(0, 200).trim()),
  })
  .refine((b) => b.text || b.fileName);

export const POST = endpoint({ name: "ai.author", who: "student", say: wording.code, ready: () => !!env.ai(), body: Body, limit: { times: 60, secs: 86_400 } }, async ({ body: { text, fileName } }) => {
  const sys = [
    "You are given the raw text near the top of a student's university assignment (and its file name).",
    "Find the AUTHOR / submitter: the student whose name and enrollment (roll / registration / SAP) number the document carries.",
    'Reply with ONLY a JSON object, no prose, no code fences: {"name":"<full name>","roll":"<enrollment or roll number>"}.',
    "Rules:",
    "- Copy BOTH values VERBATIM, exactly as they appear in the text — same spelling, same case, same spacing. Do NOT translate, reformat, title-case, correct, or invent anything.",
    "- name is the person's name ONLY. Never include the label ('Name', 'Submitted by', 'Student Name'), a colon or dash, the course, subject, section, branch, semester, teacher, or any title (Mr/Ms/Prof). The name may appear with no label at all — just a line that is a person's name.",
    "- The name may be written right after a label like 'Name:Sachin Kumar' or 'Submitted By - Sachin Kumar', or on its own line. Return only 'Sachin Kumar'.",
    "- roll is the enrollment/roll/registration/SAP number only (digits, or letters+digits like E23CSEU0123). No label. If there is clearly none, use an empty string.",
    "- If you cannot find a real author name in the text, return an empty string for name. Never guess a name that is not written in the document.",
  ].join("\n");
  const user = fileName ? `File name: ${fileName}\n\nDocument text:\n${text}` : text;
  const { answer } = await askAi({ messages: [{ role: "system", content: sys }, { role: "user", content: user }], temperature: 0, maxTokens: 120, json: true }, jsonIn);
  return { draft: answer };
});
