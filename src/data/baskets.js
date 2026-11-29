// Sector and theme "baskets" measured by widely traded US ETFs (daily % change).
export const SECTOR_ETFS = [
  { symbol: "XLK", cz: "Technologie", en: "Technology" },
  { symbol: "XLC", cz: "Komunikace a média", en: "Communication" },
  { symbol: "XLY", cz: "Spotřební zboží (cyklické)", en: "Consumer discretionary" },
  { symbol: "XLP", cz: "Spotřební zboží (základní)", en: "Consumer staples" },
  { symbol: "XLF", cz: "Finance", en: "Financials" },
  { symbol: "XLV", cz: "Zdravotnictví", en: "Health care" },
  { symbol: "XLI", cz: "Průmysl", en: "Industrials" },
  { symbol: "XLE", cz: "Energetika", en: "Energy" },
  { symbol: "XLB", cz: "Materiály", en: "Materials" },
  { symbol: "XLU", cz: "Utility", en: "Utilities" },
  { symbol: "XLRE", cz: "Nemovitosti", en: "Real estate" },
];
export const THEME_ETFS = [
  { symbol: "SMH", cz: "Polovodiče", en: "Semiconductors" },
  { symbol: "IGV", cz: "Software", en: "Software" },
  { symbol: "XBI", cz: "Biotechnologie", en: "Biotech" },
  { symbol: "ITA", cz: "Obrana a letectví", en: "Aerospace & defense" },
  { symbol: "KRE", cz: "Regionální banky", en: "Regional banks" },
  { symbol: "URA", cz: "Uran", en: "Uranium" },
  { symbol: "TAN", cz: "Solární energie", en: "Solar" },
  { symbol: "ARKK", cz: "Inovace (ARK)", en: "Innovation (ARK)" },
  { symbol: "GDX", cz: "Těžaři zlata", en: "Gold miners" },
  { symbol: "IBIT", cz: "Bitcoin", en: "Bitcoin" },
];
export const BASKET_SYMBOLS = [...SECTOR_ETFS, ...THEME_ETFS].map((x) => x.symbol);
