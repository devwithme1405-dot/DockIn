/**
 * The picture an iPhone shows while a home-screen app starts. iOS uses it only
 * when its size is the phone's exactly, so there is one per screen: points wide,
 * points high, pixels per point. Without one the start is a blank white page.
 * New iPhone size: add it here and run `node scripts/start-images.mjs`.
 */
export const SCREENS = [
  [375, 667, 2],
  [414, 736, 3],
  [375, 812, 3],
  [414, 896, 2],
  [414, 896, 3],
  [390, 844, 3],
  [428, 926, 3],
  [393, 852, 3],
  [430, 932, 3],
  [402, 874, 3],
  [420, 912, 3],
  [440, 956, 3],
] as const;

export const startImages = SCREENS.map(([w, h, r]) => ({
  url: `/start/${w * r}x${h * r}.png`,
  media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
}));
