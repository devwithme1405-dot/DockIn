import { getSupabase } from "@/lib/supabase";

export const now = () => Date.now();

export class SocialError extends Error {}

/** Turns a Postgres error into something a student can act on. */
export function readable(message: string): string {
  if (/no_such_code/.test(message)) return "That code did not match anyone.";
  if (/thats_you/.test(message)) return "That is your own code.";
  if (/no_such_group/.test(message)) return "No group has that code.";
  if (/group_full/.test(message)) return "That group is full.";
  if (/\bblocked\b/.test(message)) return "You can't add this person.";
  if (/only_owner_adds/.test(message)) return "Only the group admin can add people.";
  if (/add_group_members/.test(message) && /does not exist|schema cache/i.test(message)) {
    return "Adding people needs a server update (migration 0019).";
  }
  if (/(friends_of|request_friend)/.test(message) && /does not exist|schema cache/i.test(message)) {
    return "This needs a server update (migration 0023).";
  }
  if (/not_reachable/.test(message)) return "You can only add friends of your friends from here.";
  if (/no_such_user/.test(message)) return "That person isn't on DockIn any more.";
  if (/slow_down/.test(message)) return "Too many wrong codes — wait a few minutes and try again.";
  if (/too_many_groups/.test(message)) return "You are in too many groups already.";
  if (/cannot use DockIn/.test(message)) return "This account cannot use DockIn.";
  if (/Failed to fetch|NetworkError/i.test(message)) return "No internet right now.";
  if (/relation .* does not exist|function .* does not exist|schema cache/i.test(message)) {
    return "Friends are not set up on the server yet.";
  }
  return message;
}

export function client() {
  const sb = getSupabase();
  if (!sb) throw new SocialError("Cloud sync is not set up.");
  return sb;
}

export async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await client().rpc(name, args);
  if (error) throw new SocialError(readable(error.message));
  return data as T;
}
