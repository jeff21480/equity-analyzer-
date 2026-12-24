import { useEffect, useRef, useState } from "react";
import { sk } from "../lib/tr.js";

// A floating "← Zpět" anywhere in the app: when something opened (a tile, a section – anything with
// aria-expanded="true") has scrolled out of sight above, or a window (detail of a stock…) is scrolled down,
// one tap closes it and brings you back – no need to scroll up to "✕ Zavřít".
const SCROLLED = 500;

function visible(el) { return !!el && el.getClientRects().length > 0; }

function findTarget(lastBox) {
  // the topmost open window (modal) wins
  const modals = [...document.querySelectorAll(".modal-backdrop")].filter(visible);
  const modal = modals[modals.length - 1];
  if (modal) {
    const box = lastBox && lastBox !== document && modal.contains(lastBox) ? lastBox : null;
    if (!box || box.scrollTop < SCROLLED) return null;
    const top = box.getBoundingClientRect().top;
    const open = [...box.querySelectorAll('[aria-expanded="true"]')].filter((el) => visible(el) && el.getBoundingClientRect().bottom < top + 40);
    if (open.length) return { el: open[open.length - 1], box };
    const x = [...modal.querySelectorAll(".wl-x")].find(visible);
    return x ? { el: x, box, closeWindow: true } : null;
  }
  if (window.scrollY < SCROLLED) return null;
  // the nearest opened thing above the screen (not in the fixed header)
  const open = [...document.querySelectorAll('[aria-expanded="true"]')]
    .filter((el) => visible(el) && !el.closest(".topbar, header, .tb-acc, .modal-backdrop") && el.getBoundingClientRect().bottom < 40);
  if (!open.length) return null;
  open.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);
  return { el: open[0], box: null };
}

export default function FloatBack({ lang }) {
  const [tg, setTg] = useState(null);
  const lastBox = useRef(document);
  useEffect(() => {
    let raf = 0;
    const check = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setTg(findTarget(lastBox.current))); };
    const onScroll = (e) => { lastBox.current = e.target === document || e.target === document.documentElement ? document : e.target; check(); };
    const onClick = () => setTimeout(check, 350);
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    document.addEventListener("click", onClick, true);
    window.addEventListener("resize", check);
    return () => { cancelAnimationFrame(raf); document.removeEventListener("scroll", onScroll, true); document.removeEventListener("click", onClick, true); window.removeEventListener("resize", check); };
  }, []);
  if (!tg) return null;
  const back = (e) => {
    e.stopPropagation();
    const { el, box, closeWindow } = tg;
    setTg(null);
    if (closeWindow) { el.click(); return; }
    const anchor = el;
    el.click(); // closes the open tile / section
    requestAnimationFrame(() => {
      if (!anchor.isConnected) return;
      if (box) box.scrollTo({ top: Math.max(0, box.scrollTop + anchor.getBoundingClientRect().top - box.getBoundingClientRect().top - 20), behavior: "smooth" });
      else window.scrollTo({ top: Math.max(0, window.scrollY + anchor.getBoundingClientRect().top - 90), behavior: "smooth" });
    });
  };
  return <button type="button" className="float-back" onClick={back}>← {lang === "en" ? "Back" : sk("Zpět")}</button>;
}
