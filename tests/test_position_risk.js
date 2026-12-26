const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const context = vm.createContext({ console, Intl });
vm.runInContext(fs.readFileSync("script.js", "utf8").split("\nbindFeatureControls();")[0]
  + "\nglobalThis.api = { state, estimateLongTermReturn, enrichStock, bindControls };", context);
const a = context.api;
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
const quote = { code: "000001", name: "수익률 검증", pbr: 2, roe: 20, current_price: 200,
  valuationEligible: true, valuationMetrics: { bps: 100, period_end: "2026-09-30" } };
a.state.financialNByCode.set(quote.code, { estimate: { conservative_years: 8, base_years: 10, optimistic_years: 12 } });
close(a.estimateLongTermReturn(quote, { assumedRoe: 20, durationYears: 10 }), 11.96395898441689);
assert.equal(a.estimateLongTermReturn({ ...quote, valuationEligible: false }, { assumedRoe: 20, durationYears: 10 }), null);
assert.equal(a.estimateLongTermReturn(quote, { assumedRoe: 20, durationYears: 0 }), null);
const stock = a.enrichStock(quote);
a.state.discountRate = 15;
close(a.enrichStock(quote).expectedReturnBase, stock.expectedReturnBase);
a.state.discountRate = 10;
const belowBook = a.enrichStock({ ...quote, pbr: 0.8, current_price: 80 });
assert.equal(belowBook.marketImpliedN, null);
assert.equal(belowBook.marketImpliedDuration.status, "above_required");
close(belowBook.expectedReturnBase, (1.2 / (0.8 ** 0.1) - 1) * 100);
assert.ok(belowBook.expectedReturnLow <= belowBook.expectedReturnHigh);
assert.equal("kellyRatioBase" in belowBook, false);


// The table and the overview must work without the retired detail cards and settings.
const html = fs.readFileSync("index.html", "utf8");
const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(match => match[1]));
assert.doesNotMatch(html, /duration-panel|fair-value-panel|position-risk-panel|필터 및 기본 가정/);
const links = [...html.matchAll(/data-calculation="([^"]+)"/g)].map(match => match[1]);
assert.deepEqual(links, ["market-expectations-title", "market-history-title", "owner-earnings-title", "annual-history-title"]);
for (const id of links) assert.ok(ids.has(id), id);
const bound = new Set();
context.document = { getElementById(id) {
  assert.ok(ids.has(id), id);
  return { value: "", addEventListener() { bound.add(id); } };
} };
a.bindControls();
for (const id of ["valuation-market", "valuation-scope", "valuation-condition", "valuation-search",
  "valuation-prev", "valuation-next", "valuation-page"]) assert.ok(bound.has(id), id);
console.log("Long-term returns, remaining shortcuts and valuation table bindings passed.");
