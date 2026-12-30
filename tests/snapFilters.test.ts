import { describe, expect, it } from "vitest";
import { FILTERS, tint } from "@/lib/campus/camera";

const one = (css: string, ...rgb: [number, number, number]) => {
  const d = new Uint8ClampedArray([...rgb, 255]);
  tint(d, css);
  return [...d];
};

describe("snap filters worked out by hand, for phones that cannot draw them", () => {
  it("does what each CSS word means", () => {
    expect(one("brightness(0.5)", 200, 100, 40)).toEqual([100, 50, 20, 255]);
    expect(one("contrast(1.5)", 200, 100, 40)).toEqual([236, 86, 0, 255]);
    expect(one("grayscale(1)", 255, 0, 0).slice(0, 3)).toEqual([54, 54, 54]);
    expect(one("sepia(1)", 100, 100, 100).slice(0, 3)).toEqual([135, 120, 94]);
    expect(one("saturate(0)", 0, 255, 0).slice(0, 3)).toEqual([182, 182, 182]);
    expect(one("hue-rotate(0deg)", 12, 200, 90)).toEqual([12, 200, 90, 255]);
  });
  it("one after the other, in the order written, and white never passes white", () => {
    expect(one("contrast(2) brightness(0.5)", 255, 255, 255).slice(0, 3)).toEqual([128, 128, 128]);
  });
  it("changes nothing without a filter, and knows every word the filters use", () => {
    expect(one("", 9, 8, 7)).toEqual([9, 8, 7, 255]);
    for (const f of FILTERS) for (const [, word] of f.css.matchAll(/([a-z-]+)\(/g)) expect(["brightness", "contrast", "saturate", "grayscale", "sepia", "hue-rotate"]).toContain(word);
  });
});
