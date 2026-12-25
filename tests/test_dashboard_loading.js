const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const vm = require("node:vm");

const script = fs.readFileSync("script.js", "utf8").split("\nbindFeatureControls();")[0];
const elements = new Map();
function element(id) {
  if (!elements.has(id)) elements.set(id, {
    querySelectorAll: () => [], classList: { toggle() {} }, innerHTML: "", value: ""
  });
  return elements.get(id);
}
const context = {
  Intl, setTimeout, console,
  document: { getElementById: element, querySelector: element, querySelectorAll: () => [] }
};
vm.createContext(context);
vm.runInContext(script + "\nglobalThis.stateRef = state;", context);
for (const name of ["updateLastUpdated", "bindControls", "bindPrioritySortHeaders", "bindTableSortHeaders",
  "loadWorkspaceData", "renderBrokerReports", "renderMarketHistory", "renderMarketExpectations",
  "renderDurationPanel", "renderPositionRiskPanel", "renderFairValuePanel", "renderValuationOverview"]) {
  context[name] = () => {};
}
const state = context.stateRef;
const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
const tick = () => new Promise(resolve => setImmediate(resolve));

async function verify(directory) {
  execFileSync(process.platform === "win32" ? "python" : "python3", ["-c",
    "import sys; from pathlib import Path; from scripts.build_dashboard_views import build; build(Path('data'), Path(sys.argv[1]))",
    directory]);
  const requests = [];
  const inputs = Promise.withResolvers();
  const firstDetail = Promise.withResolvers();
  const selected = [];
  context.renderSelectedSummary = stock => selected.push(stock.code);
  context.fetch = async (url, { cache }) => {
    const file = url.replace("./data/dashboard/", "");
    requests.push(file);
    assert.equal(cache, file === "quotes.json" ? "no-cache" : "force-cache");
    if (file.endsWith("/valuation.json")) await inputs.promise;
    if (file.endsWith("/93.json")) await firstDetail.promise;
    return { ok: true, json: () => read(path.join(directory, file)) };
  };
  state.activeWorkspace = "valuation";
  state.selectedCode = "005930";
  const loading = context.loadStocks();
  await tick();
  assert.equal(requests.length, 2);
  assert.equal(requests[0], "quotes.json");
  assert.match(requests[1], /^[a-f0-9]+\/valuation.json$/);
  const body = element("roe-table-body");
  assert.match(body.innerHTML, /삼성전자/);
  assert.match(body.innerHTML, /재무 지표 준비 중/);
  state.valuationSearch = "엘앤씨 바이오";
  context.refreshValuationTable();
  assert.match(body.innerHTML, /엘앤씨바이오/);
  assert.doesNotMatch(body.innerHTML, /삼성전자/);
  assert.equal(requests.length, 2);
  inputs.resolve();
  await loading;
  assert.equal(state.valuationLoading, false);
  assert.match(body.innerHTML, /엘앤씨바이오/);
  assert.doesNotMatch(body.innerHTML, /재무 지표 준비 중/);
  state.selectedCode = "290650";
  context.renderDashboard();
  await tick();
  firstDetail.resolve();
  await tick();
  assert.deepEqual(selected, ["290650"], "late responses must not overwrite a newer selection");
  assert.equal(requests.length, 4);

  const market = read("data/market_sum.json");
  const full = read("data/valuation_metrics.json");
  assert.deepEqual(state.rawStockByCode.get("290650").valuationMetrics.financials, full.metrics["290650"].financials);
  assert.deepEqual(state.valuationHistory["290650"], read("data/valuation_history.json").companies["290650"]);
  assert.deepEqual(state.investmentScreenByCode.get("290650"), read("data/investment_screens.json").results["290650"]);
  state.financialNByCode = context.buildFinancialNMap(read("data/financial_n_estimates.json"));
  state.dartMajorByCode = context.buildDartMajorMap(read("data/dart_major_holders.json"));
  const periods = new Map();
  assert.equal(state.valuationStocks.length, market.stocks.length);
  for (const [index, quote] of market.stocks.entries()) {
    const expected = context.valuationRow(context.applyValuationMetrics(quote, full, periods));
    const actual = state.valuationStocks[index];
    for (const key of ["code", "name", "current_price", "market", "market_cap_krw_100m", "valuationEligible",
      "valuationBlockers", "roe", "roa", "pbr", "per", "reporterNames", "marketImpliedN", "scenarios"]) {
      assert.deepEqual(actual[key], expected[key], quote.code + " " + key);
    }
  }
  console.log("Search during loading, rapid stock selection and valuation parity passed for", market.stocks.length, "quotes.");
}

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "valuation-views-"));
verify(directory).catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => fs.rmSync(directory, { recursive: true, force: true }));
