"use client";

import { Fragment, type ReactNode } from "react";

/**
 * Words as they were typed, with links that open, @mentions in colour and the
 * marks people know from WhatsApp: *bold*, _italic_, ~crossed out~, `code`.
 * `find` lights up what is being searched for.
 */
export function RichText({ text, find = "" }: { text: string; find?: string }) {
  return (
    <>
      {text.split(/(https?:\/\/[^\s]+|www\.[^\s]+|`[^`\n]+`)/).map((p, i) => {
        if (!p) return null;
        if (/^(https?:\/\/|www\.)/.test(p)) {
          // A full stop or bracket after a link is the sentence's, not the link's.
          const end = p.search(/[).,!?;:'"]+$/);
          const url = end > 0 ? p.slice(0, end) : p;
          return (
            <Fragment key={i}>
              <a href={url.startsWith("www.") ? `https://${url}` : url} target="_blank" rel="noreferrer noopener" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} className="chat-accent cv-link break-all underline underline-offset-2">
                <Lit text={url} find={find} />
              </a>
              {end > 0 && p.slice(end)}
            </Fragment>
          );
        }
        if (p.startsWith("`")) return <code key={i} className="cv-code">{p.slice(1, -1)}</code>;
        return <Fragment key={i}>{marks(p, find)}</Fragment>;
      })}
    </>
  );
}

const MARK = /(^|[\s(*_~])([*_~])(\S|\S[^\n]*?\S)\2(?=$|[\s).,!?:;*_~])/;
const TAG = { "*": "b", _: "em", "~": "s" } as const;

function marks(text: string, find: string): ReactNode {
  const m = MARK.exec(text);
  if (!m) return <Mentions text={text} find={find} />;
  const from = m.index + m[1].length;
  const Tag = TAG[m[2] as keyof typeof TAG];
  return (
    <>
      {marks(text.slice(0, from), find)}
      <Tag>{marks(m[3], find)}</Tag>
      {marks(text.slice(m.index + m[0].length), find)}
    </>
  );
}

function Mentions({ text, find }: { text: string; find: string }) {
  return text.split(/(@[\p{L}]+)/u).map((p, i) =>
    p.startsWith("@") ? (
      <b key={i} className="chat-accent font-bold">
        <Lit text={p} find={find} />
      </b>
    ) : (
      <Lit key={i} text={p} find={find} />
    ),
  );
}

function Lit({ text, find }: { text: string; find: string }) {
  const q = find.trim().toLowerCase();
  const at = q ? text.toLowerCase().indexOf(q) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark className="cv-lit">{text.slice(at, at + q.length)}</mark>
      <Lit text={text.slice(at + q.length)} find={find} />
    </>
  );
}
