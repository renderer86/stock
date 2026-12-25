const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

// Load the actual dashboard functions while leaving browser event binding to
// the browser. Fix the clock so archived reporting-period tests are repeatable.
class SnapshotDate extends Date {
  constructor(...args) { super(...(args.length ? args : ["2026-11-28T00:00:00Z"])); }
}
const context = { console, Intl, Date: SnapshotDate };
vm.createContext(context);
const script = fs.readFileSync("script.js", "utf8").split("\nbindFeatureControls();")[0];
vm.runInContext(script + "\nglobalThis.api = { applyValuationMetrics, requiredValuationPeriod, inferRoeRange, getFilteredStocks, state, enrichStock, renderTable, renderFairValuePanel, renderPositionRiskPanel, loadStocks, prepareValuationStocks, getValuationRows, VALUATION_PAGE_SIZE };", context);
const api = context.api;
for (const [stamp, expected] of [
  ["2026-01-01", "2025-09-30"], ["2026-04-15", "2025-12-31"],
  ["2026-05-15", "2026-03-31"], ["2026-11-28", "2026-09-30"]
]) {
  assert.equal(api.requiredValuationPeriod(new Date(`${stamp}T00:00:00Z`)), expected);
}
const payload = JSON.parse(fs.readFileSync("data/valuation_metrics.json", "utf8"));
assert.equal(api.requiredValuationPeriod(new Date("2026-11-29T00:00:00Z"), 12, {3:90,6:90,9:90,12:90}), "2026-06-30");
assert.equal(api.requiredValuationPeriod(new Date("2026-11-29T00:00:00Z"), 12, {3:60,6:60,9:60,12:90}), "2026-06-30");
assert.equal(api.requiredValuationPeriod(new Date("2026-11-30T00:00:00Z"), 12, {3:60,6:60,9:60,12:90}), "2026-09-30");
assert.equal(api.applyValuationMetrics({code:"000002"}, {metrics:{"000002":{eligible:true,bps:100,period_end:"2026-06-30",roe_pct:5,reporting_schedule:{3:90,6:90,9:90,12:90}}}}).valuationEligible,true);
assert.equal(api.requiredValuationPeriod(new Date("2026-11-29T00:00:00Z"), 11), "2026-08-31");
const novemberFiscal = api.applyValuationMetrics({ code: "000001" }, { metrics: {
  "000001": { eligible: true, bps: 100, period_end: "2026-08-31", fiscal_month: 11, roe_pct: 15 }
} });
assert.equal(novemberFiscal.valuationEligible, true);
const market = JSON.parse(fs.readFileSync("data/market_sum.json", "utf8"));
api.state.rawStocks = market.stocks.map(stock => api.applyValuationMetrics(stock, payload));
const hyosung = api.state.rawStocks.find(stock => stock.code === "298000");
assert.equal(hyosung.valuationEligible, true);
assert.ok(hyosung.roe < 0);
assert.ok(api.enrichStock(hyosung).fairPriceBase > 0);
assert.equal(api.applyValuationMetrics({ code: "298000", roe: 260.94 }, null).valuationEligible, false);
const stale = api.applyValuationMetrics({ code: "000001", roe: 500 }, { metrics: {
  "000001": { eligible: true, roe_pct: 500, period_end: "2025-12-31" }
}});
assert.equal(stale.valuationEligible, false);
assert.ok(stale.valuationMetrics.quality_reasons.includes("stale_report"));
const filtered = api.getFilteredStocks();
assert.ok(filtered.length > 0);
assert.ok(!filtered.some(stock => stock.code === "298000"));
assert.ok(filtered.every(stock => stock.valuationEligible));
const pharma = api.state.rawStocks.find(stock => stock.code === "214450");
assert.equal(pharma.valuationEligible, true);
assert.ok(filtered.some(stock => stock.code === "214450"));
assert.equal(pharma.roe, 23.139);
assert.ok(api.enrichStock(pharma).fairPriceBase > 0);
for (const stock of api.state.rawStocks) {
  if (!stock.valuationMetrics?.reporting_period_issues?.length) continue;
  assert.equal(stock.valuationEligible, false, stock.code);
  const enriched = api.enrichStock(stock);
  assert.equal(enriched.fairPriceBase, null, stock.code);
  assert.equal(enriched.fairPriceConservative, null, stock.code);
  assert.equal(enriched.fairPriceOptimistic, null, stock.code);
}

const elements = new Map();
context.document = { getElementById(id) {
  if (!elements.has(id)) elements.set(id, { innerHTML: "", textContent: "", querySelectorAll: () => [] });
  return elements.get(id);
}, querySelectorAll: () => [] };
api.renderTable(filtered.slice(0, 3), filtered);
const html = elements.get("roe-table-body").innerHTML;
assert.match(html, /2025-10-01~2026-09-30 TTM/);
assert.doesNotMatch(html, /효성화학/);
assert.match(elements.get("valuation-exclusion-details").innerHTML, /자본잠식/);
assert.doesNotMatch(elements.get("valuation-exclusion-details").innerHTML, /최근 자본잠식/);
const unavailable = api.enrichStock(api.applyValuationMetrics({code:"000001"}, null));
api.renderFairValuePanel(unavailable);
api.renderPositionRiskPanel(unavailable);
assert.match(elements.get("fair-value-panel").innerHTML, /산출 제외/);
assert.match(elements.get("position-risk-panel").innerHTML, /산출 제외/);
// The full quote universe is browsable even when a valuation cannot be calculated.
api.prepareValuationStocks();
const all = api.getValuationRows();
const listedCodes = new Set(market.stocks.map(stock => stock.code));
assert.equal(all.length, market.stocks.length);
assert.equal(all[0].market_cap_krw_100m, Math.max(...market.stocks.map(s => s.market_cap_krw_100m)));
const renderedCodes = [];
for (let page = 0; page * api.VALUATION_PAGE_SIZE < all.length; page++) {
  api.state.valuationPage = page;
  api.renderTable(all, filtered);
  const body = elements.get("roe-table-body").innerHTML;
  const codes = [...body.matchAll(/data-code="([^"]+)"/g)].map(match => match[1]);
  assert.equal(codes.length, Math.min(api.VALUATION_PAGE_SIZE, all.length - renderedCodes.length));
  assert.equal((body.match(/<td\b/g) || []).length, codes.length * 20);
  renderedCodes.push(...codes);
}
assert.deepEqual(new Set(renderedCodes), listedCodes);
assert.equal(elements.get("valuation-next").disabled, true);
for (const marketName of ["KOSPI", "KOSDAQ"]) {
  api.state.valuationMarket = marketName;
  const rows = api.getValuationRows();
  assert.equal(rows.length, market.stocks.filter(stock => stock.market === marketName).length);
  assert.ok(rows.every(stock => stock.market === marketName));
}
api.state.valuationMarket = "all";
api.state.valuationScope = "stocks";
assert.equal(api.getValuationRows().length, market.stocks.filter(s => !/^(etf|etn)$/i.test(s.security_type)).length);
api.state.valuationScope = "screened";
assert.deepEqual(api.getValuationRows().map(s => s.code), filtered.map(s => s.code));
api.state.valuationScope = "eligible";
assert.equal(api.getValuationRows().length, all.filter(s => s.valuationEligible && s.valuationMetrics.eligible).length);
api.state.valuationScope = "all";
for (const condition of ["base", "duration", "conservative"]) {
  api.state.valuationCondition = condition;
  assert.ok(api.getValuationRows().every(stock => stock.valuationEligible));
}
api.state.valuationCondition = "all";
for (const query of [hyosung.name, hyosung.code]) {
  api.state.valuationSearch = query;
  const rows = api.getValuationRows();
  assert.equal(rows.length, 1);
  api.renderTable(rows, filtered);
  assert.equal(api.state.valuationPage, 0);
  assert.match(elements.get("roe-table-body").innerHTML, /최근 자본잠식/);
  assert.match(elements.get("roe-table-body").innerHTML, /return-column/);
}
api.state.valuationSearch = "";
console.log(`Valuation dashboard passed: ${all.length} listings, ${filtered.length} screened, no missing pages.`);

// A low vendor ROE must not prevent a stock with verified DART returns from
// entering the table. Daily price changes affect multiples, not reported ROE.
const dailyQuote = { code: "000001", name: "전 종목 검증", roe: 1, current_price: 200,
  eps: 999, sales_increasing_rate: 999, reserve_ratio: 99999, property_total_krw_100m: 999 };
const dartMetrics = { metrics: { "000001": { eligible: true, roe_pct: 15, roa_pct: 12,
  bps: 100, eps: 10, period_end: "2026-09-30", financials: { assets: 5e9, liabilities: 2e9,
  revenue_yoy_pct: 20, operating_income_yoy_pct: -5 } } } };
const dartStock = api.applyValuationMetrics(dailyQuote, dartMetrics);
assert.equal(dartStock.roe, 15);
assert.equal(dartStock.pbr, 2);
assert.equal(dartStock.per, 20);
assert.equal(dartStock.eps, 10);
assert.equal(dartStock.property_total_krw_100m, 50);
assert.equal(dartStock.sales_increasing_rate, 20);
assert.equal(dartStock.reserve_ratio, null);
assert.equal(api.getFilteredStocks([api.enrichStock(dartStock)]).length, 1);
const repriced = api.applyValuationMetrics({ ...dailyQuote, current_price: 400 }, dartMetrics);
assert.equal(repriced.pbr, 4);
assert.equal(repriced.per, 40);
assert.equal(repriced.roe, 15);
const noQuote = api.applyValuationMetrics({ ...dailyQuote, current_price: null }, dartMetrics);
assert.equal(noQuote.pbr, null);
assert.equal(noQuote.per, null);
api.state.financialNByCode.set("000001", { estimate: { base_years: 7, conservative_years: 5, optimistic_years: 9 } });
const preferred = api.applyValuationMetrics({ ...dailyQuote, code: "000005" }, { metrics: {
  "000005": { ...dartMetrics.metrics["000001"], financial_ticker: "000001" }
} });
assert.equal(api.enrichStock(preferred).estimatedNBase, 7);
assert.equal(api.enrichStock(preferred).nModel.engine, "empirical_persistence");
api.state.financialNByCode.clear();

// Income signs affect the result, never the formula. Disclosure issues still block it.
const lossQuote = (roe, reasons, bps = 100) => api.enrichStock(api.applyValuationMetrics(dailyQuote, {metrics:{
  "000001": { ...dartMetrics.metrics["000001"], eligible: false, bps, roe_pct: roe, quality_reasons: reasons }
}}));
for (const roe of [-99.5, -31.7725, 0, 0.67, 105]) {
  const row = lossQuote(roe, ["continuing_loss", "owners_loss", "material_discontinued_profit"]);
  assert.equal(row.assumedRoeBase, roe);
  assert.equal(row.fairPriceBase, 100 * ((1 + roe / 100) / 1.1) ** row.durationBase);
  assert.ok(Number.isFinite(row.expectedReturnBase));
  assert.ok(Number.isFinite(row.scenarios.base.requiredRoe));
}
for (const reason of ["stale_report", "missing_income", "capital_impairment", "unreconciled_financial_components"]) {
  const blocked = lossQuote(-15, ["owners_loss", reason]);
  assert.equal(blocked.valuationEligible, false);
  assert.equal(blocked.fairPriceBase, null);
  assert.equal(blocked.valuationBlockers[0], reason);
}
assert.equal(lossQuote(-5, ["owners_loss"], 0).valuationEligible, false);
const wiped = lossQuote(-100, ["owners_loss"]);
assert.equal(wiped.scenarios.base.durationStatus, "nonpositive_growth");
assert.equal(wiped.fairPriceBase, null);
assert.equal(wiped.expectedReturnBase, null);
assert.ok(wiped.scenarios.base.requiredRoe > 0);

(async () => {
  const requested = [];
  context.fetch = async (url, options) => {
    requested.push({ url, options });
    const payload = url.startsWith("./data/market_sum.json")
      ? { stocks: [dailyQuote], crawled_at_utc: "2026-11-28T00:00:00Z" }
      : url.startsWith("./data/valuation_metrics.json") ? dartMetrics : {};
    return { ok: true, json: async () => payload };
  };
  for (const name of ["updateLastUpdated", "bindControls", "bindPrioritySortHeaders",
    "bindTableSortHeaders", "renderDashboard", "renderPortfolioBoard"]) context[name] = () => {};
  await api.loadStocks();
  assert.equal(api.state.rawStocks.length, 1);
  assert.equal(api.state.rawStocks[0].roe, 15);
  assert.equal(requested[0].url, "./data/dashboard/quotes.json");
  assert.ok(requested.some(({ url, options }) => url === "./data/market_sum.json" && options.cache === "no-cache"));
  assert.ok(!requested.some(({ url }) => /market_sum_by_roe|fnguide/.test(url)));
  console.log("DART financials and full-market daily quote loading passed.");
})().catch(error => { console.error(error); process.exitCode = 1; });
