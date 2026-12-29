/** The sky over campus at a minute of the day. Every scene is lit from here. */
export interface Sky {
  top: string;
  low: string;
  far: string;
  wall: string;
  /** Text that reads on this sky. */
  on: string;
  night: boolean;
  ground: string;
  groundDark: string;
  path: string;
}

const KEYS: [number, string, string, string, string][] = [
  [0, "081431", "183a60", "0d2242", "1f3c63"],
  [300, "0b1b3f", "2d5078", "14294d", "294668"],
  [360, "f09a7a", "ffd9b0", "9b6a63", "dba382"],
  [420, "ffc48a", "ffeccb", "c98f6b", "e9a878"],
  [478, "ffdcb8", "fff3df", "b9a593", "f0c6a0"],
  [502, "b9e0fa", "e8f6ff", "93aebf", "f1d8bf"],
  [540, "6fc3ff", "d9f1ff", "7fa9c4", "f3e2cf"],
  [780, "45adff", "c9eaff", "7fb0d0", "fff3df"],
  [990, "74bdfb", "ffe6b0", "8f9fb0", "ffe3ba"],
  [1030, "b9dcf5", "ffe9c2", "9a9a9c", "fbdcb0"],
  [1052, "ffcf9e", "ffe6b4", "a87f6c", "f8cb95"],
  [1080, "ff9d52", "ffd98f", "a8604a", "f5b27a"],
  [1140, "f2644c", "ffb765", "7d3f49", "d9826a"],
  [1168, "a8444c", "ee9a6c", "5c3340", "8a5a58"],
  [1205, "14306b", "3f7299", "1b3763", "35527f"],
  [1440, "081431", "183a60", "0d2242", "1f3c63"],
];

const rgb = (h: string) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, k: number) => {
  const y = rgb(b);
  return `#${rgb(a)
    .map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0"))
    .join("")}`;
};
const lum = (h: string) =>
  rgb(h.slice(1))
    .map((v) => v / 255)
    .map((v) => (v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);

export function skyAt(minute: number): Sky {
  const t = Math.min(1439, Math.max(0, minute));
  const i = Math.max(1, KEYS.findIndex((k) => k[0] > t));
  const a = KEYS[i - 1];
  const b = KEYS[i];
  const k = (t - a[0]) / (b[0] - a[0]);
  const top = mix(a[1], b[1], k);
  const night = t >= 1180 || t < 345;
  const dusk = !night && (t > 1050 || t < 400);
  return {
    top,
    low: mix(a[2], b[2], k),
    far: mix(a[3], b[3], k),
    wall: mix(a[4], b[4], k),
    on: lum(top) > 0.17 ? "#15171c" : "#ffffff",
    night,
    ground: night ? "#17403a" : dusk ? "#8b9a45" : "#74bf5c",
    groundDark: night ? "#113330" : dusk ? "#77863a" : "#5fac4b",
    path: night ? "#5d7269" : "#f6e6c2",
  };
}
