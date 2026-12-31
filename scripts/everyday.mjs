/**
 * Every browser has the new look now; the everyday one lives on in the Android
 * app until it moves over too. These checks are written for its screens, so the
 * page is told it is inside the app, before its first script asks.
 *
 *   await page.addInitScript(everydayLook);
 */
export function everydayLook() {
  const mark = () => document.documentElement?.classList.add("in-app");
  mark();
  const seen = new MutationObserver(() => {
    if (!document.documentElement) return;
    mark();
    seen.disconnect();
  });
  if (!document.documentElement) seen.observe(document, { childList: true });
}
