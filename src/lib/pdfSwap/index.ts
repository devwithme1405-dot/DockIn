/**
 * Changing a name or roll number inside a PDF, in the PDF's own font where it
 * can, and making a PDF smaller.
 *
 *   tokens   reading a page's drawing instructions
 *   fonts    what each font's codes mean
 *   page     every letter on a page and where it sits
 *   swap     finding the words and writing the new ones
 *   shrink   smaller pictures, smaller file
 */
export { PdfSwapError, readPdfText } from "./open";
export { replaceInPdf, whereIs } from "./swap";
export { shrinkPdf } from "./shrink";
