/**
 * Chat: one-to-one with a friend, or a whole group.
 *
 * Messages live in Supabase (table `messages`, guarded by RLS) and are mirrored
 * into the phone's own database, so a chat opens instantly and reads offline.
 *
 *   types      what a message, a poll, a file is; how a chat is named
 *   me         who is signed in
 *   store      the server's rows, kept on the phone
 *   incoming   a task a friend sends lands in Tasks, once
 *   pull       catching up, and the live channel
 *   outbox     sending, and trying again
 *   actions    edit, unsend, vote, react, forward
 *   marks      read, delivered, pinned, muted
 *   files      documents in a chat
 *   media      photos and voice messages
 *   drafts     typed and not sent yet
 *   hooks      what the screens read
 */
export { type ThreadId, type ChatMessage, type ChatTask, type ChatPoll, type ChatFile, type PollVote, type ChatRead, type ChatPerson, groupThread, directThread, otherIn, isPhoto, isVoice } from "./types";
export { chatMe, useChatMe } from "./me";
export { pullChat, listenChat, clearChat } from "./pull";
export { sendMessage, flushOutbox, retryMessage } from "./outbox";
export { sendTaskTo, editMessage, hideMessage, clearThreadForMe, forwardMessage, unsendMessage, votePoll, reactMessage } from "./actions";
export { useSeenBy, useDeliveredTo, markRead, markUnread, setThreadPref } from "./marks";
export { CHAT_FILE_TYPES, uploadChatFile, useFileCached, downloadChatFile } from "./files";
export { type Photo, readPhoto, sendPhoto, type Voice, type Recording, sendVoice, record, canRecord, MAX_SECS } from "./media";
export { draftOf, setDraft, useDrafts } from "./drafts";
export { useReactionsFor, usePollVotes, useThread, type ThreadSummary, useThreads, useUnreadChats, usePeople } from "./hooks";
