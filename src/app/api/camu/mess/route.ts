import { messMenu, messQr } from "@/server/camu/client";
import { camuSession } from "@/server/camu/route";

/** Today's mess menu and the student's permanent cafeteria QR. */
export const GET = camuSession("mess", {}, async (s) => {
  // The menu is worth showing without the QR.
  const [menu, qr] = await Promise.all([messMenu(s), messQr(s).catch(() => null)]);
  return { menu, qr };
});
