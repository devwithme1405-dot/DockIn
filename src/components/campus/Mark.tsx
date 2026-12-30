/** Drawn by the same script as the launcher icon and the launch screen, so all three stay one drawing. */
const ART = `<path d="M42.6,47.5 H55.5 A17,17,0,0,1,55.5,81.5 H42.6 A4.6,4.6,0,0,1,38,76.9 V52.1 A4.6,4.6,0,0,1,42.6,47.5 Z M49.8,57 H55.7 A7.5,7.5,0,0,1,55.7,72 H49.8 A2.2,2.2,0,0,1,47.6,69.8 V59.2 A2.2,2.2,0,0,1,49.8,57 Z" fill="#D2AE7E" fill-rule="evenodd"/><path d="M42.6,44.5 H55.5 A17.0,17.0 0 0 1 55.5,78.5 H42.6 A4.6,4.6 0 0 1 38,73.9 V49.1 A4.6,4.6 0 0 1 42.6,44.5 Z M49.800000000000004,54 H55.7 A7.5,7.5 0 0 1 55.7,69 H49.800000000000004 A2.2,2.2 0 0 1 47.6,66.8 V56.2 A2.2,2.2 0 0 1 49.800000000000004,54 Z" fill="#FFF3DF" fill-rule="evenodd"/><g transform="rotate(-9 50 47)"><path d="M39.65,40.54 V50.03 Q49.8,57.18 59.95,50.03 V40.54 Z" fill="#B93F08"/><path d="M31,38 L49.8,46.46 L68.6,38 L68.6,40.63 L49.8,49.09 L31,40.63 Z" fill="#C9480C" stroke="#C9480C" stroke-width="1.69" stroke-linejoin="round" stroke-linecap="round"/><path d="M49.8,29.54 L68.6,38 L49.8,46.46 L31,38 Z" fill="#FF7A33" stroke="#FF7A33" stroke-width="1.69" stroke-linejoin="round" stroke-linecap="round"/><path d="M38.14,37.15 L49.42,31.91" fill="none" stroke="#FFB184" stroke-width="1.32" stroke-linejoin="round" stroke-linecap="round"/><path d="M49.8,38 L62.96,40.79 L62.96,48.9" fill="none" stroke="#FFCB45" stroke-width="1.88" stroke-linejoin="round" stroke-linecap="round"/><path d="M60.23,51.54 A2.73,2.73 0 1 1 65.69,51.54 A2.73,2.73 0 1 1 60.23,51.54 Z" fill="#FFCB45"/><path d="M48.2,38 A1.6,1.6 0 1 1 51.4,38 A1.6,1.6 0 1 1 48.2,38 Z" fill="#FFCB45"/></g>`;

/** The new look's mark: a D wearing its cap. With `tile` it is the app icon. */
export function Mark({ size = 40, tile = true, className }: { size?: number; tile?: boolean; className?: string }) {
  return (
    <svg
      role="img"
      aria-label="DockIn"
      width={size}
      height={size}
      viewBox="18 18 72 72"
      className={className}
      style={tile ? { borderRadius: "27%", background: "linear-gradient(135deg, #17998b, #0a4f49)" } : { overflow: "visible" }}
      dangerouslySetInnerHTML={{ __html: ART }}
    />
  );
}
