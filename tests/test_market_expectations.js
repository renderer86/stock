const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const context = { console, Intl };
vm.createContext(context);
const source = fs.readFileSync("script.js", "utf8").split("\nbindFeatureControls();")[0];
vm.runInContext(source, context);
const { reverseThreeYearEarnings, reverseDiscountedEarnings, issuerMarketCap, marketAnnualHistory, reverseFcfe, cashflowScenario } = context;
const { marketTrailingPeriod, averageThreeYears } = context;
const close = (a, b) => assert.ok(Math.abs(a - b) < Math.max(1, Math.abs(b)) * 1e-10, `${a} != ${b}`);
const read = name => JSON.parse(fs.readFileSync(`data/${name}.json`, "utf8"));
const annual = [
  { income: 10, revenue: 100, cash: 60, capex: 10, lease: 2, outside_interest: 1 },
  { income: 10, revenue: 200, cash: 90, capex: 70, lease: 2, outside_interest: 1 },
  { income: 40, revenue: 300, cash: 120, capex: 10, lease: 2, outside_interest: 1 }
];
const model = reverseThreeYearEarnings(1000, 800, 10, 1, 15, annual, 0.1);
close(model.totalIncome, 531);
close(model.margin, 0.1);
close(model.future.reduce((s, r) => s + r.income, 0), 531);
close(model.future[2].equity, 1331);
close(model.future[2].pbr, 1);
close(model.future[2].revenue, model.future[2].income * 10);
close(reverseThreeYearEarnings(1000, 800, 10, model.impliedPbr, 15, annual).requiredRoe, 15);
assert.equal(reverseThreeYearEarnings(1000, 800, 10, 0, 15, annual), null);
assert.equal(reverseThreeYearEarnings(1000, 800, 10, 1, 15, annual.slice(1)).future[0].revenue, null);
assert.equal(reverseThreeYearEarnings(1000, 800, 10, 1, 15, annual, null).future[0].revenue, null);
assert.equal(reverseThreeYearEarnings(100, 800, 10, 1, 15, annual, 0.1).future[0].revenue, null);

// Independent forward valuation with a year-four perpetuity.
function presentValue(series, r, g) {
  const terminal = series[2] * (1 + g) / (r - g);
  return series[0] / (1 + r) + series[1] / (1 + r) ** 2 + (series[2] + terminal) / (1 + r) ** 3;
}
// COSMAX, 2026-12 snapshot. Keep amounts in won, including the TTM numerator.
const shares = 11349509;
const cap = 344000 * shares;
const lastIncome = 217899620931;
const end = "2026-09-30";
const financials = { period_end: end, basis: "CFS", revenue_ttm: 2953698229948, revenue_ytd: 2352691685234 };
const fixture = { corp_code: "cos", period_end: end, financials, basis: "CFS", owners_net_income: lastIncome };
const ttm = { end, cash: 98806843668, capex: 308031192223, lease: 20809286725, outside_interest: 0 };
const sourceHistory = { corp_code: "cos", basis: "CFS", ttm };
const trailing = marketTrailingPeriod(fixture, sourceHistory);
close(trailing.margin, 0.07377179520970771);
close(trailing.cash, ttm.cash);
assert.equal(marketTrailingPeriod({ ...fixture, owners_net_income: -1 }, sourceHistory).margin, null);
for (const change of [{ revenue_ttm: null }, { period_end: "2025-09-30" }, { basis: "OFS" }]) {
  assert.equal(marketTrailingPeriod({ ...fixture, financials: { ...financials, ...change } }, sourceHistory).margin, null);
}
for (const change of [{ basis: "OFS" }, { corp_code: "different" }, { ttm: { ...ttm, end: "2025-12-31" } }]) {
  assert.equal(marketTrailingPeriod(fixture, { ...sourceHistory, ...change }).cash, undefined);
}
assert.equal(marketTrailingPeriod({ ...fixture, method: "annual" }, { ...sourceHistory, annual: [{ end, cash: 200 }] }).cash, 200);
// Lotte Tour Development, 2025Q4–2026Q3. Valuation uses the owners' share,
// while the quarterly performance table includes non-controlling interests.
const lotte = {
  basis: "CFS", period_end: end, net_income: 44198135189, owners_net_income: 44335843965,
  financials: { basis: "CFS", period_end: end, revenue_ttm: 726198912594,
    operating_income_ttm: 155743434526, operating_income_ytd: 111511502834 }
};
const actual = marketTrailingPeriod(lotte);
assert.equal(actual.operating_income, 155743434526);
assert.equal(actual.net_income, 44198135189);
assert.equal(actual.income, 44335843965);
close(actual.margin, 44335843965 / 726198912594);
for (const change of [{ basis: "OFS" }, { period_end: "2025-09-30" }, { operating_income_ttm: null }]) {
  assert.equal(marketTrailingPeriod({ ...lotte, financials: { ...lotte.financials, ...change } }).operating_income, null);
}
const earnings = reverseDiscountedEarnings(cap, lastIncome, 10, 3, trailing.margin, shares);
close(earnings.growthPct, 10.444220447126163);
close(earnings.incomePV + earnings.terminalPV, cap);
close(earnings.future[2].income / 1e8, 2935.522795269499);
close(earnings.future[0].revenue / 1e8, 32621.889844266327);
close(presentValue(earnings.future.map(row => row.eps), 0.1, 0.03), 344000);
const alternate = reverseDiscountedEarnings(cap, lastIncome, 10, 3, 0.0585, null);
close(alternate.future[0].income, earnings.future[0].income);
close(alternate.future[0].revenue, earnings.future[0].income / 0.0585);
assert.equal(alternate.future[0].eps, null);
assert.equal(reverseDiscountedEarnings(cap, lastIncome, 10, 3, null, shares).future[0].revenue, null);
assert.equal(earnings.annualImprovement, null);
for (const missing of [null, undefined, NaN, Infinity, -Infinity]) {
  assert.equal(reverseDiscountedEarnings(cap, missing, 10, 3, 0.05, shares), null);
}
assert.equal(reverseDiscountedEarnings(cap, -50, 3, 3, 0.05, shares), null);
// Price a known recovery path forward, then recover the annual increase.
for (const base of [0, -150, -200, -250]) {
  const path = [1, 2, 3].map(year => base + year * 100);
  const value = presentValue(path, 0.12, 0.02);
  const result = reverseDiscountedEarnings(value, base, 12, 2, 0.05, 10);
  close(result.annualImprovement, 100);
  assert.equal(result.growthPct, null);
  close(result.incomePV + result.terminalPV, value);
  result.future.forEach((row, i) => {
    close(row.income, path[i]);
    close(row.eps, path[i] / 10);
    if (path[i] > 0) close(row.revenue, path[i] / 0.05);
    else assert.equal(row.revenue, null);
  });
}
// L&F (066970) at 75,400 won. A margin assumption affects only profitable years' sales.
const lfShares = 40688021, lfCap = 75400 * lfShares;
const lf = reverseDiscountedEarnings(lfCap, -238598441606, 10, 3, null, lfShares);
const lfWithMargin = reverseDiscountedEarnings(lfCap, -238598441606, 10, 3, 0.05, lfShares);
close(lf.annualImprovement, 165844443915.47);
assert.equal(lf.future.find(row => row.income > 0).year, 2);
close(presentValue(lf.future.map(row => row.eps), 0.1, 0.03), 75400);
assert.ok(lf.future.every(row => row.revenue === null));
close(lfWithMargin.annualImprovement, lf.annualImprovement);
assert.equal(lfWithMargin.future[0].revenue, null);
close(lfWithMargin.future[1].revenue, lf.future[1].income / 0.05);
assert.equal(reverseDiscountedEarnings(cap, lastIncome, 3, 3, 0.05, shares), null);
assert.ok(reverseDiscountedEarnings(cap, lastIncome, 10, 2).growthPct > earnings.growthPct);
assert.ok(reverseDiscountedEarnings(cap, lastIncome, 11, 3).growthPct > earnings.growthPct);

// Default to TTM, permit zero and the three-year average as explicit overrides.
const plan = cashflowScenario(trailing, [0, averageThreeYears(annual, "capex")]);
close(plan.base, -230033635280);
close(plan.future[0].fcfe, 77997556943);
close(plan.future[1].fcfe, 77997556943 - 30);
close(plan.future[2].fcfe, plan.base);
assert.equal(averageThreeYears(annual.slice(1), "capex"), null);
assert.equal(cashflowScenario({ ...ttm, capex: null }, []).base, null);
close(cashflowScenario({ ...ttm, capex: null }, [0]).future[0].fcfe, 77997556943);
assert.equal(cashflowScenario({ ...ttm, outside_interest: null }, []).future[0].fcfe, null);
for (const base of [500, 2000, -1, null]) {
  const cash = reverseFcfe(10000, base, 10, 2);
  const discounted = cash.required.reduce((s, val, i) => s + val / 1.1 ** (i + 1), 0);
  close(discounted + cash.terminalPV, 10000);
  if (base === 500) close(cash.growthPct, 19.721117397915666);
  if (!(base > 0)) { assert.equal(cash.growthPct, null); close(cash.required[0], 800); }
}
assert.equal(reverseFcfe(1000, 50, 10, 10), null);

const metrics = read("valuation_metrics").metrics;
const histories = read("valuation_history").companies;
const quotes = read("market_sum").stocks.map(row => ({ ...row, valuationMetrics: metrics[row.code] }));
const samsung = quotes.find(q => q.code === "005930");
const preferred = quotes.find(q => q.code === "005935");
const expectedCap = [samsung, preferred].reduce((s, q) => s + q.current_price * q.listed_shares_exact, 0);
assert.equal(issuerMarketCap(samsung, quotes), expectedCap);
assert.equal(issuerMarketCap(preferred, quotes), expectedCap);
assert.equal(issuerMarketCap(samsung, [samsung]), null);
const history = histories["214450"];
const skipped = marketAnnualHistory(metrics["214450"], { ...history, annual: history.annual.filter((_, i) => i !== 1) }, []);
assert.equal(skipped.length, 3);
assert.equal(skipped[1].income, undefined);
assert.equal(marketAnnualHistory(metrics["214450"], { ...history, basis: "OFS" }, []).length, 0);
let count = 0, recoveries = 0;
const periods = new Map();
for (const stock of quotes) {
  const m = stock.valuationMetrics;
  if (!context.applyValuationMetrics(stock, { metrics }, periods).valuationEligible) continue;
  const cap = issuerMarketCap(stock, quotes);
  if (!cap) continue;
  const rows = marketAnnualHistory(m, histories[m.financial_ticker], []);
  const period = marketTrailingPeriod(m, histories[m.financial_ticker]);
  const res = reverseThreeYearEarnings(cap, m.owners_equity, 10, 1, m.roe_pct, rows, period.margin);
  close(res.future[2].equity / 1.1 ** 3, cap);
  const discounted = reverseDiscountedEarnings(cap, m.owners_net_income, 10, 3, res.margin);
  close(presentValue(discounted.future.map(row => row.income), 0.1, 0.03), cap);
  if (m.owners_net_income <= 0) {
    assert.ok(discounted.annualImprovement > 0);
    assert.ok(discounted.future[2].income > 0);
    recoveries++;
  }
  const cf = reverseFcfe(cap, cashflowScenario(period, []).base, 10, 2);
  close(cf.required.reduce((s, f, i) => s + f / 1.1 ** (i + 1), cf.terminalPV), cap);
  count++;
}
assert.ok(count > 0);
console.log(`Market expectations passed for ${count} quoted securities including ${recoveries} recoveries.`);
