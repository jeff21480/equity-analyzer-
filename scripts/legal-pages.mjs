// Builds stand-alone pages /privacy.html and /terms.html (needed by Google Play: a public URL of the
// privacy policy) from the same texts the app shows in its "Zásady ochrany osobních údajů" window.
import { build } from "esbuild";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";

const tmp = "node_modules/.legal-tmp";
mkdirSync(tmp, { recursive: true });
writeFileSync(`${tmp}/entry.jsx`, `
import { renderToStaticMarkup } from "react-dom/server";
import { Privacy, Terms } from "../../src/components/Legal.jsx";
export const pages = {
  privacy: [renderToStaticMarkup(<Privacy cz />), renderToStaticMarkup(<Privacy cz={false} />)],
  terms: [renderToStaticMarkup(<Terms cz />), renderToStaticMarkup(<Terms cz={false} />)],
};`);
await build({ entryPoints: [`${tmp}/entry.jsx`], bundle: true, platform: "node", format: "esm", outfile: `${tmp}/out.mjs`, jsx: "automatic", packages: "external", logLevel: "error" });
const { pages } = await import(`../${tmp}/out.mjs`);
rmSync(tmp, { recursive: true, force: true });

const page = (title, titleEn, [cz, en], other) => `<!doctype html>
<html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} – Equity Analyzer</title><meta name="robots" content="index">
<style>
  body{margin:0;background:#0b0720;color:#e9e6f5;font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  main{max-width:760px;margin:0 auto;padding:24px 16px 60px} h1{font-size:26px;margin:8px 0 4px} h2{font-size:20px;margin:40px 0 4px;padding-top:20px;border-top:1px solid #2c2650}
  h3{font-size:17px;margin:22px 0 6px} a{color:#9d8cff} .muted{color:#a29cc0} .small{font-size:14px} li{margin:6px 0}
  header{display:flex;align-items:center;gap:10px} header img{border-radius:10px}
</style></head><body><main>
<header><img src="/icon-192-v2.png" width="40" height="40" alt=""><b>Equity Analyzer</b></header>
<h1>${title}</h1>${cz}
<h2 lang="en">${titleEn}</h2><div lang="en">${en}</div>
<p class="small"><a href="${other[0]}">${other[1]}</a> · <a href="/">Equity Analyzer</a></p>
</main></body></html>`;
writeFileSync("public/privacy.html", page("Zásady ochrany osobních údajů", "Privacy policy", pages.privacy, ["/terms.html", "Podmínky použití / Terms of use"]));
writeFileSync("public/terms.html", page("Podmínky použití", "Terms of use", pages.terms, ["/privacy.html", "Zásady ochrany osobních údajů / Privacy policy"]));
// account deletion page (Google Play requires a web address explaining how to delete the account)
writeFileSync("public/delete-account.html", page("Jak smazat účet a data", "How to delete your account", [
  `<p>Účet i všechna data, která jsou k němu uložená (portfolio, obchody, watchlist, poznámky, upozornění, daňový archiv, profil v Komunitě), smažete sami přímo v aplikaci:</p>
   <ol><li>Otevřete <a href="/">Equity Analyzer</a> a přihlaste se.</li><li>Klepněte vpravo nahoře na své jméno (menu účtu).</li><li>Zvolte <b>„Smazat účet“</b> a potvrďte.</li></ol>
   <p>Data se smažou hned a nelze je obnovit. Pokud se nemůžete přihlásit, napište nám přes tlačítko 💬 „Napsat podpoře“ v aplikaci (funguje i bez přihlášení) a uveďte e-mail účtu – smažeme ho do 30 dnů.</p>
   <p class="muted small">Technické záznamy hostingu se mažou automaticky podle jeho pravidel. Podrobnosti v <a href="/privacy.html">Zásadách ochrany osobních údajů</a>.</p>`,
  `<p>Delete your account and all its data yourself in the app: sign in → tap your name at the top right (account menu) → <b>“Delete account”</b> → confirm. Deletion is immediate and permanent. If you cannot sign in, write to us via the 💬 “Contact support” button in the app with your account e-mail – we delete it within 30 days.</p>`,
], ["/privacy.html", "Zásady ochrany osobních údajů / Privacy policy"]));
console.log("legal pages: public/privacy.html, public/terms.html");
