// Is the app running as the Google Play app (TWA – the web inside an Android app)?
// Google Play wants digital purchases in Play apps to go through its own billing, so the Play app
// offers no payments: Premium bought on the web is tied to the account and works there too.
// Remembered per session only – Chrome shares localStorage between the Play app and the browser.
const KEY = "ea_play_app_v1";
export function isPlayApp() {
  try {
    if (sessionStorage.getItem(KEY) === "1") return true;
    const fromPlay = String(document.referrer || "").startsWith("android-app://") || new URLSearchParams(location.search).get("source") === "play";
    if (fromPlay) sessionStorage.setItem(KEY, "1");
    return fromPlay;
  } catch { return false; }
}
