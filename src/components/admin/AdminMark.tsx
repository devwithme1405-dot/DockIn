/** DockIn Admin's own mark, so nobody takes it for the students' app. Drawn by scripts/admin-icon.mjs, like the Android icon and its opening. */
export function AdminMark({ size }: { size: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- a drawing of 2 KB, the same at every size
  return <img src="/admin-icon.svg" alt="" width={size} height={size} style={{ width: size, height: size, flex: "none" }} />;
}
