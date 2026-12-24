const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const legacy = {
  conservative: { assumedRoe: 12, durationYears: 3 },
  base: { assumedRoe: 16, durationYears: 6, rationale: '<img src=x onerror="alert(1)">', reviewTrigger: "계약 감소" },
  optimistic: { assumedRoe: 20, durationYears: 10 }
};
const writes = [];
const elements = new Map();
const element = id => {
  if (!elements.has(id)) elements.set(id, { dataset: {}, innerHTML: "", querySelectorAll: () => [],
    replaceChildren() { this.innerHTML = ""; } });
  return elements.get(id);
};
const context = { console, Intl, document: { getElementById: element, querySelectorAll: () => [] },
  localStorage: {
    getItem: key => key === "value-dashboard-valuation-scenarios-v1"
      ? JSON.stringify({ 192820: legacy, "00088K": legacy }) : null,
    setItem: key => writes.push(key), removeItem: key => writes.push(key)
  } };
vm.createContext(context);
vm.runInContext(fs.readFileSync("script.js", "utf8").split("\nbindFeatureControls();")[0]
  + "\nglobalThis.api = { state, enrichStock, comparisonStock, beginValuationComparison, loadValuationScenarios, renderFairValuePanel, renderValuationOverview, renderTable, renderPortfolioBoard, matchesValuationComparison };", context);
const a = context.api;
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
const bps = 56259.91169380103;
const quote = { code: "192820", name: "코스맥스", pbr: 344000 / bps, roe: 39.7664, current_price: 344000,
  valuationEligible: true, valuationMetrics: { bps, period_end: "2026-09-30",
    clean_roe_history: [{ roe: 12 }, { roe: 20 }] } };
a.state.rawStocks = [quote];
a.state.financialNByCode.set(quote.code, { estimate: { conservative_years: 1, base_years: 1.6, optimistic_years: 3 } });
const automatic = a.enrichStock(quote);
const original = JSON.stringify(automatic);

// Previously saved assumptions remain readable but never drive new calculations.
assert.equal(a.state.previousScenarios.get("00088K").base.durationYears, 6);
assert.equal(automatic.scenarioMode, "automatic");
close(automatic.fairPriceBase, 82530.6368603091);
assert.equal(automatic.expectedReturnBase.toFixed(2), "-54.93");
a.renderFairValuePanel(automatic);
assert.doesNotMatch(element("fair-value-panel").innerHTML, /<img src=x|valuation-scenario-form/);
assert.match(element("fair-value-panel").innerHTML, /&lt;img src=x/);
assert.match(element("fair-value-panel").innerHTML, /계약 감소/);

a.renderValuationOverview(automatic);
const preview = a.beginValuationComparison(automatic);
preview.inputs.base.assumedRoe = "30";
preview.inputs.base.durationYears = "10";
const ten = a.comparisonStock(automatic);
assert.equal(ten.scenarioMode, "preview");
close(ten.fairPriceBase, 299023.7734461229);
close(ten.gapRateBase, (ten.fairPriceBase / 344000 - 1) * 100);
close(ten.expectedReturnBase, 8.469443660019206);
close(ten.requiredNBase, 10.83876175534841);
close(ten.durationGapBase, 10 - ten.requiredNBase);
close(ten.scenarios.base.requiredRoe, 31.834362908886593);
close(ten.returnSpreadBase, ten.expectedReturnBase - 10);
a.renderValuationOverview(automatic);
assert.match(element("valuation-overview-basis").innerHTML, /10.84년/);
assert.match(element("valuation-overview-mode").textContent, /임시 비교/);
assert.equal(element("overview-automatic").hidden, false);
a.renderTable([automatic], [automatic]);
assert.match(element("roe-table-body").innerHTML, /82,531원/);
assert.doesNotMatch(element("roe-table-body").innerHTML, /299,024원/);

preview.inputs.base.durationYears = "11";
const eleven = a.comparisonStock(automatic);
assert.equal(eleven.expectedReturnBase.toFixed(2), "10.27");
for (const filter of ["duration", "base"]) {
  a.state.valuationCondition = filter;
  assert.equal(a.matchesValuationComparison(ten), false);
  assert.equal(a.matchesValuationComparison(eleven), true);
}
a.state.valuationCondition = "conservative";
assert.equal(a.matchesValuationComparison(eleven), false);
a.state.valuationCondition = "all";
preview.rate = 12;
const higherRate = a.comparisonStock(automatic);
close(higherRate.fairPriceBase, bps * (1.3 / 1.12) ** 11);
close(higherRate.expectedReturnBase, eleven.expectedReturnBase);
close(higherRate.returnSpreadBase, eleven.expectedReturnBase - 12);
close(higherRate.requiredNBase, Math.log(quote.pbr) / Math.log(1.3 / 1.12));
close(higherRate.marketImpliedN, automatic.marketImpliedN);
assert.equal(a.state.discountRate, 10);
assert.equal(JSON.stringify(automatic), original);
assert.equal(JSON.stringify(a.enrichStock(quote)), original);

// Above-required ROE cannot explain a below-book price for a positive horizon.
preview.rate = 10;
const belowBook = a.comparisonStock(a.enrichStock({ ...quote, pbr: 0.8, current_price: 0.8 * bps }));
assert.equal(belowBook.marketImpliedN, null);
assert.equal(belowBook.requiredNBase, null);
assert.equal(belowBook.durationGapBase, null);
assert.equal(belowBook.durationBase, 11);
assert.equal(a.enrichStock({ ...quote, valuationEligible: false }).fairPriceBase, null);
preview.inputs.base.assumedRoe = 11;
close(a.comparisonStock(automatic).requiredNBase, Math.log(quote.pbr) / Math.log(1.11 / 1.10));
preview.inputs.base = { assumedRoe: -10, durationYears: 7 };
const stress = a.comparisonStock(automatic);
assert.equal(stress.requiredNBase, null);
assert.equal(stress.fairPriceLow, stress.fairPriceBase);
close(stress.gapRateHigh, Math.max(stress.gapRateBase, stress.gapRateConservative, stress.gapRateOptimistic));
a.renderFairValuePanel(stress);
assert.match(element("fair-value-panel").innerHTML, /적정가 순서가 다릅니다/);
for (const [field, bad] of [["assumedRoe", ""], ["assumedRoe", "Infinity"],
  ["assumedRoe", [12]], ["durationYears", 0], ["durationYears", 31], ["durationYears", "Infinity"]]) {
  preview.inputs.base = { ...legacy.base, [field]: bad };
  assert.equal(a.comparisonStock(automatic), null);
}
a.renderValuationOverview(automatic);
assert.equal(element("valuation-overview-prices").hidden, true);
assert.match(element("valuation-overview-basis").innerHTML, /입력하세요/);
const other = a.enrichStock({ ...quote, code: "000002" });
assert.equal(a.comparisonStock(other), other);
a.renderValuationOverview(other);
assert.equal(a.state.valuationPreview, null);
a.renderValuationOverview(automatic);
assert.equal(a.comparisonStock(automatic), automatic);
assert.equal(element("valuation-overview-prices").hidden, false);
assert.equal(element("overview-automatic").hidden, true);

// A loss has a valid forward price even when no nonnegative duration explains the premium.
const loss = a.enrichStock({ ...quote, roe: -31.7725, valuationMetrics: {
  ...quote.valuationMetrics, eligible: false, quality_reasons: ["owners_loss"]
} });
a.renderValuationOverview(loss);
assert.equal(element("valuation-overview-prices").hidden, false);
assert.match(element("valuation-overview-basis").innerHTML, /설명 불가/);
assert.match(element("valuation-overview-basis").innerHTML, /장부가치보다 높은 현재가/);
assert.match(element("valuation-overview-inputs").innerHTML, /지배주주 순이익/);
assert.equal(loss.requiredNBase, null);
assert.ok(loss.scenarios.base.requiredRoe > 0);
assert.ok(loss.expectedReturnBase < 0);
a.renderTable([loss], []);
assert.match(element("roe-table-body").innerHTML, /설명 불가/);
assert.match(element("roe-table-body").innerHTML, /-31.77%/);
const decreasing = a.enrichStock({ ...loss, pbr: 0.8, current_price: 0.8 * bps });
assert.ok(decreasing.requiredNBase > 0);
a.renderValuationOverview(decreasing);
assert.match(element("valuation-overview-basis").innerHTML, /줄어드는 기간/);
const noPrice = a.enrichStock({ ...loss, pbr: null, current_price: null });
assert.ok(noPrice.fairPriceBase > 0);
a.renderValuationOverview(noPrice);
assert.match(element("valuation-overview-basis").innerHTML, /자료 부족/);
assert.doesNotMatch(element("valuation-overview-basis").innerHTML, /설명 불가/);

a.state.portfolioData = { holdings: [
  { code: quote.code, name: quote.name, position: "CF", type: "stock", weight_pct: 90 },
  { code: "CASH", name: "현금", position: "GK", type: "cash", weight_pct: 10 }
] };
a.renderPortfolioBoard();
const board = element("portfolio-board").innerHTML;
assert.match(board, /코스맥스/);
assert.match(board, /주식 90.0%/);
assert.match(board, /현금 10.0%/);
assert.doesNotMatch(board, /수익률|수렴 기간|적정가/);
assert.deepEqual(writes, []);
context.localStorage.getItem = () => "not-json";
assert.equal(a.loadValuationScenarios().size, 0);
context.localStorage.getItem = () => JSON.stringify({ [quote.code]: { ...legacy, base: { durationYears: 5 } } });
assert.equal(a.loadValuationScenarios().size, 0);
console.log("Scenario comparison, duration and return thresholds, reset, read-only legacy data and portfolio isolation passed.");
