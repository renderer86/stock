const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const context = { console, Intl };
vm.createContext(context);
const source = fs.readFileSync("script.js", "utf8").split("\nbindFeatureControls();")[0];
vm.runInContext(source, context);
const { reverseThreeYearEarnings, reverseDiscountedEarnings, issuerMarketCap, marketAnnualHistory, reverseFcfe, cashflowScenario } = context;
const close = (a, b) => assert.ok(Math.abs(a - b) < Math.max(1, Math.abs(b)) * 1e-10, `${a} != ${b}`);
const read = name => JSON.parse(fs.readFileSync(`data/${name}.json`, "utf8"));
const annual = [
  { income: 10, revenue: 100, cash: 60, capex: 10, lease: 2, outside_interest: 1 },
  { income: 10, revenue: 200, cash: 90, capex: 70, lease: 2, outside_interest: 1 },
  { income: 40, revenue: 300, cash: 120, capex: 10, lease: 2, outside_interest: 1 }
];
const model = reverseThreeYearEarnings(1000, 800, 10, 1, 15, annual);
close(model.totalIncome, 531);
close(model.margin, 0.1);
close(model.future.reduce((s, r) => s + r.income, 0), 531);
close(model.future[2].equity, 1331);
close(model.future[2].pbr, 1);
close(model.future[2].revenue, model.future[2].income * 10);
close(reverseThreeYearEarnings(1000, 800, 10, model.impliedPbr, 15, annual).requiredRoe, 15);
assert.equal(reverseThreeYearEarnings(1000, 800, 10, 0, 15, annual), null);
assert.equal(reverseThreeYearEarnings(1000, 800, 10, 1, 15, annual.slice(1)).future[0].revenue, null);
assert.equal(reverseThreeYearEarnings(100, 800, 10, 1, 15, annual).future[0].revenue, null);

// Independent forward valuation with a year-four perpetuity.
function presentValue(series, r, g) {
  const terminal = series[2] * (1 + g) / (r - g);
  return series[0] / (1 + r) + series[1] / (1 + r) ** 2 + (series[2] + terminal) / (1 + r) ** 3;
}
// COSMAX, 2026-12 snapshot. Keep amounts in won, including the TTM numerator.
const shares = 11349509;
const cap = 344000 * shares;
const lastIncome = 217899620931;
const earnings = reverseDiscountedEarnings(cap, lastIncome, 10, 3, 0.04194005341327407, shares);
close(earnings.growthPct, 10.444220447126163);
close(earnings.incomePV + earnings.terminalPV, cap);
close(earnings.future[2].income / 1e8, 2935.522795269499);
close(earnings.future[0].revenue / 1e8, 57381.31406821659);
close(presentValue(earnings.future.map(row => row.eps), 0.1, 0.03), 344000);
const alternate = reverseDiscountedEarnings(cap, lastIncome, 10, 3, 0.0585, null);
close(alternate.future[0].income, earnings.future[0].income);
close(alternate.future[0].revenue, earnings.future[0].income / 0.0585);
assert.equal(alternate.future[0].eps, null);
assert.equal(reverseDiscountedEarnings(cap, lastIncome, 10, 3, null, shares).future[0].revenue, null);
assert.equal(reverseDiscountedEarnings(cap, 0, 10, 3, 0.05, shares), null);
assert.equal(reverseDiscountedEarnings(cap, -50, 10, 3, 0.05, shares), null);
assert.equal(reverseDiscountedEarnings(cap, lastIncome, 3, 3, 0.05, shares), null);
assert.ok(reverseDiscountedEarnings(cap, lastIncome, 10, 2).growthPct > earnings.growthPct);
assert.ok(reverseDiscountedEarnings(cap, lastIncome, 11, 3).growthPct > earnings.growthPct);

// A lumpy project counts once, averaged over three years. A 0 override is intentional.
const plan = cashflowScenario(annual, [0, 80]);
close(plan.base, 57);
close(plan.future[0].fcfe, 87);
close(plan.future[1].fcfe, 7);
close(plan.future[2].fcfe, 57);
assert.equal(cashflowScenario(annual.slice(1), []).future[0].fcfe, null);
assert.equal(cashflowScenario([{...annual[0], capex: null}, ...annual.slice(1)], []).base, null);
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
let count = 0;
for (const stock of quotes) {
  const m = stock.valuationMetrics;
  if (!m?.eligible) continue;
  const cap = issuerMarketCap(stock, quotes);
  if (!cap) continue;
  const rows = marketAnnualHistory(m, histories[m.financial_ticker], []);
  const res = reverseThreeYearEarnings(cap, m.owners_equity, 10, 1, m.roe_pct, rows);
  close(res.future[2].equity / 1.1 ** 3, cap);
  const discounted = reverseDiscountedEarnings(cap, m.owners_net_income, 10, 3, res.margin);
  if (m.owners_net_income > 0) {
    close(presentValue(discounted.future.map(row => row.income), 0.1, 0.03), cap);
  } else {
    assert.equal(discounted, null);
  }
  const cf = reverseFcfe(cap, cashflowScenario(rows, []).base, 10, 2);
  close(cf.required.reduce((s, f, i) => s + f / 1.1 ** (i + 1), cf.terminalPV), cap);
  count++;
}
assert.ok(count > 0);
console.log(`Market expectations passed for ${count} eligible quoted securities.`);
