/**
 * Friends, groups and shared work: the parts of DockIn other students see.
 *
 *   rpc       talking to the server, and its refusals in plain words
 *   profile   my own card, as friends see it
 *   friends   codes, requests, blocks
 *   groups    groups and who is in them
 *   files     an assignment's document in storage
 *   shares    work sent to a friend or a group
 *   pull      the phone's copy of all of it
 */
export { SocialError } from "./rpc";
export { ensureProfile, publishProfile, setShareAttendance } from "./profile";
export { type CodePreview, cleanCode, peekCode, addFriend, type FriendOfFriend, friendsOf, requestFriend, acceptFriend, blockUser, unblockUser, removeFriend } from "./friends";
export { createGroup, addGroupMembers, joinGroup, updateGroup, leaveGroup, type GroupPerson, groupPeople } from "./groups";
export { MAX_FILE_BYTES, fileKind, uploadAssignment, dropAssignment, copyAssignment } from "./files";
export { shareTask, unshare, setShareDone, REACTIONS, react, setShareSubmitted, hideShare } from "./shares";
export { pullSocial, clearSocial } from "./pull";
export type { ShareDraft } from "./types";
