import { useEffect, useState } from "react";
import { getLogos } from "../data/provider.js";

// React hook: { symbol: logoUrl | null } for the given symbols.
export function useLogos(symbols) {
  const [logos, setLogos] = useState({});
  const key = symbols.filter(Boolean).join(",");
  useEffect(() => {
    if (key) getLogos(key.split(",")).then(setLogos);
  }, [key]);
  return logos;
}
