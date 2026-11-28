// Largest S&P 500 companies by sector with APPROXIMATE market cap (bn USD) – used
// only to size heatmap tiles. Update occasionally; live data can replace it later.
export const SP_SECTORS = {
  tech: { cz: "Technologie", en: "Technology" },
  comm: { cz: "Komunikační služby", en: "Communication" },
  disc: { cz: "Spotřební zboží (cyklické)", en: "Consumer discretionary" },
  fin: { cz: "Finanční služby", en: "Financials" },
  health: { cz: "Zdravotnictví", en: "Health care" },
  ind: { cz: "Průmysl", en: "Industrials" },
  staples: { cz: "Spotřební zboží (defenzivní)", en: "Consumer staples" },
  energy: { cz: "Energetika", en: "Energy" },
  util: { cz: "Utility", en: "Utilities" },
  re: { cz: "Nemovitosti", en: "Real estate" },
  mat: { cz: "Materiály", en: "Materials" },
};

// [ticker, sector, approx. market cap bn USD]
export const SP500 = [
  ["NVDA", "tech", 4500], ["MSFT", "tech", 3800], ["AAPL", "tech", 3700], ["AVGO", "tech", 1600], ["ORCL", "tech", 700],
  ["AMD", "tech", 330], ["CRM", "tech", 250], ["CSCO", "tech", 270], ["IBM", "tech", 260], ["NOW", "tech", 200],
  ["MU", "tech", 210], ["ADBE", "tech", 150], ["TXN", "tech", 170], ["QCOM", "tech", 180], ["INTC", "tech", 170],
  ["AMAT", "tech", 190], ["LRCX", "tech", 180], ["KLAC", "tech", 130], ["ANET", "tech", 180], ["ADI", "tech", 120],
  ["PLTR", "tech", 380], ["PANW", "tech", 130], ["APH", "tech", 150], ["INTU", "tech", 180], ["DELL", "tech", 90], ["CRWD", "tech", 120],
  ["GOOGL", "comm", 1900], ["GOOG", "comm", 1700], ["META", "comm", 1500], ["NFLX", "comm", 480], ["TMUS", "comm", 260],
  ["DIS", "comm", 200], ["T", "comm", 190], ["VZ", "comm", 170], ["CMCSA", "comm", 130],
  ["AMZN", "disc", 2400], ["TSLA", "disc", 1100], ["HD", "disc", 380], ["MCD", "disc", 220], ["BKNG", "disc", 170],
  ["TJX", "disc", 160], ["LOW", "disc", 140], ["SBUX", "disc", 100], ["NKE", "disc", 90], ["ABNB", "disc", 80],
  ["BRK.B", "fin", 1050], ["JPM", "fin", 820], ["V", "fin", 680], ["MA", "fin", 530], ["BAC", "fin", 370],
  ["WFC", "fin", 270], ["GS", "fin", 230], ["MS", "fin", 230], ["AXP", "fin", 230], ["C", "fin", 190],
  ["BLK", "fin", 170], ["SCHW", "fin", 170], ["SPGI", "fin", 160], ["PGR", "fin", 150], ["BX", "fin", 180], ["CB", "fin", 110],
  ["LLY", "health", 800], ["UNH", "health", 300], ["JNJ", "health", 450], ["ABBV", "health", 400], ["MRK", "health", 230],
  ["TMO", "health", 200], ["ABT", "health", 220], ["ISRG", "health", 190], ["AMGN", "health", 170], ["PFE", "health", 140],
  ["DHR", "health", 140], ["BSX", "health", 150], ["GILD", "health", 140],
  ["GE", "ind", 300], ["CAT", "ind", 250], ["RTX", "ind", 230], ["UNP", "ind", 140], ["HON", "ind", 140],
  ["BA", "ind", 160], ["DE", "ind", 130], ["ETN", "ind", 140], ["UBER", "ind", 190], ["GEV", "ind", 170], ["LMT", "ind", 110], ["PH", "ind", 90],
  ["WMT", "staples", 820], ["COST", "staples", 420], ["PG", "staples", 360], ["KO", "staples", 300], ["PM", "staples", 260],
  ["PEP", "staples", 210], ["MO", "staples", 100], ["MDLZ", "staples", 80],
  ["XOM", "energy", 480], ["CVX", "energy", 300], ["COP", "energy", 120], ["EOG", "energy", 65],
  ["NEE", "util", 160], ["SO", "util", 100], ["DUK", "util", 95], ["CEG", "util", 110],
  ["PLD", "re", 105], ["AMT", "re", 90], ["EQIX", "re", 80], ["WELL", "re", 110],
  ["LIN", "mat", 220], ["SHW", "mat", 85], ["NEM", "mat", 90], ["FCX", "mat", 65],
];
