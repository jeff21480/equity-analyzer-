import { useEffect, useState } from "react";
import { getSupabase } from "./supabase.js";

export const pragueDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Prague" });

// Today's AI morning news (top 5), stored by the server in the user's push_subs rows under "morning:<date>".
// null = loading, [] = nothing today.
export function useMorningToday(user) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    if (!user) { setItems([]); return undefined; }
    let alive = true;
    const load = () => getSupabase().then(async (sb) => {
      if (!sb) { if (alive) setItems([]); return; }
      const { data } = await sb.from("push_subs").select("sent").eq("user_id", user.id);
      let best = null;
      for (const r of data || []) for (const [k, v] of Object.entries(r.sent || {})) {
        if (!k.startsWith("morning:") || !Array.isArray(v?.items)) continue;
        const date = k.slice(8);
        if (!best || date > best.date || (date === best.date && v.items.length > best.items.length)) best = { date, items: v.items.slice(0, 5) };
      }
      if (alive) setItems(best && best.date === pragueDay() ? best.items : []);
    }).catch(() => alive && setItems([]));
    load();
    const id = setInterval(load, 30 * 60_000); // the morning batch arrives after 7:00
    return () => { alive = false; clearInterval(id); };
  }, [user]);
  return items;
}
