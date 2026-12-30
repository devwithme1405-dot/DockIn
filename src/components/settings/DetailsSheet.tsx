"use client";

import type { Dispatch, SetStateAction } from "react";
import type { SheetName } from "@/components/settings/choices";
import { Button, Field, Sheet, inputCls } from "@/components/ui";

interface DetailsSheetProps {
  close: () => void;
  details: { name: string; branch: string; year: string; section: string; roll: string; bio: string; } | null;
  saveDetails: () => Promise<void>;
  setDetails: Dispatch<SetStateAction<{ name: string; branch: string; year: string; section: string; roll: string; bio: string; } | null>>;
  sheet: SheetName;
}

export function DetailsSheet({ close, details, saveDetails, setDetails, sheet }: DetailsSheetProps) {
  return (
    <Sheet open={sheet === "details"} onClose={close} title="Your details">
      {details && (
        <>
          <Field label="Name">
            <input
              className={inputCls}
              value={details.name}
              onChange={(e) => setDetails({ ...details, name: e.target.value })}
              autoComplete="given-name"
              autoFocus
            />
          </Field>
          <Field label="Course or branch">
            <input
              className={inputCls}
              value={details.branch}
              onChange={(e) => setDetails({ ...details, branch: e.target.value })}
              placeholder="BTech CSE"
            />
          </Field>
          <div>
            <Field label="Year">
              <select
                className={inputCls}
                value={details.year}
                onChange={(e) => setDetails({ ...details, year: e.target.value })}
              >
                <option value="">Not set</option>
                {[1, 2, 3, 4, 5].map((y) => (
                  <option key={y} value={y}>
                    Year {y}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Enrolment number">
            <input
              className={inputCls}
              value={details.roll}
              onChange={(e) => setDetails({ ...details, roll: e.target.value })}
              placeholder="E23CSEU0155"
              maxLength={30}
            />
            <span className="mt-1.5 block text-[12.5px] text-muted">
              Used to put your own name and roll on assignment files.
            </span>
          </Field>
          <Field label="About you">
            <input
              className={inputCls}
              value={details.bio}
              onChange={(e) => setDetails({ ...details, bio: e.target.value })}
              placeholder="Second year, runs on chai"
              maxLength={120}
            />
          </Field>
          <Button className="w-full" onClick={saveDetails} disabled={!details.name.trim()}>
            Save
          </Button>
        </>
      )}
    </Sheet>
  );
}
