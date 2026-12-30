"use client";

import { Ban } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { describe } from "@/components/circle/describe";
import { Avatar, Sheet } from "@/components/ui";
import type { Friend } from "@/lib/types";

interface RequestsSheetProps {
  accept: (f: Friend) => Promise<void>;
  bell: boolean;
  cancelRequest: (f: Friend) => Promise<void>;
  reject: (f: Friend) => Promise<void>;
  requests: Friend[];
  sent: Friend[];
  setBell: Dispatch<SetStateAction<boolean>>;
  setBlocking: Dispatch<SetStateAction<Friend | null>>;
}

export function RequestsSheet({ accept, bell, cancelRequest, reject, requests, sent, setBell, setBlocking }: RequestsSheetProps) {
  return (
    <Sheet open={bell} onClose={() => setBell(false)} title="Friend requests">
      {requests.length === 0 && sent.length === 0 ? (
        <p className="py-8 text-center text-[14px] text-muted">No requests right now.</p>
      ) : (
        <div className="space-y-5 pb-2">
          {requests.length > 0 && (
            <section>
              <p className="mb-2 text-[13px] font-bold text-muted">Received · {requests.length}</p>
              <ul className="space-y-2">
                {requests.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 rounded-2xl bg-card p-3 shadow-sm">
                    <Avatar name={f.name} avatar={f.avatar} size={46} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-bold">{f.name}</p>
                      <p className="truncate text-[12.5px] text-muted">{describe(f) || "Wants to be friends"}</p>
                      <div className="mt-2 flex gap-2">
                        <button onClick={() => void accept(f)} className="btn-leather h-9 flex-1 rounded-xl text-[13.5px]">
                          Accept
                        </button>
                        <button onClick={() => void reject(f)} className="btn-paper h-9 flex-1 rounded-xl text-[13.5px] font-bold">
                          Reject
                        </button>
                        <button onClick={() => setBlocking(f)} aria-label={`Block ${f.name}`} className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted">
                          <Ban size={16} />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {sent.length > 0 && (
            <section>
              <p className="mb-2 text-[13px] font-bold text-muted">Sent · {sent.length}</p>
              <ul className="space-y-2">
                {sent.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 rounded-2xl bg-card p-3 shadow-sm">
                    <Avatar name={f.name} avatar={f.avatar} size={40} />
                    <p className="min-w-0 flex-1 truncate text-[15px] font-semibold">{f.name}</p>
                    <button onClick={() => void cancelRequest(f)} className="btn-paper h-9 rounded-full px-3.5 text-[13px] font-bold">
                      Cancel
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Sheet>
  );
}
