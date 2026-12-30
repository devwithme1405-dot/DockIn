// ---------------------------------------------------------------------------
// Loading pages

export type Lib = typeof import("pdf-lib");

export async function lib(): Promise<Lib> {
  return import("pdf-lib");
}
