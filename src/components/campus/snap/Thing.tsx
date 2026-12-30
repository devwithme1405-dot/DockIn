"use client";

import { FONT, type Item, linesOf, onColor, SIZE } from "@/lib/campus/snapArt";

export function Thing({ i, fading }: { i: Item; fading: boolean }) {
  // Sizes in cqw: a hundredth of the stage's width, 4 of our units.
  const u = (n: number) => `${n / 4}cqw`;
  const style: React.CSSProperties = {
    left: `${i.x * 100}%`,
    top: `${i.y * 100}%`,
    transform: `translate(-50%, -50%) rotate(${i.r}rad) scale(${i.s})`,
    opacity: fading ? 0.4 : 1,
  };
  if (i.kind === "pic")
    // eslint-disable-next-line @next/next/no-img-element -- a small local picture
    return <img data-item={i.id} src={i.src} alt="" draggable={false} className="sp-item" style={{ ...style, width: u(i.size), height: u(i.size) }} />;
  if (i.kind === "card")
    return (
      <div
        data-item={i.id}
        className="sp-item text-center text-[#15171c]"
        style={{
          ...style,
          background: "#fff",
          borderRadius: u(18),
          padding: `0 ${u(18)}`,
          height: u(i.sub ? 66 : 48),
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          fontFamily: FONT,
        }}
      >
        <b style={{ fontSize: u(26), lineHeight: 1.05, fontWeight: 750 }}>{i.title}</b>
        {i.sub && (
          <small
            style={{
              fontSize: u(14),
              lineHeight: 1.3,
              fontWeight: 600,
              color: "#b34406",
            }}
          >
            {i.sub}
          </small>
        )}
      </div>
    );
  const px = SIZE[i.look];
  return (
    <div
      data-item={i.id}
      className="sp-item text-center whitespace-pre"
      style={{
        ...style,
        fontFamily: FONT,
        fontSize: u(px),
        lineHeight: 1.22,
        fontWeight: i.look === "big" ? 800 : 650,
        color: i.look === "label" ? onColor(i.color) : i.look === "bar" ? "#fff" : i.color,
        ...(i.look === "bar"
          ? {
              background: "rgb(0 0 0 / .58)",
              padding: `${u(8)} 0`,
              width: "200cqw",
            }
          : i.look === "label"
            ? {
                background: i.color,
                borderRadius: u(14),
                padding: `${u(7)} ${u(14)}`,
              }
            : { textShadow: "0 0 2.500cqw rgb(0 0 0 / .45)" }),
      }}
    >
      {linesOf(i.text, i.look).join("\n")}
    </div>
  );
}
