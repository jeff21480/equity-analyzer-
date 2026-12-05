// Made-up sample portfolio for new users without a statement ("Ukázkové portfolio").
// Shaped like an XTB statement in CZK; live prices replace the statement prices.
// Never saved or synced – App shows it only while the user's own portfolio is empty.

const FX = 23; // CZK per USD at purchase (rough)
const pos = (ticker, brokerSymbol, name, qty, avgPrice, statementPrice, date, category = "STC") => ({
  ticker, brokerSymbol, name, category, qty, avgPrice, currency: "USD",
  statementPrice, statementFx: 21.0, valueAcc: qty * statementPrice * 21.0,
  investedAcc: Math.round(qty * avgPrice * FX), profitAcc: Math.round(qty * (statementPrice * 21.0 - avgPrice * FX)),
  lots: [{ date, qty, price: avgPrice, side: "BUY" }],
});

const trade = (ticker, name, qty, openPrice, closePrice, openTime, closeTime, fxOpen = 23, fxClose = 22.5) => {
  const gross = qty * (closePrice * fxClose - openPrice * fxOpen);
  const fees = Math.round(qty * closePrice * fxClose * 0.002);
  return {
    ticker, brokerSymbol: `${ticker}.US`, name, side: "BUY", openTime, closeTime, qty, openPrice, closePrice, currency: "USD",
    fxOpen, fxClose, costAcc: Math.round(qty * openPrice * fxOpen), gross: Math.round(gross), fees, pl: Math.round(gross - fees),
    priceEffect: Math.round(qty * (closePrice - openPrice) * fxOpen), fxEffect: Math.round(qty * closePrice * (fxClose - fxOpen)),
  };
};

function cashByMonth() {
  const byMonth = {};
  for (let y = 2023; y <= 2026; y++) {
    for (let m = 1; m <= 12; m++) {
      if (y === 2026 && m > 11) break;
      const k = `${y}-${String(m).padStart(2, "0")}`;
      const div = m % 3 === 0 ? Math.round(180 + (y - 2023) * 90 + m * 6) : 0;
      byMonth[k] = { dep: 5000, wd: 0, div, tax: Math.round(div * 0.15) };
    }
  }
  return byMonth;
}

export function demoPortfolio() {
  const byMonth = cashByMonth();
  const sum = (k) => Object.values(byMonth).reduce((s, x) => s + x[k], 0);
  return {
    demo: true,
    brokers: {
      xtb: {
        accountCurrency: "CZK",
        reportDate: "2026-12-01",
        fileName: "ukazka.xlsx",
        importedAt: "2026-12-01T08:00:00.000Z",
        cash: { CZK: 3240 },
        positions: [
          pos("AAPL", "AAPL.US", "Apple Inc", 12, 152, 230, "2023-02-14T15:30:00.000Z"),
          pos("MSFT", "MSFT.US", "Microsoft Corp", 6, 285, 430, "2023-03-20T15:30:00.000Z"),
          pos("NVDA", "NVDA.US", "NVIDIA Corp", 40, 42, 150, "2023-05-10T15:30:00.000Z"),
          pos("GOOGL", "GOOGL.US", "Alphabet Inc (Class A)", 15, 108, 180, "2023-07-03T15:30:00.000Z"),
          pos("AMZN", "AMZN.US", "Amazon.com Inc", 14, 128, 210, "2023-09-12T15:30:00.000Z"),
          pos("KO", "KO.US", "Coca-Cola Co", 30, 59, 68, "2024-01-22T15:30:00.000Z"),
          pos("CSPX.UK", "CSPX.UK", "iShares Core S&P 500 UCITS ETF", 4, 470, 640, "2024-03-05T09:00:00.000Z", "ETF"),
        ],
        trades: [
          trade("TSLA", "Tesla Inc", 5, 190, 245, "2023-04-03T15:30:00.000Z", "2023-07-18T15:30:00.000Z", 22.2, 21.8),
          trade("INTC", "Intel Corp", 40, 36, 30, "2023-06-01T15:30:00.000Z", "2023-11-09T15:30:00.000Z", 22.3, 22.9),
          trade("META", "Meta Platforms Inc", 4, 210, 340, "2023-03-01T15:30:00.000Z", "2024-01-15T15:30:00.000Z", 22.6, 22.7),
          trade("DIS", "Walt Disney Co", 10, 95, 88, "2023-08-14T15:30:00.000Z", "2024-02-20T15:30:00.000Z", 22.0, 23.4),
          trade("AMD", "Advanced Micro Devices", 8, 105, 168, "2023-10-02T15:30:00.000Z", "2024-03-08T15:30:00.000Z", 23.4, 23.3),
          trade("PYPL", "PayPal Holdings", 15, 64, 58, "2023-05-15T15:30:00.000Z", "2024-05-21T15:30:00.000Z", 22.0, 22.9),
          trade("NFLX", "Netflix Inc", 2, 380, 610, "2023-09-05T15:30:00.000Z", "2024-08-27T15:30:00.000Z", 22.4, 22.6),
          trade("NKE", "Nike Inc", 12, 105, 82, "2023-11-20T15:30:00.000Z", "2024-10-14T15:30:00.000Z", 22.9, 23.3),
          trade("V", "Visa Inc", 5, 230, 290, "2024-02-12T15:30:00.000Z", "2025-02-03T15:30:00.000Z", 23.3, 24.1),
          trade("PLTR", "Palantir Technologies", 60, 22, 95, "2024-06-10T15:30:00.000Z", "2025-03-17T15:30:00.000Z", 23.2, 23.0),
          trade("BA", "Boeing Co", 6, 205, 170, "2024-04-08T15:30:00.000Z", "2025-04-07T15:30:00.000Z", 23.4, 23.1),
          trade("COST", "Costco Wholesale", 2, 720, 960, "2024-05-02T15:30:00.000Z", "2025-09-15T15:30:00.000Z", 23.1, 21.0),
        ].sort((a, b) => b.closeTime.localeCompare(a.closeTime)),
        statements: {
          "ukazka.xlsx": {
            reportDate: "2026-12-01",
              },
        },
        cashSummary: { fees: 640, taxes: sum("tax"), dividends: sum("div"), interest: 0, deposits: sum("dep"), withdrawals: 0, byMonth },
      },
    },
  };
}
