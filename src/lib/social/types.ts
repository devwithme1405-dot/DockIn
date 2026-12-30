import type { Priority, ShareFile, TaskKind } from "@/lib/types";

// ---------------------------------------------------------------------------
// Sharing an assignment
// ---------------------------------------------------------------------------

export interface ShareDraft {
  title: string;
  notes: string;
  kind: TaskKind;
  subjectName: string | null;
  dueDate: string | null;
  dueTime: string | null;
  room: string;
  priority: Priority;
  file?: ShareFile | null;
  lms?: { module: string; instance: number } | null;
}

/**
 * Handed in on the LMS.
 *
 * Marking it submitted also marks it done: nobody submits an assignment they
 * have not finished, and making someone tick two boxes for one fact is how a
 * tracker ends up out of step with the truth.
 */
export interface RawReaction {
  share_id: string;
  user_id: string;
  emoji: string;
}
