"use client";

import { useEffect, useMemo } from "react";
import { Avatar, cx } from "@/components/ui";
import { snapUi, useSnaps, waiting } from "@/lib/campus/snaps";
import { openMap } from "@/lib/campus/map/open";
import { pullMap, useMap } from "@/lib/campus/map/people";
import { useChatMe } from "@/lib/chat";
import { FRIENDS } from "@/lib/features";
import { useFriends } from "@/lib/hooks";
import { goTab } from "@/lib/tabs";
import { useFlags } from "@/lib/telemetry";
import type { Task } from "@/lib/types";
import { Pic3D } from "./View";

/** The four things opened most, each with its own news on it. */
export function Shortcuts({ tasks, today, passReady, onPass }: { tasks: Task[]; today: string; passReady: boolean; onPass: () => void }) {
  const me = useChatMe();
  const friends = useFriends();
  const snaps = useSnaps();
  const { rows } = useMap();
  const { map } = useFlags();
  useEffect(() => {
    if (me && FRIENDS) void pullMap(me, 300_000);
  }, [me]);
  const names = useMemo(() => new Map((friends ?? []).map((f) => [f.id, f])), [friends]);
  const here = rows.filter((r) => (r.place || r.x !== null) && names.has(r.user_id));
  const fresh = me ? waiting(snaps, me) : [];
  const from = [...new Set(fresh.map((s) => s.sender))].map((id) => names.get(id)).filter((f) => !!f);
  const news = [...new Set(snaps.stories.filter((s) => !s.seen && s.sender !== me).map((s) => s.sender))].map((id) => names.get(id)).filter((f) => !!f);
  const late = tasks.filter((x) => x.dueDate && x.dueDate < today).length;
  const due = tasks.filter((x) => x.dueDate === today).length;
  const todo = !tasks.length ? "All done" : late ? `${late} overdue` : due ? `${due} due today` : `${tasks.length} to do`;
  const can = FRIENDS && !!me && snaps.problem !== "setup";
  return (
    <div className="cd-short grid grid-cols-2 gap-2.5 px-5">
      {FRIENDS && map && (
        <button type="button" className="cp-tile cp-tile-map row-span-2" onClick={() => openMap()}>
          {here.length > 0 && (
            <span className="flex -space-x-2.5 self-start" aria-hidden>
              {here.slice(0, 4).map((r) => {
                const f = names.get(r.user_id)!;
                return (
                  <span key={f.id} className="rounded-full border-[2.5px] border-white">
                    <Avatar name={f.name} avatar={f.avatar} size={32} />
                  </span>
                );
              })}
            </span>
          )}
          <span className="mt-auto">
            <b>Campus map</b>
            <small>{here.length ? `${here.length} ${here.length === 1 ? "friend" : "friends"} on campus` : "Find any block or friend"}</small>
          </span>
        </button>
      )}
      <button type="button" className="cp-tile cp-tile-pass sn-cap" onClick={onPass}>
        <Pic3D pic="pass" size={58} />
        <span>
          <b>Mess QR</b>
          <small>{passReady ? "Tap to show" : "Add your pass"}</small>
        </span>
      </button>
      <button type="button" className="cp-tile cp-tile-todo" onClick={() => goTab("/tasks")}>
        <Pic3D pic="todo" size={58} />
        <span>
          <b>To-dos</b>
          <small className={cx(late > 0 && "cp-late")}>{todo}</small>
        </span>
      </button>
      {can && (
        <button type="button" className="cp-tile cp-tile-snap col-span-2" onClick={() => (fresh.length ? snapUi({ kind: "view", ids: fresh.map((s) => s.id) }) : snapUi({ kind: "camera" }))}>
          <Pic3D pic="camera" size={62} />
          <span className="flex-1">
            <b>{fresh.length ? (fresh.length === 1 ? "New snap" : `${fresh.length} new snaps`) : snaps.sending.length ? (snaps.sending[0].stuck ? "Waiting for the network" : "Sending your snap") : "Take a snap"}</b>
            <small>{fresh.length ? (from.length === 1 ? `From ${from[0].name.split(" ")[0]}, opens once` : from.length ? `From ${from[0].name.split(" ")[0]} and ${from.length - 1} more` : "Tap to open, once") : news.length ? `New story from ${news[0].name.split(" ")[0]}${news.length > 1 ? ` and ${news.length - 1} more` : ""}` : "Lenses, filters, stories and streaks"}</small>
          </span>
          {from.length > 0 && (
            <span className="flex -space-x-2.5" aria-hidden>
              {from.slice(0, 3).map((f) => (
                <span key={f.id} className="rounded-full border-[2.5px] border-[#15171c]">
                  <Avatar name={f.name} avatar={f.avatar} size={36} />
                </span>
              ))}
            </span>
          )}
        </button>
      )}
    </div>
  );
}
