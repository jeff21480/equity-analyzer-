// "💾 Záloha dat": the user's own data as a JSON file, and back again.
// Restoring MERGES into what is already there (mergeData) – nothing is deleted.
import { mergeData } from "./sync.js";

const KIND = "equity-analyzer-backup";
// only these parts of a file are ever read back (a backup is untrusted input)
const KEYS = ["portfolio", "saved", "watchTickers", "watchOrder", "sectorOverrides", "riskOverrides", "buyLevels", "targets", "divGoal", "notes", "alerts", "baseCcy", "avatar", "pfHistory", "taxArchive", "analyses", "analysesRemoved"];
const MAX = 30 * 1024 * 1024;

export function backupFile(snapshot, now = new Date()) {
  const data = {};
  for (const k of KEYS) if (snapshot[k] !== undefined) data[k] = snapshot[k];
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return { name: `equity-analyzer-zaloha-${day}.json`, text: JSON.stringify({ kind: KIND, v: 1, savedAt: now.toISOString(), data }) };
}

export function downloadBackup(snapshot) {
  const { name, text } = backupFile(snapshot);
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const TYPES = { portfolio: isObj, saved: Array.isArray, watchTickers: Array.isArray, watchOrder: Array.isArray, sectorOverrides: isObj, riskOverrides: isObj,
  buyLevels: isObj, targets: isObj, notes: isObj, alerts: isObj, pfHistory: isObj, taxArchive: Array.isArray, analyses: Array.isArray, analysesRemoved: isObj,
  baseCcy: (x) => ["CZK", "USD", "EUR"].includes(x), divGoal: (x) => x == null || typeof x === "number" || isObj(x), avatar: (x) => x == null || typeof x === "string" || isObj(x) };

/** checks a backup text → { data, savedAt } or throws an Error with a message for the user */
export function readBackup(text) {
  if (typeof text !== "string" || text.length > MAX) throw new Error("bad");
  let j; try { j = JSON.parse(text); } catch { throw new Error("bad"); }
  if (!isObj(j) || j.kind !== KIND || !isObj(j.data)) throw new Error("bad");
  const data = {};
  for (const k of KEYS) if (j.data[k] !== undefined && TYPES[k](j.data[k])) data[k] = j.data[k];
  if (data.portfolio && !isObj(data.portfolio.brokers || {})) delete data.portfolio;
  return { data, savedAt: typeof j.savedAt === "string" ? j.savedAt.slice(0, 10) : "" };
}

/** what is on this device + the backup → merged data */
export const restoreInto = (current, backupData) => mergeData(current, backupData);
