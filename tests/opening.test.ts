import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const app = "android/app/src";
const read = (p: string) => readFileSync(`${app}/${p}`, "utf8");
/** When the last movement of an opening is over, in ms. */
const ends = (xml: string) =>
  Math.max(
    ...[...xml.matchAll(/<objectAnimator[^>]*>/g)].map(([a]) => {
      const n = (k: string) => Number(a.match(new RegExp(`android:${k}="(\\d+)"`))?.[1] ?? 0);
      return n("startOffset") + n("duration");
    }),
  );

describe("the opening when the Android app starts", () => {
  const held = Number(read("main/java/com/dockin/student/MainActivity.java").match(/OPENING_MS = (\d+)/)![1]);
  const allowed = Number(read("main/res/values/styles.xml").match(/windowSplashScreenAnimationDuration">(\d+)/)![1]);
  for (const build of ["main", "preview"])
    it(`is played to its end (${build})`, () => {
      const end = ends(read(`${build}/res/drawable-v31/splash_icon_animated.xml`));
      expect(end).toBeGreaterThan(800);
      // Android stops it at the time in the style, and the app waits a little longer than it takes.
      expect(end).toBeLessThanOrEqual(allowed);
      expect(held).toBeGreaterThanOrEqual(end + 80);
      expect(held).toBeLessThanOrEqual(1600);
    });
});
