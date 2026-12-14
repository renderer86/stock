const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const elements = new Map();
function element(id) {
  if (!elements.has(id)) elements.set(id, { dataset: {} });
  return elements.get(id);
}
const context = {
  console, Intl,
  document: { getElementById: element, querySelector: () => null }
};
vm.createContext(context);
const script = fs.readFileSync("script.js", "utf8").split("\nbindFeatureControls();")[0];
vm.runInContext(script + "\nglobalThis.api = { state, loadWorkspaceData, renderBrokerReports, updateBrokerPager, renderValuationOverview };", context);
const { state, loadWorkspaceData, renderBrokerReports, updateBrokerPager, renderValuationOverview } = context.api;
const row = {
  id: "98599", date: "2026-12-01", title: "제목 <script>", broker: "대신증권",
  summary: "A & B", target_price: 390000, opinion: "Buy", opinion_type: "buy",
  pdf_url: "https://stock.pstatic.net/stock-research/company/15/20261201_company_16721000.pdf"
};
const data = {
  window_days: 90, crawled_at_utc: "2026-12-13T01:00:00Z",
  reports: {
    "192820": [row, { ...row, id: "98580", pdf_url: null },
      { ...row, id: "98496", pdf_url: "javascript:alert(1)" }]
  }
};
state.rawStockByCode.set("192820", { code: "192820", name: "코스맥스" });
state.rawStockByCode.set("000001", { code: "000001", name: "다른 종목" });

(async () => {
  const list = element("broker-report-list");
  const status = element("broker-report-status");
  let resolve;
  context.fetch = () => new Promise(done => { resolve = done; });
  state.selectedCode = "000001";
  const loading = loadWorkspaceData("valuation");
  state.selectedCode = "192820";
  renderBrokerReports();
  assert.match(status.textContent, /불러오는 중/);
  resolve({ ok: true, json: async () => data });
  await loading;
  assert.equal(element("broker-pager").hidden, false);
  assert.match(element("broker-reports-source").href, /192820\/research$/);
  assert.equal(list.hidden, false);
  assert.equal(list.tabIndex, 0);
  assert.ok(list.innerHTML.includes(`href="${row.pdf_url}"`));
  assert.match(list.innerHTML, /390,000원/);
  assert.match(list.innerHTML, /A &amp; B/);
  assert.doesNotMatch(list.innerHTML, /<script>|javascript:/);
  assert.match(list.innerHTML, /192820\/research\/98580"/);
  assert.match(list.innerHTML, /192820\/research\/98496"/);
  list.childElementCount = 3;
  list.firstElementChild = { getBoundingClientRect: () => ({ height: 92 }) };
  updateBrokerPager(list, 2);
  assert.equal(element("broker-range").textContent, "2–3 / 3");
  assert.equal(element("broker-next").disabled, true);
  renderBrokerReports();
  assert.equal(list.scrollTop, 92);
  list.childElementCount = 0;
  list.firstElementChild = null;
  state.selectedCode = "000001";
  renderBrokerReports();
  assert.equal(list.scrollTop, 0);
  assert.equal(list.innerHTML, "");
  assert.equal(list.hidden, true);
  assert.equal(element("broker-pager").hidden, true);
  assert.match(status.textContent, /90일간/);
  state.featureData.research = { _unavailable: true };
  renderBrokerReports();
  assert.match(status.textContent, /불러오지 못했습니다/);
  assert.match(element("broker-reports-source").href, /000001\/research$/);
  state.selectedCode = null;
  renderBrokerReports();
  assert.equal(element("broker-reports").hidden, true);

  const prices = element("valuation-overview-prices");
  const basis = element("valuation-overview-basis");
  const buttons = ["conservative", "base", "optimistic"].map(key => ({
    dataset: { overviewScenario: key },
    setAttribute(name, value) { this[name] = value; },
    addEventListener(name, action) { this[name] = action; }
  }));
  prices.querySelectorAll = () => buttons;
  prices.replaceChildren = () => { prices.innerHTML = ""; };
  const scenario = (fairPrice, durationYears) => ({
    fairPrice, params: { durationYears, assumedRoe: 23, discountRate: 10 }
  });
  const stock = { ...state.rawStockByCode.get("192820"), current_price: 344000,
    valuationEligible: true, scenarios: {
      conservative: scenario(50000, 1), base: scenario(75000, 2), optimistic: scenario(100000, 3)
    } };
  renderValuationOverview(stock);
  assert.equal(element("selected-workbench-name").textContent, "코스맥스");
  assert.equal(element("selected-quote-price").textContent, "344,000원");
  assert.match(prices.innerHTML, /75,000원/);
  assert.equal(buttons[1]["aria-pressed"], "true");
  buttons[2].click();
  assert.match(basis.innerHTML, /3.0년/);
  renderValuationOverview({ ...stock, scenarioMode: "manual" });
  assert.equal(element("valuation-overview-mode").textContent, "직접 설정");
  assert.equal(buttons[2]["aria-pressed"], "true");
  renderValuationOverview({ ...stock, code: "000001" });
  assert.equal(buttons[1]["aria-pressed"], "true");
  renderValuationOverview(null);
  assert.equal(prices.hidden, true);
  assert.equal(prices.innerHTML, "");
  console.log("Broker reports passed for stock switches, PDF links, safe fallbacks and scrolling.");
})().catch(error => { console.error(error); process.exitCode = 1; });
