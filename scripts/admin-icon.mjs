/**
 * Draws everything that carries DockIn Admin's mark from the one drawing below, so they always match:
 * the web's (public/admin-*), the launcher icon, and the opening of the Android app (android-admin).
 * The mark: DockIn's D on an orange shield, with a keyhole in it. Run it after changing the drawing.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp"; // comes with Next

const C = { light: "#FF8A47", dark: "#F0641C", edge: "#A83A08", letter: "#FFF3DF", under: "#C9480C", key: "#B23F0A", gold: "#FFCB45", ink0: "#2B3438", ink1: "#0E1012", ink: "#14181B" };

// On the launcher's 108 grid. The shield's left half; the right one is its mirror image.
const LEFT = [["M", 54, 26.4], ["C", 53.2, 26.4, 52.6, 26.8, 52, 27.2], ["C", 46.5, 31.2, 39, 33, 32.6, 33.3], ["C", 31.7, 33.35, 31, 34, 31, 34.9], ["L", 31, 53], ["C", 31, 67, 40.2, 77.2, 52.6, 82.6], ["C", 53.1, 82.85, 53.5, 83, 54, 83], ["Z"]];
const n = (x) => String(Math.round(x * 100) / 100);
const draw = (path, f = (x, y) => [x, y]) =>
  path.map(([c, ...p]) => c + Array.from({ length: p.length / 2 }, (_, i) => f(p[2 * i], p[2 * i + 1]).map(n).join(",")).join(" ")).join(" ");
const mirror = (x, y) => [108 - x, y];
const EDGE = 3.4;
const down = (f) => (x, y) => { const [a, b] = f(x, y); return [a, b + EDGE]; };
const same = (x, y) => [x, y];

// The D and its keyhole, in the same place at every size.
const at = (x, y) => [54.6 + (x - 55.25) * 0.78, 52.5 + (y - 61.5) * 0.78];
const k = 0.5523;
const LETTER = [["M", 42.6, 44.5], ["L", 55.5, 44.5], ["C", 55.5 + 17 * k, 44.5, 72.5, 61.5 - 17 * k, 72.5, 61.5], ["C", 72.5, 61.5 + 17 * k, 55.5 + 17 * k, 78.5, 55.5, 78.5], ["L", 42.6, 78.5], ["C", 40.1, 78.5, 38, 76.4, 38, 73.9], ["L", 38, 49.1], ["C", 38, 46.6, 40.1, 44.5, 42.6, 44.5], ["Z"]];
const KEY = [["M", 54.5, 52.6], ["C", 57.6, 52.6, 60, 55, 60, 58], ["C", 60, 60.1, 59, 61.8, 57.5, 62.7], ["L", 59.1, 69.7], ["C", 59.3, 70.6, 58.7, 71.4, 57.8, 71.4], ["L", 51.2, 71.4], ["C", 50.3, 71.4, 49.7, 70.6, 49.9, 69.7], ["L", 51.5, 62.7], ["C", 50, 61.8, 49, 60.1, 49, 58], ["C", 49, 55, 51.4, 52.6, 54.5, 52.6], ["Z"]];
const KEY_AT = at(54.5, 62);

const P = {
  leftEdge: draw(LEFT, down(same)), rightEdge: draw(LEFT, down(mirror)), left: draw(LEFT), right: draw(LEFT, mirror),
  letterEdge: draw(LETTER, (x, y) => { const [a, b] = at(x, y); return [a, b + 2.65]; }), letter: draw(LETTER, at), key: draw(KEY, at),
};
const MARK = [[P.leftEdge, C.edge], [P.rightEdge, C.edge], [P.left, C.light], [P.right, C.dark], [P.letterEdge, C.under], [P.letter, C.letter], [P.key, C.key]];

// ------------------------------------------------------------------ pictures

const art = MARK.map(([d, fill]) => `<path d="${d}" fill="${fill}"/>`).join("");
const svg = (inside, box = "18 18 72 72") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${inside}</svg>`;
const sky = (shape) => `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.ink0}"/><stop offset="1" stop-color="${C.ink1}"/></linearGradient></defs>${shape}`;
const root = new URL("..", import.meta.url).pathname;
const png = (s, size, to) => sharp(Buffer.from(s), { density: 600 }).resize(size, size).png({ compressionLevel: 9 }).toFile(root + to);

writeFileSync(`${root}public/admin-icon.svg`, svg(sky('<rect x="18" y="18" width="72" height="72" rx="19.5" fill="url(#g)"/>') + art));
await png(svg(sky('<rect x="18" y="18" width="72" height="72" fill="url(#g)"/>') + art), 192, "public/admin-icon.png");
const res = "android-admin/app/src/main/res/";
for (const [d, size] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  await png(svg(sky('<rect x="18" y="18" width="72" height="72" rx="16" fill="url(#g)"/>') + art), size, `${res}mipmap-${d}/ic_launcher.png`);
  await png(svg(sky('<circle cx="54" cy="54" r="36" fill="url(#g)"/>') + art), size, `${res}mipmap-${d}/ic_launcher_round.png`);
}

// ------------------------------------------------------------------ Android

const XML = '<?xml version="1.0" encoding="utf-8"?>\n<!-- Drawn by scripts/admin-icon.mjs. Change it there. -->\n';
const NS = 'xmlns:android="http://schemas.android.com/apk/res/android"';
const xp = (d, fill, more = "") => `<path android:pathData="${d}" android:fillColor="${fill}"${more} />`;
const vector = (inside) => `${XML}<vector ${NS} android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">\n    ${inside}\n</vector>\n`;
mkdirSync(`${root}${res}drawable`, { recursive: true });
const write = (name, s) => writeFileSync(`${root}${res}drawable/${name}.xml`, s);
write("ic_launcher_foreground", vector(MARK.map((m) => xp(...m)).join("\n    ")));
// One colour, for themed icons: the letter is cut out of the shield, the keyhole stays.
write("ic_launcher_mono", vector([xp(`${P.left} ${P.right} ${P.letter} ${P.key}`, "#FFFFFF", ' android:fillType="evenOdd"')].join("")));

// The opening, as wide as a phone so the halves come from its edges. In ms: the halves meet, the letter lands on them, the key turns, and sparks come off.
const MEET = 430, LAND = 760, TURN = 980;
const ease = (i) => ` android:interpolator="@android:anim/${i}_interpolator"`;
const anim = (prop, start, ms, from, to, i) =>
  `                <objectAnimator android:propertyName="${prop}" android:startOffset="${start}" android:duration="${ms}" android:valueFrom="${from}" android:valueTo="${to}" android:valueType="floatType"${ease(i)} />`;
const target = (name, list) => `    <target android:name="${name}">\n        <aapt:attr name="android:animation">\n            <set>\n${list.join("\n")}\n            </set>\n        </aapt:attr>\n    </target>`;
const both = (...a) => [anim("scaleX", ...a), anim("scaleY", ...a)];
const SPARKS = [[21, 45, 2.2, C.gold], [88, 40, 2, C.light], [87, 66, 2.4, C.letter], [22, 69, 1.9, C.light], [34, 20, 1.8, C.letter], [75, 19, 2.2, C.gold]];
const group = (name, px, py, extra, inside) => `<group android:name="${name}" android:pivotX="${n(px)}" android:pivotY="${n(py)}"${extra}>${inside}</group>`;
const flat = ' android:scaleX="0" android:scaleY="0"';
const dot = ([x, y, r, fill], i) => group(`spark${i}`, x, y, flat, xp(`M${n(x - r)},${y} A${r},${r} 0 1 1 ${n(x + r)},${y} A${r},${r} 0 1 1 ${n(x - r)},${y} Z`, fill));
write("opening", `${XML}<animated-vector ${NS} xmlns:aapt="http://schemas.android.com/aapt">
    <aapt:attr name="android:drawable">
        <vector android:width="412dp" android:height="288dp" android:viewportWidth="412" android:viewportHeight="288">
            <group android:scaleX="2.4" android:scaleY="2.4" android:translateX="76.4" android:translateY="10.8">
                ${SPARKS.map(dot).join("\n                ")}
                ${group("shield", 54, 56, "", `
                    ${group("left", 54, 56, ' android:translateX="-90"', xp(P.leftEdge, C.edge) + xp(P.left, C.light))}
                    ${group("right", 54, 56, ' android:translateX="90"', xp(P.rightEdge, C.edge) + xp(P.right, C.dark))}
                    ${group("letter", 54.6, 52.5, flat, xp(P.letterEdge, C.under) + xp(P.letter, C.letter) + group("key", ...KEY_AT, "", xp(P.key, C.key)))}
                `)}
            </group>
        </vector>
    </aapt:attr>
${[
  target("left", [anim("translateX", 0, MEET, -90, 0, "accelerate")]),
  target("right", [anim("translateX", 0, MEET, 90, 0, "accelerate")]),
  target("shield", [
    anim("scaleX", MEET, 70, 1, 0.9, "decelerate"), anim("scaleX", MEET + 70, 260, 0.9, 1, "overshoot"),
    anim("scaleY", MEET, 70, 1, 1.06, "decelerate"), anim("scaleY", MEET + 70, 260, 1.06, 1, "overshoot"),
    ...both(TURN + 200, 90, 1, 1.07, "decelerate"), ...both(TURN + 290, 260, 1.07, 1, "overshoot"),
  ]),
  target("letter", both(LAND - 200, 340, 0, 1, "overshoot")),
  target("key", [anim("rotation", TURN, 220, 0, 90, "accelerate_decelerate"), anim("rotation", TURN + 420, 240, 90, 0, "accelerate_decelerate")]),
  ...SPARKS.map((_, i) => target(`spark${i}`, both(TURN + 200 + i * 25, 320, 0, 1, "overshoot"))),
].join("\n")}
</animated-vector>
`);
console.log("DockIn Admin's mark is drawn");
