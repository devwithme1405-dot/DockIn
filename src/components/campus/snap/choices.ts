"use client";

import { LENSES } from "@/lib/campus/camera";
import { PLACES } from "@/lib/campus/map/places";

export const PICS = ["party", "star", "mug", "kite", "diya", "holi", "sun", "flag", "camera", "pass", "todo"].map((p) => `/cp-i-${p}.webp`).concat(LENSES.filter((l) => l !== "dog" && l !== "cat").map((l) => `/cp-t-${l}.webp`));
export const SPOTS = PLACES.filter((p) => !p.closed && !p.far && p.rank <= 2 && p.kind !== "hostel" && p.kind !== "gate").sort((a, b) => a.rank - b.rank).slice(0, 26);
