// Compound interest simulation (monthly steps).
// initial: starting amount, monthly: contribution at the end of each month,
// rate: annual nominal return (0.07 = 7 %), years, perYear: compounding frequency
// (12 monthly, 4 quarterly, 1 yearly), inflation: annual (0.025), growth: yearly
// increase of the monthly contribution (0.03 = +3 % each year).
export function compound({ initial = 0, monthly = 0, rate = 0, years = 10, perYear = 12, inflation = 0, growth = 0 }) {
  // effective monthly rate equivalent to the chosen compounding frequency
  const m = Math.pow(1 + rate / perYear, perYear / 12) - 1;
  let balance = initial;
  let deposited = initial;
  let contrib = monthly;
  const rows = [];
  for (let y = 1; y <= years; y++) {
    for (let k = 0; k < 12; k++) {
      balance = balance * (1 + m) + contrib;
      deposited += contrib;
    }
    const real = balance / Math.pow(1 + inflation, y);
    rows.push({ year: y, balance, deposited, interest: balance - deposited, real, monthly: contrib });
    contrib *= 1 + growth;
  }
  const last = rows[rows.length - 1] || { balance: initial, deposited: initial, interest: 0, real: initial };
  return { rows, final: last.balance, deposited: last.deposited, interest: last.interest, real: last.real };
}

// Years until the money doubles (rule of 72 – approximate)
export const doublingYears = (rate) => (rate > 0 ? 72 / (rate * 100) : NaN);
