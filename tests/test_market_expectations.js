const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const context = { console, Intl };
vm.createContext(context);
const source = fs.readFileSync("script.js", "utf8").split("\nbindFeatureControls();")[0];
vm.runInContext(source, context);
const { reverseThreeYearEarnings, issuerMarketCap, marketAnnualHistory, reverseFcfe, cashflowScenario } = context;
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
  const cf = reverseFcfe(cap, cashflowScenario(rows, []).base, 10, 2);
  close(cf.required.reduce((s, f, i) => s + f / 1.1 ** (i + 1), cf.terminalPV), cap);
  count++;
}
assert.ok(count > 0);
console.log(`Market expectations passed for ${count} eligible quoted securities.`);
