// Multi-scenario DCF (same maths as the original app).

export function dcfScenario({ fcf0, g, r, gT, years }) {
  let pvCF = 0;
  for (let t = 1; t <= years; t++) {
    pvCF += (fcf0 * Math.pow(1 + g, t)) / Math.pow(1 + r, t);
  }
  const fN = fcf0 * Math.pow(1 + g, years);
  const tv = (fN * (1 + gT)) / (r - gT);
  const pvTV = tv / Math.pow(1 + r, years);
  return { pvCF, tv, pvTV, ev: pvCF + pvTV };
}

// inputs: fcf0, shares, cash, debt, r, gT, baseG, spread, years, mos (all decimals)
export function dcfValuation(i) {
  const scen = (g) => {
    const res = dcfScenario({ fcf0: i.fcf0, g, r: i.r, gT: i.gT, years: i.years });
    return (res.ev + i.cash - i.debt) / i.shares;
  };
  const bear = scen(i.baseG - i.spread);
  const base = scen(i.baseG);
  const bull = scen(i.baseG + i.spread);
  const baseMos = i.mos > 0 ? base * (1 - i.mos) : base;
  return { bear, base, bull, baseMos };
}
