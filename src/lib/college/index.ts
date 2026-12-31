/**
 * What MyCamu and the LMS know about the student, ready for the screens.
 *
 *   names    subject names, codes and colours
 *   classes  which classes a day has; holidays
 *   view     MyCamu's data in the shape the attendance screens read
 *   store    the live copy: from the phone (Android) or the server (web, iPhone)
 *   tasks    LMS assignments kept as Tasks
 *   link     connecting and disconnecting
 */
export { cleanName, cleanCode, colorFor, camuSummary, subjectIdOf, subjectOf } from "./names";
export { holidayOn, holidayLastDay, type DayClass, classesOn, projectedClassesOn, lastPublishedDate, nextClass } from "./classes";
export { type ViewSession, type CamuView, labStarts, camuView, mergePeriods } from "./view";
export { lmsTaskId, lmsTask, importLms, resetImportMemo } from "./tasks";
export { ensureCamuLoginId, connectCamu, connectLms, disconnect } from "./link";
export { collegeNow, refreshSemester, syncCollege, syncWebCamu, startWeb, clearWebCamu, clearWebLms, useCollege, type AttendanceData, useAttendanceData } from "./store";
