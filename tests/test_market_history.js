const fs = require("node:fs");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const env = vm.createContext({console, Intl});
vm.runInContext(fs.readFileSync("script.js", "utf8").split("\nbindFeatureControls();")[0], env);
vm.runInContext(fs.readFileSync("assets/market-history.js", "utf8"), env);
const {historyColumns, historyMarkup} = env;

const sample = {sales: 730, cost: 365, ar: 30, inv: 15, ap: 55, buyPpe: 40, sellPpe: 10};
const annual = historyColumns({2024: sample, 2025: sample}, false);
assert.equal(annual[0].ccc, null);
assert.equal(annual[1].ccc, -25);
assert.equal(annual[1].netPpe, -30);
assert.equal(annual[1].payroll, null);
assert.equal(annual[1].da, null);
for (const failed of [{ap: undefined, apOther: 100}, {cost: 0}, {inv: -1}, {sales: null}]) {
  assert.equal(historyColumns({2024: sample, 2025: {...sample, ...failed}}, false)[1].ccc, null);
}
assert.equal(historyColumns({2023: sample, 2025: sample}, false)[1].ccc, null);
const periods = {"2025Q4": sample, "2026Q1": sample, "2026Q2": sample, "2026Q3": sample};
assert.equal(historyColumns(periods, true)[3].ccc, -6.25);
delete periods["2026Q2"];
assert.equal(historyColumns(periods, true)[2].ccc, null);

function issuer(ticker) {
  return JSON.parse(fs.readFileSync("data/market_history/" + ticker.slice(-3,-1) + ".json"))[ticker];
}
for (const [ticker, fy, previous, current] of [["290650", 490.1, 521.3, 345.2], ["214450", 199.6, 189.8, 234.7]]) {
  const data = issuer(ticker);
  const y = historyColumns(data.annual, false).find(r => r.period === "2025");
  const q = historyColumns(data.quarters, true);
  assert.equal(+y.ccc.toFixed(1), fy);
  assert.equal(+q.find(r => r.period === "2025Q3").ccc.toFixed(1), previous);
  assert.equal(+q.find(r => r.period === "2026Q3").ccc.toFixed(1), current);
}
const pharma = issuer("214450");
assert.equal(pharma.annual["2016"].wages, 5731313785);
assert.equal(pharma.annual["2024"].wages, 49460649362);
assert.equal(pharma.annual["2025"].wages, 69695406764);
assert.equal(pharma.annual["2025"].wagesSga, 37394023070);
for (const year of [2022, 2023, 2024, 2025]) {
  for (const field of ["wages", "wagesSga"]) {
    const sum = [1,2,3,4].reduce((value, q) => value + pharma.quarters[year + "Q" + q][field], 0);
    assert.equal(sum, pharma.annual[year][field]);
  }
}
assert.equal(pharma.quarters["2026Q3"].wages, 18176724425);
assert.equal(pharma.quarters["2026Q3"].wagesSga, 10632435561);
for (const mode of ["annual", "quarters"]) {
  const markup = historyMarkup(pharma, "파마리서치", mode, false);
  assert.ok(markup.includes('scope="row">종업원급여'));
  assert.ok(markup.includes('scope="row">판관비 · 급여'));
}
const nongshim = issuer("004370");
const q = historyColumns(nongshim.quarters, true).find(r => r.period === "2026Q3");
assert.equal(q.machine, 411879497000);
assert.equal(q.machineDep, 13729217000);
assert.equal(q.ad, 29323377000);
assert.equal(q.gross - q.allow, q.sales);
const html = historyMarkup(nongshim, "농심", "both", false);
for (const item of ["매출에누리", "급여 관련 비용", "기계장치 감가상각", "광고선전비", "영업현금흐름", "현금전환주기 CCC", "2026Q3"]) {
  assert.ok(html.includes(item), item);
}
console.log("Market History checks passed");

const samsung = issuer("005930");
const hynix = issuer("000660");
for (const mode of ["annual", "quarters", "both"]) {
  const own = historyMarkup(hynix, "SK하이닉스", mode, false);
  assert.ok(own.includes('scope="row">SK하이닉스 CCC'));
  assert.ok(!own.includes("삼성전자"));
  const compared = historyMarkup(hynix, "SK하이닉스", mode, false, {...samsung, name:"삼성전자"});
  assert.ok(compared.includes('scope="row">비교 · 삼성전자 CCC'));
  assert.ok(compared.includes('scope="row">SK하이닉스 CCC'));
}
assert.equal(historyColumns(hynix.annual, false).find(r => r.period === "2025").ccc.toFixed(1), "165.3");
assert.equal(historyColumns(hynix.quarters, true).find(r => r.period === "2026Q3").ccc.toFixed(1), "157.5");
const series = historyColumns(samsung.annual, false);
const days = env.segmentRows(samsung, series, [null, ["", []]], {...hynix, name: "SK하이닉스"});
for (const [name, values] of [["반도체", [30,42,69]],["IM",[25,28,24]],["DP",[19,24,20]]]) {
  const key = days.find(([,label]) => label === name)[0];
  const calculated = series.filter(r => r.period >= "2017" && r.period <= "2019").map(r => Math.round(r[key]));
  assert.deepEqual(Array.from(calculated), values);
}
assert.ok(env.historyInsight(series, days, "2019").includes("반도체"));
assert.ok(Number.isFinite(series.find(r => r.period === "2019").peerCcc));
for (const [ticker,expected] of [["086900",240.2],["012330",60.6]]) {
  const row = historyColumns(issuer(ticker).quarters,true).find(r => r.period === "2026Q3");
  assert.equal(+row.ccc.toFixed(1),expected);
}
const chart = historyMarkup(samsung,"삼성전자","both",false,{...hynix,name:"SK하이닉스"});
for (const text of ["사업부별 재고 회전일수","DS (반도체)","매출 비중","재고 비중","SK하이닉스 CCC"]) assert.ok(chart.includes(text));
const qData = historyColumns(samsung.quarters,true);
const qGroups = env.segmentRows(samsung, qData, [null,null], null);
const chip = qGroups.find(([,label]) => label === "반도체")[0];
assert.ok(qData[2][chip] === null && Number.isFinite(qData[3][chip]));
assert.ok(!chart.includes("NaN") && !chart.includes("Infinity"));
console.log("DART and business segment checks passed");

const inputs = {net: 120, dep: 18, amort: 2, buyPpe: 45, buyInt: 5, sellPpe: 20};
const ownerRow = changes => env.ownerEarningsRows({2025: {...inputs, ...changes}})[0];
assert.equal(ownerRow().capex, -50);
assert.equal(ownerRow().earnings, 90);
assert.equal(ownerRow({da: 35}).earnings, 105);
assert.equal(ownerRow({amort: null}).partial, true);
assert.equal(ownerRow({amort: null}).da, 18);
const partialHtml = env.ownerEarningsMarkup({annual: {2024: {dep: 1000}}, month: 12,
  daReports: {2024: "20250321000001"}}, "기업");
assert.match(partialHtml, /무형자산상각비 포함 여부/);
assert.match(partialHtml, /dart\.fss\.or\.kr\/dsaf001\/main\.do\?rcpNo=20250321000001/);
assert.equal(issuer("000660").annual["2023"].da, 13673676000000);
assert.equal(issuer("290650").annual["2024"].da, 6754152000);
assert.equal(ownerRow({buyPpe: -45, net: -50}).earnings, -80);
assert.equal(ownerRow({buyPpe: 0, buyInt: 0, da: 0, net: 0}).earnings, 0);
for (const field of Object.keys(inputs).filter(key => key !== "sellPpe")) {
  assert.equal(ownerRow({[field]: null}).earnings, null);
}
const ownerRows = env.ownerEarningsRows(samsung.annual);
assert.equal(ownerRows.length, 10);
assert.ok(ownerRows.every(row => Number.isFinite(row.earnings)));
assert.equal(ownerRows[0].earnings, 18248416000000);
assert.equal(ownerRows.find(row => row.period === "2023").earnings, -6380508000000);
assert.equal(ownerRows.at(-1).earnings, 39980248000000);
const ownerHtml = env.ownerEarningsMarkup(samsung, "삼성전자");
assert.equal((ownerHtml.match(/class="owner-group"/g) || []).length, 10);
assert.equal((ownerHtml.match(/<i class="owner-series-/g) || []).length, 40);
for (const label of ["순이익", "감가상각비", "CAPEX", "오너 어닝"]) {
  assert.ok(ownerHtml.includes(`scope="row">${label}</th>`));
}
assert.match(env.ownerEarningsMarkup({annual: {}}, "회사"), /연간 공시 자료가 없습니다/);
for (const row of [{}, {net: 0}, {net: -120}, {da: 20}, inputs]) {
  const markup = env.ownerEarningsMarkup({annual: {2024: row}, basis: "OFS", month: 3}, "<기업>");
  assert.doesNotMatch(markup, /NaN|Infinity|undefined|<기업>/);
  assert.match(markup, /&lt;기업&gt;.*별도.*3월 결산/);
}
console.log("Owner earnings checks passed");
