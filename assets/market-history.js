// Market History is a read-only view of filed results, independent of valuation scenarios.
const HISTORY_GROUPS = [
  ["손익", [
    ["sales", "매출액"], ["gross", "총매출액"], ["allow", "매출에누리 등"],
    ["allowRate", "에누리 / 총매출", "%"], ["cost", "매출원가"], ["gp", "매출총이익"],
    ["op", "영업이익"], ["margin", "영업이익률", "%"]
  ]],
  ["운전자본 · CCC", [
    ["ar", "매출채권"], ["inv", "재고자산"], ["ap", "매입채무"],
    ["arOther", "채권 · 기타 포함"], ["apOther", "채무 · 기타 포함"],
    ["arTurn", "매출채권 회전율", "회"], ["invTurn", "재고 회전율", "회"], ["apTurn", "매입채무 회전율", "회"],
    ["dso", "매출채권 회수", "일"], ["dio", "재고 보유", "일"], ["dpo", "매입채무 지급", "일"],
    ["ccc", "현금전환주기 CCC", "일"]
  ]],
  ["현금흐름", [
    ["cfo", "영업현금흐름"], ["net", "당기순이익"], ["da", "감가·무형상각비"],
    ["daRate", "상각비 / 매출", "%"], ["dep", "감가상각비"], ["amort", "무형자산상각비"],
    ["cfi", "투자현금흐름"]
  ]],
  ["투자", [
    ["netPpe", "유형자산 순취득"], ["netInt", "무형자산 순취득"], ["netProp", "투자부동산 순취득"],
    ["netLand", "토지 순취득"], ["buyPpe", "유형자산 취득액"], ["buyInt", "무형자산 취득액"],
    ["machine", "기계장치 장부금액"], ["machineChange", "기계장치 증감"], ["machineAdd", "기계장치 취득·증가"], ["machineDep", "기계장치 감가상각"]
  ]],
  ["비용", [
    ["wages", "종업원급여"], ["service", "용역비"], ["payroll", "급여 관련 비용"], ["payrollRate", "급여 등 / 매출", "%"],
    ["promo", "광고·수수료 합계"], ["promoRate", "광고 등 / 매출", "%"], ["fee", "지급수수료"], ["ad", "광고선전비"],
    ["wagesSga", "판관비 · 급여"], ["serviceSga", "판관비 · 용역비"],
    ["feeSga", "판관비 · 지급수수료"], ["adSga", "판관비 · 광고선전비"]
  ]],
  ["재무상태", [
    ["assets", "자산총계"], ["liab", "부채총계"], ["equity", "자본총계"], ["debtRate", "부채비율", "%"],
    ["cash", "현금·현금성자산"], ["ppe", "유형자산"]
  ]]
];

function historyColumns(records, quarterly) {
  const sum = values => values.every(Number.isFinite) ? values.reduce((a, b) => a + b, 0) : null;
  const ratio = (a, b, factor = 1) => Number.isFinite(a) && Number.isFinite(b) && b > 0 ? a / b * factor : null;
  const diff = (a, b) => Number.isFinite(a) && Number.isFinite(b) ? a - b : null;
  return Object.keys(records).sort().map(period => {
    const year = Number(period.slice(0, 4));
    const q = Number(period.slice(-1));
    const previous = offset => {
      if (!quarterly) return records[year - offset];
      const index = year * 4 + q - 1 - offset;
      return records[`${Math.floor(index / 4)}Q${index % 4 + 1}`];
    };
    const row = { ...records[period], period, quarterly };
    const window = quarterly ? [row, previous(1), previous(2), previous(3)] : [row, previous(1)];
    const flow = key => quarterly ? sum(window.map(r => r?.[key])) : row[key];
    const sales = flow("sales");
    const cost = flow("cost");
    for (const [key, days, base] of [["ar", "dso", sales], ["inv", "dio", cost], ["ap", "dpo", cost]]) {
      const values = window.map(r => r?.[key]);
      const avg = values.every(v => Number.isFinite(v) && v >= 0) ? sum(values) / values.length : null;
      row[key + "Turn"] = base > 0 ? ratio(base, avg) : null;
      row[days] = ratio(avg, base, 365);
    }
    row.ccc = diff(sum([row.dso, row.dio]), row.dpo);
    row.margin = ratio(row.op, row.sales, 100);
    row.allowRate = ratio(row.allow, row.gross, 100);
    row.debtRate = ratio(row.liab, row.equity, 100);
    row.da ??= sum([row.dep, row.amort]);
    row.payroll = sum([row.wages, row.service]);
    row.promo = sum([row.fee, row.ad]);
    for (const field of ["da", "payroll", "promo"]) row[field + "Rate"] = ratio(row[field], row.sales, 100);
    for (const type of ["Ppe", "Int", "Prop", "Land"]) {
      row["net" + type] = diff(row["sell" + type], row["buy" + type]);
    }
    row.machineChange = diff(row.machine, previous(1)?.machine);
    return row;
  });
}

function historyValue(value, unit = "") {
  if (!Number.isFinite(value)) return "—";
  const n = unit ? value : value / 1e8;
  const digits = unit ? 1 : 0;
  if (n !== 0 && Math.abs(n) < (unit ? 0.05 : 0.5)) return (n < 0 ? ">−" : "<") + (unit ? "0.1" : "1");
  return formatNumber(n, digits);
}

function segmentRows(data, cols, groups, peer) {
  const byPeriod = new Map(cols.map(r => [r.period, r]));
  if (peer) {
    for (const r of [...historyColumns(peer.annual, false), ...historyColumns(peer.quarters, true)]) {
      const target = byPeriod.get(r.period);
      if (target) target.peerCcc = r.ccc;
    }
    groups[1][1].push(["peerCcc", "비교 · " + peer.name + " CCC", "일"]);
  }
  const days = [], detail = [];
  const names = Object.keys(data.segments || {}).sort((a,b) =>
    (data.segments[b].quarters?.[cols.at(-1).period]?.inv || data.segments[b].annual?.[cols.at(-1).period]?.inv || 0) -
    (data.segments[a].quarters?.[cols.at(-1).period]?.inv || data.segments[a].annual?.[cols.at(-1).period]?.inv || 0));
  for (const [i, name] of names.entries()) {
    const key = "segment" + i;
    const segment = data.segments[name];
    if (!cols.some(r => (r.quarterly ? segment.quarters : segment.annual)[r.period])) continue;
    const label = data.corp === "00126380" && name === "DS" ? "DS (반도체)" : name;
    const fields = [["sales", "매출액"], ["salesShare", "매출 비중", "%"], ["salesYtd", "연초 이후 누적 매출"], ["op", "영업이익"],
      ["inv", "재고자산"], ["invShare", "재고 비중", "%"], ["turn", "재고 회전율", "회"], ["days", "재고 회전일수", "일"]];
    for (const r of cols) {
      const records = r.quarterly ? segment.quarters : segment.annual;
      const part = records[r.period];
      if (!part) continue;
      const y = Number(r.period.slice(0,4));
      const idx = y * 4 + Number(r.period.at(-1)) - 1;
      const window = r.quarterly
        ? [0,1,2,3].map(n => records[Math.floor((idx-n)/4)+"Q"+((idx-n)%4+1)])
        : [part, records[y-1]];
      const avg = window.every(v => Number.isFinite(v?.inv) && v.inv >= 0)
        ? window.reduce((s,v) => s+v.inv,0) / window.length : null;
      const sales = !r.quarterly ? part.sales : window.every(v => Number.isFinite(v?.sales))
        ? window.reduce((s,v) => s+v.sales,0) : null;
      const turn = avg > 0 && sales > 0 ? sales / avg : null;
      r[key+"avg"] = avg;
      r[key+"flow"] = sales;
      const values = {...part, turn, days: turn > 0 ? 365 / turn : null,
        salesShare: r.sales > 0 && Number.isFinite(part.sales) ? part.sales / r.sales * 100 : null,
        invShare: r.inv > 0 ? part.inv / r.inv * 100 : null};
      for (const [field] of fields) r[key + field] = values[field];
    }
    days.push([key+"days", label, "일"]);
    detail.push([label, fields.map(([field, title, unit]) => [key+field, title, unit])]);
  }
  if (days.length) groups.splice(2, 0, ["사업부별 재고 회전일수", days], ...detail);
  return days;
}

function historyInsight(cols, days, period) {
  const now = cols.find(r => r.period === period) || cols.at(-1);
  const prev = cols.find(r => r.period === String(Number(now.period.slice(0,4))-1) + now.period.slice(4));
  if (!prev) return "";
  const changes = days.filter(([k]) => Number.isFinite(now[k]) && Number.isFinite(prev[k]))
    .map(([k,label]) => ({label, key:k.slice(0,-4), before: prev[k], after: now[k], delta: now[k]-prev[k]}))
    .sort((a,b) => Math.abs(b.delta)-Math.abs(a.delta));
  if (!changes.length) return "";
  const first = changes[0];
  const growth = k => {
    const key = first.key + k;
    const pct = (now[key] / prev[key]-1)*100;
    return (pct > 0 ? "+" : "") + formatNumber(pct,1) + "%";
  };
  return escapeHtml(first.label) + "의 재고 회전일수 변화가 가장 컸습니다. " + prev.period + " " +
    formatNumber(first.before,1) + "일 → " + now.period + " " + formatNumber(first.after,1) +
    "일 (" + (first.delta > 0 ? "+" : "") + formatNumber(first.delta,1) + "일) · " +
    (now.quarterly ? "최근 4분기 " : "") + "매출 " + growth("flow") + " · 평균 재고 " + growth("avg");
}

function historyMarkup(data, name, mode, showMissing, peer = null) {
  const annual = historyColumns(data.annual, false);
  const quarters = historyColumns(data.quarters, true);
  const cols = mode === "annual" ? annual : mode === "quarters" ? quarters : annual.concat(quarters);
  const latest = cols.at(-1);
  if (!latest) return '<p class="empty-state">해당 기간에 비교 가능한 공시가 없습니다.</p>';
  const samePeriod = (latest.quarterly ? quarters : annual).find(r =>
    r.period === String(Number(latest.period.slice(0, 4)) - 1) + latest.period.slice(4));
  const definitions = HISTORY_GROUPS.map(([title, rows]) => [title, [...rows]]);
  const segmentDays = segmentRows(data, cols, definitions, peer);
  const cards = [["sales", "매출액", "억"], ["margin", "영업이익률", "%"], ["ccc", name + " 현금전환주기 CCC", "일"], ["cfo", "영업현금흐름", "억"]];
  const summary = cards.map(([key, label, unit]) => {
    const n = latest[key], prev = samePeriod?.[key];
    const hasValue = Number.isFinite(n);
    const delta = unit === "억" ? (prev > 0 ? (n / prev - 1) * 100 : null) : n - prev;
    const compared = hasValue && Number.isFinite(prev) && Number.isFinite(delta)
      ? `${delta > 0 ? "+" : ""}${formatNumber(delta, 1)}${unit === "%" ? "%p" : unit === "일" ? "일" : "%"}`
      : "—";
    return `<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(historyValue(n, unit === "억" ? "" : unit))}${hasValue ? unit : ""}</strong><small>전년${latest.quarterly ? " 동기" : ""} 대비 ${compared}</small></div>`;
  }).join("");
  const cells = cols.map((r, i) => {
    const divider = i && r.quarterly && !cols[i-1].quarterly;
    return divider ? "history-divider" : "";
  });
  const headings = cols.map((r, i) => `<th scope="col" data-period="${r.period}" class="${cells[i]}">${escapeHtml(r.period)}</th>`).join("");
  const links = [];
  const groups = definitions.map(([title, fields], index) => {
    const lines = fields.map(([key, label, unit]) => {
      if (!showMissing && !cols.some(r => Number.isFinite(r[key]))) return "";
      const emphasis = key.endsWith("days") || ["sales", "margin", "ccc", "cfo", "cfi", "payroll", "promo", "assets"].includes(key);
      const values = cols.map((r, i) => {
        const n = r[key];
        const p = r.quarterly ? r.period : r.period + "Q4";
        const source = {x:" · DART XBRL",doc:" · DART 원문 주석",prior:" · 다음 연도 비교 공시"}[data.noteFields?.[p]?.[key]] || "";
        const detail = Number.isFinite(n) ? (unit ? formatNumber(n, 2) + unit : formatNumber(n, 0) + "원") : "자료 부족 또는 산출 불가";
        return `<td class="${cells[i]} ${n < 0 ? "history-negative" : ""}" title="${detail}${source}">${escapeHtml(historyValue(n, unit))}</td>`;
      }).join("");
      const rowLabel = key === "ccc" ? name + " CCC" : label;
      return `<tr class="${emphasis ? "history-key" : ""}"><th scope="row">${escapeHtml(rowLabel)}${unit ? ` <small>${unit}</small>` : ""}</th>${values}</tr>`;
    }).join("");
    if (!lines) return "";
    links.push(`<button type="button" data-history-group="${index}">${escapeHtml(title)}</button>`);
    return `<tbody id="history-rows-${index}"><tr class="history-band"><th scope="rowgroup" colspan="${cols.length + 1}"><span>${escapeHtml(title)}</span></th></tr>${lines}</tbody>`;
  }).join("");
  const badge = data.basis === "CFS" ? "연결" : "별도";
  const notes = Object.entries({...data.reports, ...data.notes}).sort().map(([p, receipt]) =>
    `<a href="https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${encodeURIComponent(receipt)}" target="_blank" rel="noopener noreferrer">${escapeHtml(p)}</a>`).join(" · ");
  return `
    <p class="history-basis">${escapeHtml(name)} · ${badge} · ${data.month}월 결산 · ${escapeHtml(latest.period)} 기준 · 금액 단위 억원</p>
    <div class="history-summary">${summary}</div>
    <div class="history-compare">
      <label>전사 CCC 비교 <input type="search" placeholder="기업명 또는 종목코드" list="history-peers" data-history-peer value="${escapeHtml(peer?.name || "")}"></label>
      <datalist id="history-peers"></datalist>
      <button type="button" data-peer-apply>비교</button>
      ${peer ? '<button type="button" data-peer-clear>해제</button>' : ""}
      <span data-peer-status role="status"></span>
    </div>
    ${segmentDays.length ? `<div class="history-segment">
      <label>사업부별 재고 비교 <select data-segment-period>${cols.slice().reverse().map(r => `<option>${r.period}</option>`).join("")}</select></label>
      <span data-segment-insight>${historyInsight(cols,segmentDays,latest.period)}</span>
      <p>사업부 재고 회전일수는 평균 재고 ÷ 매출액 × 365입니다. 전사 CCC의 재고 보유일수는 매출원가를 사용합니다. 확인된 사업부만 표시하며, 매출·재고 비중은 연결 합계 대비 값으로 내부거래 조정 등으로 합이 100%와 다를 수 있습니다.</p>
    </div>` : ""}
    <div class="history-tools"><div role="group" aria-label="표 안에서 이동">${links.join("")}</div>
      <label><input type="checkbox" data-history-missing ${showMissing ? "checked" : ""}> 빈 항목 표시</label>
    </div>
    <div class="history-scroll" tabindex="0" role="region" aria-label="재무 이력 표 스크롤">
      <table class="history-table" aria-label="${escapeHtml(name)} 과거 재무 실적">
        <thead><tr><th scope="col">항목 <small>억원</small></th>${headings}</tr></thead>${groups}
      </table>
    </div>
    <p class="history-foot">— 표시는 자료 미확보 또는 산출 불가입니다.${latest.quarterly ? " 분기 손익·현금흐름은 3개월, 회전율·일수는 최근 4개 분기 기준입니다." : " 회전율·일수는 기초와 기말 평균 잔액 기준입니다."}${!Number.isFinite(latest.ccc) && (latest.apOther != null || latest.arOther != null) ? " 기타 항목이 포함된 채권·채무는 CCC 계산에 사용하지 않습니다." : ""}</p>
    <details class="history-guide"><summary>공시 출처와 계산 기준</summary>
      <p><a href="https://opendart.fss.or.kr/disclosureinfo/fnltt/dwld/main.do" target="_blank" rel="noopener noreferrer">OpenDART 재무제표 일괄 다운로드</a> · 금액은 원 단위로 계산하고 1억원 미만은 &lt;1로 표시합니다. 종목별로 같은 재무제표 기준을 유지하며 분기는 12월 결산 기업에 제공합니다. 분기 누적 금액은 직전 누적액을 빼고, 4분기는 연간에서 9개월 누적액을 뺍니다. 비교 수치 재작성이나 연결 범위 변경이 차이에 포함될 수 있습니다.</p>
      <p>회전율은 매출액을 평균 매출채권으로, 매출원가를 평균 재고 또는 매입채무로 나눕니다. 회전일수는 평균 잔액 × 365 ÷ 해당 매출 또는 원가입니다. 연간은 두 결산일, 분기는 최근 네 분기 말 잔액의 평균과 같은 기간 매출·원가 합계를 사용합니다.</p>
      <p>CCC = 매출채권 회수일 + 재고 보유일 − 매입채무 지급일. 기타채권·기타채무가 섞인 합산 잔액은 계산에서 제외합니다. 원문 주석과 XBRL의 장부금액으로 비어 있는 항목을 보완합니다. 총매출·에누리는 구분 공시된 경우에만 표시합니다.</p>
      <p>종업원급여는 공시된 종업원급여 총액을 우선합니다. 급여·퇴직급여·복리후생비를 나누어 공시한 경우 급여 항목만 표시합니다. 판관비 급여는 별도 행에 표시하며 중복 합산하지 않습니다. 급여 관련 비용은 급여와 용역비가 모두 확인될 때만 합산합니다.</p>
      <p>순취득은 처분 유입액에서 취득 지출액을 뺀 값입니다. 기계장치 증감은 직전 기말과의 장부금액 차이입니다. 광고·수수료는 광고선전비와 지급수수료 합계입니다. 판매관리비 내역만 공시된 경우 해당 범위의 금액입니다. 수수료에는 광고 외 비용도 포함됩니다.</p>
      ${notes ? `<p>${badge} 공시 원문 · ${notes}</p>` : ""}
    </details>`;
}

const OWNER_SERIES = [
  ["net", "순이익"], ["da", "감가상각비"], ["capex", "CAPEX"], ["earnings", "오너 어닝"]
];

function ownerEarningsRows(annual) {
  return historyColumns(annual, false).slice(-10).map(({period, net, da, dep, buyPpe, buyInt}) => {
    // Acquisition outflows are positive amounts in the history files.
    const capex = [buyPpe, buyInt].every(Number.isFinite) ? 0 - Math.abs(buyPpe) - Math.abs(buyInt) : null;
    const earnings = [net, da, capex].every(Number.isFinite) ? net + da + capex : null;
    const partial = !Number.isFinite(da) && Number.isFinite(dep);
    return { period, net, da: partial ? dep : da, partial, capex, earnings };
  });
}

function ownerEarningsChart(rows) {
  const amounts = rows.flatMap(row => OWNER_SERIES.map(([key]) => row[key])).filter(Number.isFinite);
  const min = Math.min(0, ...amounts), max = Math.max(0, ...amounts);
  if (min === max) return "";
  const target = Math.max(1, (max - min) / 6);
  const base = 10 ** Math.floor(Math.log10(target));
  const step = [1, 2, 5, 10].find(n => n * base >= target) * base;
  const low = Math.floor(min / step), high = Math.ceil(max / step);
  const position = n => (high - n / step) / (high - low) * 100;
  const ticks = [], grid = [];
  for (let i = low; i <= high; i++) {
    const label = formatNumber(i * step / 1e8, Math.max(0, 8 - Math.floor(Math.log10(step))));
    const tick = `<span class="${i === 0 ? "owner-zero" : ""}" style="top:${position(i * step)}%">`;
    ticks.push(tick + label + "</span>");
    grid.push(tick + "</span>");
  }
  const groups = rows.map(row => {
    const bars = OWNER_SERIES.map(([key, label]) => {
      const value = row[key];
      if (!Number.isFinite(value)) return "<i></i>";
      const top = position(Math.max(0, value)), height = Math.abs(position(value) - position(0));
      const qualifier = key === "da" && row.partial ? " (무형자산상각비 포함 여부 미확인)" : "";
      return `<i class="owner-series-${key}" title="${escapeHtml(row.period)}년 ${label}${qualifier} · ${formatNumber(value, 0)}원"
        style="top:${top}%;height:${height}%"></i>`;
    }).join("");
    return `<div class="owner-group">${bars}</div>`;
  }).join("");
  return `<div class="owner-plot" aria-hidden="true">
    <div class="owner-axis">${ticks.join("")}</div><div class="owner-grid">${grid.join("")}</div>${groups}
  </div>`;
}

function ownerEarningsMarkup(data, name) {
  const rows = ownerEarningsRows(data.annual);
  if (!rows.length) return '<p class="empty-state">연간 공시 자료가 없습니다.</p>';
  const complete = rows.filter(row => Number.isFinite(row.earnings)).length;
  const headings = rows.map(({period}) => {
    const receipt = data.daReports?.[period];
    const year = escapeHtml(period);
    const heading = /^\d{14}$/.test(receipt)
      ? `<a href="https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${receipt}" target="_blank" rel="noopener noreferrer" title="${year}년 감가상각비 출처 · DART 사업보고서">${year}</a>`
      : year;
    return `<th scope="col">${heading}</th>`;
  }).join("");
  const lines = OWNER_SERIES.map(([key, label]) => {
    const cells = rows.map(row => {
      const value = row[key];
      const detail = Number.isFinite(value) ? formatNumber(value, 0) + "원" : "자료 부족";
      const marker = key === "da" && row.partial ? "*" : "";
      return `<td title="${detail}">${escapeHtml(historyValue(value))}${marker}</td>`;
    }).join("");
    return `<tr class="owner-series-${key}"><th scope="row">${label}</th>${cells}</tr>`;
  }).join("");
  return `
    <p class="history-basis"><strong>${escapeHtml(name)}</strong> · ${data.basis === "CFS" ? "연결" : "별도"} · ${data.month}월 결산 · ${rows.length}개 연도 중 ${complete}개 연도 산출</p>
    <div class="owner-scroll" tabindex="0" role="region" aria-label="오너 어닝 연도별 그래프와 수치">
      <div class="owner-sheet" style="--years:${rows.length}">
        ${ownerEarningsChart(rows)}
        <table aria-label="${escapeHtml(name)} 연도별 오너 어닝 추정치 (억원)">
          <thead><tr><th scope="col">결산 연도</th>${headings}</tr></thead>
          <tbody>${lines}</tbody>
        </table>
      </div>
    </div>
    <p class="history-foot"><strong>오너 어닝 추정치 = 순이익 + 감가상각비 − CAPEX</strong> · 계산에는 무형자산상각비를 포함한 감가상각비를 사용합니다. CAPEX는 유형·무형자산 취득액을 음수로 표시합니다.${complete < rows.length ? " 자료가 부족한 항목은 —로 표시합니다." : ""}</p>
    ${rows.some(row => row.partial) ? '<p class="history-foot">* 공시된 감가상각비입니다. 무형자산상각비 포함 여부를 확인할 수 없어 해당 연도의 오너 어닝은 계산하지 않았습니다.</p>' : ""}
    <p class="history-basis"><a href="https://www.berkshirehathaway.com/letters/1986.html" target="_blank" rel="noopener noreferrer">버핏의 1986년 주주서한</a>은 경쟁력과 생산량을 유지하는 데 필요한 투자를 기준으로 합니다. 여기서는 성장 투자를 포함한 전체 CAPEX를 차감하고 운전자본 변동은 별도로 반영하지 않습니다.</p>`;
}

const marketHistoryRequests = new Map();
function loadHistory(ticker) {
  const shard = ticker.slice(-3, -1);
  if (!marketHistoryRequests.has(shard)) {
    const request = fetch(`./data/market_history/${shard}.json`, { cache: "no-cache" })
      .then(response => {
        if (!response.ok) throw new Error("History HTTP " + response.status);
        return response.json();
      }).catch(error => {
        marketHistoryRequests.delete(shard);
        throw error;
      });
    marketHistoryRequests.set(shard, request);
  }
  return marketHistoryRequests.get(shard).then(companies => companies[ticker]);
}
function renderMarketHistory(stock) {
  const panel = document.getElementById("market-history-panel");
  if (!panel) return;
  const ticker = stock?.valuationMetrics?.financial_ticker || stock?.code;
  const selected = stock ? stock.code + ":" + ticker : "";
  if (panel.dataset.selected === selected) return;
  panel.historyObserver?.disconnect();
  panel.dataset.selected = selected;
  const ownerPanel = document.getElementById("owner-earnings-panel");
  ownerPanel?.resizeObserver?.disconnect();
  function showStatus(html) {
    panel.innerHTML = html;
    if (ownerPanel) ownerPanel.innerHTML = html;
  }
  const switches = panel.closest(".market-history").querySelectorAll("[data-history-mode]");
  for (const button of switches) {
    button.disabled = true;
    button.onclick = null;
  }
  if (!stock || !/^[0-9A-Z]{6}$/.test(ticker)) {
    showStatus('<p class="empty-state">가치평가 표에서 종목을 선택하세요.</p>');
    return;
  }
  if (!["CFS", "OFS"].includes(stock.valuationMetrics?.basis)) {
    showStatus('<p class="empty-state">비교할 수 있는 공시 기준이 확인되지 않았습니다.</p>');
    return;
  }
  showStatus('<p class="history-foot" role="status">과거 재무제표를 불러오는 중입니다.</p>');
  let peer = null;
  loadHistory(ticker).then(data => {
    if (panel.dataset.selected !== selected) return;
    const metrics = stock.valuationMetrics || {};
    if (!data || (metrics.corp_code && data.corp && metrics.corp_code !== data.corp)
        || (metrics.basis && metrics.basis !== data.basis)) {
      showStatus('<p class="empty-state">같은 기업·회계 기준으로 비교할 수 있는 공시가 없습니다.</p>');
      return;
    }
    const hasQ = Object.keys(data.quarters).length > 0;
    const hasAnnual = Object.keys(data.annual).length > 0;
    const recentOnly = hasQ && !Number.isFinite(historyColumns(data.annual, false).at(-1)?.ccc)
      && Number.isFinite(historyColumns(data.quarters, true).at(-1)?.ccc);
    const segmentQuarters = data.segments && !Object.values(data.segments).some(part => Object.keys(part.annual).length >= 2);
    let mode = hasAnnual ? (panel.dataset.mode || (recentOnly || segmentQuarters ? "quarters" : "annual")) : "quarters";
    if (!hasQ) mode = "annual";
    let revision = 0;
    async function compare(code, name) {
      const id = ++revision;
      const status = panel.querySelector("[data-peer-status]");
      status.textContent = "비교 자료 조회 중";
      const other = await loadHistory(code).catch(() => null);
      if (id !== revision || panel.dataset.selected !== selected || !panel.contains(status)) return;
      if (!other || other.basis !== data.basis || other.month !== data.month) {
        status.textContent = "같은 결산월·연결 기준의 자료가 없습니다.";
        return;
      }
      peer = {...other, name};
      draw();
    }
    function draw() {
      panel.historyObserver?.disconnect();
      for (const button of switches) {
        const type = button.dataset.historyMode;
        button.disabled = (type !== "annual" && !hasQ) || (type !== "quarters" && !hasAnnual);
        button.setAttribute("aria-pressed", String(type === mode));
        button.onclick = () => {
          if (type === mode) return;
          mode = type;
          panel.dataset.mode = type;
          draw();
        };
      }
      panel.innerHTML = historyMarkup(data, stock.name, mode, panel.dataset.missing === "true", peer);
      const field = panel.querySelector("[data-history-peer]");
      if (!field) return;
      const choices = () => state.rawStocks.filter(s => s.code !== stock.code &&
        (s.valuationMetrics?.financial_ticker || s.code) !== ticker && /^[0-9A-Z]{6}$/.test(s.code));
      function matches() {
        const q = field.value.trim().toUpperCase();
        return choices().filter(s => s.name.toUpperCase().includes(q) || s.code.includes(q));
      }
      field.oninput = () => {
        panel.querySelector("#history-peers").innerHTML = matches().slice(0,20).map(s =>
          `<option value="${escapeHtml(s.name)}">${s.code}</option>`).join("");
      };
      function applyPeer() {
        const q = field.value.trim().toUpperCase();
        const s = matches().find(s => s.name.toUpperCase() === q || s.code === q);
        if (!s) {
          panel.querySelector("[data-peer-status]").textContent = "비교할 다른 기업의 이름이나 코드를 선택하세요.";
          return;
        }
        compare(s.valuationMetrics?.financial_ticker || s.code, s.name);
      }
      field.onkeydown = e => { if (e.key === "Enter" && !e.isComposing) applyPeer(); };
      panel.querySelector("[data-peer-apply]").onclick = applyPeer;
      const clear = panel.querySelector("[data-peer-clear]");
      if (clear) clear.onclick = () => { revision++; peer = null; draw(); };
      const status = panel.querySelector("[data-peer-status]");
      if (peer) status.textContent = panel.querySelector(".history-table")?.textContent.includes(peer.name+" CCC")
        ? "운전자본 표에서 두 기업의 전사 CCC를 비교합니다." : "비교 기간에 산출 가능한 CCC가 없습니다.";
      const scroll = panel.querySelector(".history-scroll");
      if (!scroll) return;
      const positionColumns = () => {
        // Keep both time scales in view when switching to the combined sheet.
        const split = scroll.querySelector("thead .history-divider");
        const fixed = scroll.querySelector("thead th").offsetWidth;
        scroll.scrollLeft = split
          ? split.offsetLeft - fixed - Math.floor((scroll.clientWidth - fixed) / 2 / split.offsetWidth) * split.offsetWidth
          : scroll.scrollWidth;
      };
      const pick = panel.querySelector("[data-segment-period]");
      if (pick) {
        const cols = [...(mode === "quarters" ? [] : historyColumns(data.annual, false)),
                      ...(mode === "annual" ? [] : historyColumns(data.quarters, true))];
        const groups = [null, null];
        const days = segmentRows(data, cols, groups, null);
        pick.onchange = () => {
          panel.querySelector("[data-segment-insight]").innerHTML = historyInsight(cols, days, pick.value) || "전년과 비교 가능한 사업부가 없습니다.";
          const idx = cols.findIndex(r => r.period === pick.value);
          const heading = scroll.querySelectorAll("thead th")[idx+1];
          scroll.scrollLeft = heading.offsetLeft - scroll.clientWidth * 0.65;
          for (const cell of scroll.querySelectorAll(".history-picked")) cell.classList.remove("history-picked");
          for (const row of scroll.querySelectorAll("tr")) row.children[idx+1]?.classList.add("history-picked");
          panel.querySelector('[data-history-group="2"], [data-history-group="3"]')?.click();
        };
      }
      if (scroll.clientWidth) positionColumns();
      else {
        const observer = new ResizeObserver(() => {
          if (scroll.clientWidth) {
            positionColumns();
            observer.disconnect();
          }
        });
        panel.historyObserver = observer;
        observer.observe(scroll);
      }
      panel.querySelector("[data-history-missing]").onchange = event => {
        panel.dataset.missing = String(event.target.checked);
        draw();
        panel.querySelector("[data-history-missing]").focus({ preventScroll: true });
      };
      for (const button of panel.querySelectorAll("[data-history-group]")) {
        button.onclick = () => {
          const group = panel.querySelector("#history-rows-" + button.dataset.historyGroup);
          const head = scroll.querySelector("thead");
          scroll.scrollTop += group.getBoundingClientRect().top - scroll.getBoundingClientRect().top - head.offsetHeight - 1;
          scroll.focus({ preventScroll: true });
        };
      }
    }
    draw();
    if (ownerPanel) {
      ownerPanel.innerHTML = ownerEarningsMarkup(data, stock.name);
      const scroll = ownerPanel.querySelector(".owner-scroll");
      if (scroll) {
        // Fit whole years beside the frozen labels, including when the tab was hidden.
        ownerPanel.resizeObserver = new ResizeObserver(() => {
          if (!scroll.clientWidth) return;
          const labelWidth = scroll.querySelector("th").offsetWidth;
          const visible = Math.max(1, Math.floor((scroll.clientWidth - labelWidth) / 70));
          scroll.style.setProperty("--visible", visible);
          scroll.scrollLeft = scroll.scrollWidth;
        });
        ownerPanel.resizeObserver.observe(scroll);
      }
    }
  }).catch(() => {
    if (panel.dataset.selected !== selected) return;
    showStatus('<p class="history-foot" role="alert">재무 이력을 불러오지 못했습니다. <button type="button">다시 시도</button></p>');
    const retry = () => {
      delete panel.dataset.selected;
      renderMarketHistory(stock);
    };
    panel.querySelector("button").onclick = retry;
    if (ownerPanel) ownerPanel.querySelector("button").onclick = retry;
  });
}
