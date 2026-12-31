import { messMenu, messQr } from "@/server/camu/client";
import { camuSession } from "@/server/camu/route";

/** Today's mess menu and the student's permanent cafeteria QR. */
export const GET = camuSession("mess", {}, async (s) => {
  // Either is worth showing without the other: the QR most of all, at the counter.
  const [menu, qr] = await Promise.allSettled([messMenu(s), messQr(s)]);
  if (menu.status === "rejected" && qr.status === "rejected") throw menu.reason;
  return { menu: menu.status === "fulfilled" ? menu.value : null, qr: qr.status === "fulfilled" ? qr.value : null };
});
