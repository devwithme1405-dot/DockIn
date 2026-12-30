/**
 * Everything the app writes to the phone's own database goes through here, so
 * each record gets its time stamp (sync decides by it) and its rules once.
 */
export { uid } from "./base";
export { getProfile, saveProfile } from "./profile";
export { TEXT_SCALES, TEXT_SCALE_LABELS, normTextScale, applyTextScale, applyTheme } from "./look";
export { addSubject, setSubjectBase, deleteSubject, addSlot, reviseSlot, retireSlot, seedSampleTimetable } from "./subjects";
export { appliesOn, ensureSessionsForDate, ensureSessionsSince, setSessionStatus, classKey, setClassNote } from "./sessions";
export { type TaskInput, addTask, updateTask, copyTask, setTaskDone, deleteTask, restoreTask } from "./tasks";
export { type EventInput, addEvent, updateEvent, deleteEvent, restoreEvent } from "./events";
export { exportAll, type ImportSummary, importAll, resetAll } from "./backup";
