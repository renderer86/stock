const MARKET_DATA_URL = "./data/market_sum.json";
const DASHBOARD_URL = "./data/dashboard";
const VALUATION_METRICS_URL = "./data/valuation_metrics.json";
const VALUATION_PAGE_SIZE = 100;
const VALUATION_HISTORY_URL = "./data/valuation_history.json";
const FINANCIAL_N_URL = "./data/financial_n_estimates.json";
const INVESTMENT_SCREENS_URL = "./data/investment_screens.json";
const DART_MAJOR_URL = "./data/dart_major_holders.json";
const TREASURY_YIELDS_URL = "./data/treasury_yields.json";
const ETF_BRANDS_URL = "./data/naver_etf_brands.json";
const MARKET_INDICES_URL = "./data/market_indices.json";
const MARKET_HEATMAP_URL = "./data/market_heatmap.json";
const PORTFOLIO_URL = "./data/portfolio.json";
const PORTFOLIO_STORAGE_KEY = "value-dashboard-portfolio-v2";
const POSITION_RISK_STORAGE_KEY = "value-dashboard-position-risk-v1";
const POSITION_RISK_FIELDS = ["failureLossPct", "lossBudgetPct", "positionWeightPct", "horizonYears", "upsidePct", "winProbabilityPct"];
const VALUATION_SCENARIO_STORAGE_KEY = "value-dashboard-valuation-scenarios-v1";
const VALUATION_SCENARIOS = [["conservative", "보수"], ["base", "기준"], ["optimistic", "낙관"]];
const KOREA_FLOW_URL = "./data/korea_investor_flow.json";
const KOREA_SHORT_URL = "./data/korea_short_selling.json";
const DART_DISCLOSURES_URL = "./data/dart_disclosures.json";
const DART_EVENTS_URL = "./data/dart_event_details.json";
const DART_INSIDERS_URL = "./data/dart_insider_trades.json";
const US_MARKET_URL = "./data/us_market_snapshot.json";
const US_SHORT_INTEREST_URL = "./data/us_finra_short_interest.json";
const US_SHORT_VOLUME_URL = "./data/us_finra_short_volume.json";
const NAVER_NEWS_URL = "./data/naver_news.json";
const NAVER_RESEARCH_URL = "./data/naver_research.json";
const BROKER_COLLAPSED_KEY = "value-dashboard-reports-collapsed";
const AI_BRIEFING_URL = "./data/ai_market_briefing.json";
const SEC_FILINGS_URL = "./data/us_sec_filings.json";
const FINNHUB_URL = "./data/us_finnhub.json";
const DATA_MANIFEST_URL = "./data/data_manifest.json";
const PUBLISHED_REPORTS = {
  "pharmaresearch-2026-11-15": { company: "파마리서치", title: "내수 둔화의 빈자리, 해외 성장으로 채울 수 있을까" },
  "lncbio-2026-11-15": { company: "엘앤씨바이오", title: "리투오의 성장, 증설 이후의 수익성을 확인할 때" }
};
const MARKET_IMPLIED_DISCOUNT_PCT = 10;
const WATCHLIST_STOCKS = [
  { code: "032350", name: "롯데관광개발", interpretation: "카지노 실적 성장 기대" },
  { code: "093050", name: "LF", interpretation: "저평가 자산가치 및 주주환원" },
  { code: "005930", name: "삼성전자", interpretation: "반도체 업황 개선 기대" },
  { code: "290650", name: "엘앤씨바이오", interpretation: "의료기기 성장 기대 유지" },
  { code: "251970", name: "펌텍코리아", interpretation: "화장품 용기 산업의 구조적 성장" },
  { code: "383220", name: "F&F", interpretation: "소비 회복 및 브랜드 가치" },
  { code: "043370", name: "피에이치에이", interpretation: "자동차 부품 저평가" },
  { code: "053610", name: "프로텍", interpretation: "반도체 패키징 성장 기대" },
  { code: "214450", name: "파마리서치", interpretation: "" },
  { code: "003230", name: "삼양식품", interpretation: "" },
  { code: "192820", name: "코스맥스", interpretation: "" },
  { code: "257720", name: "실리콘투", interpretation: "" }
];

const state = {
  rawStocks: [],
  rawStockByCode: new Map(),
  valuationLoading: false,
  valuationError: "",
  valuationDirty: true,
  dashboardVersion: null,
  pendingSearch: "",
  marketDataUpdatedAt: null,
  valuationMetricsPayload: null,
  valuationHistory: {},
  exitPbrByCode: new Map(),
  netMarginByCode: new Map(),
  investmentByCode: new Map(),
  perpetualGrowthByCode: new Map(),
  financialNByCode: new Map(),
  financialNPeriod: null,
  investmentScreenByCode: new Map(),
  investmentScreensPayload: null,
  dartMajorByCode: new Map(),
  selectedCode: null,
  threshold: 10,
  minRoa: 7,
  exemptFinancialRoa: true,
  discountRate: 10,
  durationOffset: 0,
  roeAdjustment: 0,
  positionRiskByCode: loadPositionRiskInputs(),
  // Old browser notes remain available for reference. Comparisons are transient.
  previousScenarios: loadValuationScenarios(),
  valuationPreview: null,
  valuationCondition: "all",
  valuationMarket: "all",
  valuationScope: "all",
  valuationSearch: "",
  valuationPage: 0,
  valuationStocks: [],
  sortKey: "market_cap_krw_100m",
  sortDirection: "desc",
  prioritySortKey: "buffettRank",
  prioritySortDirection: "asc",
  activeWorkspace: "priority",
  loadedWorkspaces: new Set(),
  loadingWorkspaces: new Set(),
  featureData: {},
  flowMarket: "KOSPI",
  flowInvestor: "foreign",
  flowDirection: "buy",
  flowSearch: "",
  shortMarket: "KOSPI",
  shortMode: "trade",
  shortSearch: "",
  eventType: "buybacks",
  eventSort: "impact",
  eventSearch: "",
  insiderMode: "confirmed",
  insiderSearch: "",
  filingCategory: "all",
  filingSearch: "",
  usStockSort: "market_cap",
  usStockSearch: "",
  usSelectedSymbol: null,
  usShortMode: "interest",
  usShortSearch: "",
  newsCategory: "all",
  newsSearch: "",
  secCategory: "all",
  secSearch: "",
  marketAssets: [],
  selectedMarketAsset: null,
  marketChartRange: "3m",
  todayNewsCategory: "semiconductor",
  todayNewsItems: [],
  todayNewsLabels: {},
  todayNewsCrawledAt: null,
  marketMapData: null,
  marketMapMarket: "KR",
  marketMapGroup: "KOSPI",
  marketMapSector: "all",
  marketMapColor: "change_pct",
  marketMapSize: "market_cap",
  marketMapLimit: 500,
  marketMapSearch: "",
  marketMapSelected: null,
  portfolioData: null,
  portfolioDefaultData: null,
  portfolioUsingLocal: false,
  portfolioSelectedCode: null,
  portfolioModalMode: "detail",
  pendingDetailMode: null,
  pendingDetailSearch: ""
};

const numberFormatters = new Map();
const seoulDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit"
});

function formatNumber(value, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "N/A";
  }

  if (!numberFormatters.has(digits)) {
    numberFormatters.set(digits, new Intl.NumberFormat("ko-KR", {
      minimumFractionDigits: digits, maximumFractionDigits: digits
    }));
  }
  return numberFormatters.get(digits).format(value);
}

function formatInteger(value) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "N/A";
  }

  return formatNumber(Math.round(value), 0);
}

function formatPercent(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "N/A";
  }

  return `${formatNumber(value, digits)}%`;
}

function formatSignedPercent(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "N/A";
  }

  const sign = value > 0 ? "+" : "";
  return `${sign}${formatNumber(value, digits)}%`;
}

function formatSignedYears(value) {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value}년`;
}

function formatPrice(value) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "N/A";
  }

  return `${formatInteger(value)}원`;
}

function formatYears(value) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "N/A";
  }

  return `${formatNumber(value, 1)}년`;
}

function formatMarketCap(value) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "N/A";
  }

  const trillion = Math.floor(value / 10000);
  const remainder = value % 10000;

  if (trillion > 0) {
    return remainder > 0
      ? `${trillion}조 ${remainder.toLocaleString("ko-KR")}억`
      : `${trillion}조`;
  }

  return `${value.toLocaleString("ko-KR")}억`;
}

function formatCompactDate(value) {
  if (!value) {
    return "N/A";
  }

  const normalized = String(value).trim();
  if (/^\d{8}$/.test(normalized)) {
    return `${normalized.slice(0, 4)}.${normalized.slice(4, 6)}.${normalized.slice(6, 8)}`;
  }

  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) {
    return normalized;
  }

  return date.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
}

function formatCompactDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return formatCompactDate(value);
  }

  return date.toLocaleString("ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Seoul"
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function summarizeReporterNames(names, limit = 2) {
  if (!names.length) {
    return "공시 없음";
  }
  if (names.length <= limit) {
    return names.join(", ");
  }
  return `${names.slice(0, limit).join(", ")} 외 ${names.length - limit}명`;
}

function updateLastUpdated(value) {
  const node = document.getElementById("last-updated-value");

  if (!value) {
    node.textContent = "Unknown";
    return;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    node.textContent = value;
    return;
  }

  const dateText = date.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Seoul"
  });
  const timeText = date.toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Seoul"
  });
  node.replaceChildren();
  const dateNode = document.createElement("span");
  dateNode.className = "last-updated-date";
  dateNode.textContent = dateText;
  const timeNode = document.createElement("small");
  timeNode.className = "last-updated-time";
  timeNode.textContent = `${timeText} KST`;
  node.append(dateNode, timeNode);
}

function formatTickerDate(value) {
  if (!value) {
    return "N/A";
  }

  const normalized = String(value).replaceAll("-", "");
  if (/^\d{8}$/.test(normalized)) {
    return `${normalized.slice(4, 6)}.${normalized.slice(6, 8)}`;
  }
  return escapeHtml(value);
}

function orderTreasuryYields(koreaYields, usYields) {
  const allMonths = new Set(
    [...koreaYields, ...usYields]
      .map((item) => Number(item?.months))
      .filter((months) => !Number.isNaN(months))
  );
  const orderedMonths = [...allMonths].sort((left, right) => {
    const leftIsAnnual = left >= 12;
    const rightIsAnnual = right >= 12;
    if (leftIsAnnual !== rightIsAnnual) {
      return leftIsAnnual ? -1 : 1;
    }
    return left - right;
  });

  return orderedMonths.flatMap((months) => [
    ...koreaYields
      .filter((item) => Number(item?.months) === months)
      .map((item) => ({ item, countryCode: "KR" })),
    ...usYields
      .filter((item) => Number(item?.months) === months)
      .map((item) => ({ item, countryCode: "US" }))
  ]);
}

function fillLoopingTicker(track, items, secondsPerItem = 4.5) {
  const segment = `
    <div class="rate-ticker-segment">
      ${items.join("<span class='rate-ticker-divider' aria-hidden='true'>•</span>")}
      <span class="rate-ticker-divider market-divider" aria-hidden="true">◆</span>
    </div>
  `;

  track.classList.remove("is-static");
  track.style.setProperty(
    "--ticker-duration",
    `${Math.max(40, items.length * secondsPerItem)}s`
  );
  track.innerHTML = `${segment}${segment.replace(
    'class="rate-ticker-segment"',
    'class="rate-ticker-segment" aria-hidden="true" inert'
  )}`;
}

function renderRateTicker(payload) {
  const track = document.getElementById("rate-ticker-track");
  const dateNode = document.getElementById("rate-ticker-date");
  const korea = payload?.markets?.korea;
  const unitedStates = payload?.markets?.united_states;
  const koreaYields = Array.isArray(korea?.yields) ? korea.yields : [];
  const usYields = Array.isArray(unitedStates?.yields) ? unitedStates.yields : [];

  const renderYield = (item, countryCode) => {
    const value = Number(item?.value);
    const change = item?.change === null || item?.change === undefined
      ? null
      : Number(item.change);
    const hasChange = change !== null && !Number.isNaN(change);
    const direction = !hasChange || change === 0
      ? "is-flat"
      : change > 0
        ? "is-up"
        : "is-down";
    const changeText = !hasChange
      ? ""
      : change > 0
        ? `▲ +${formatNumber(change, 2)}`
        : change < 0
          ? `▼ ${formatNumber(change, 2)}`
          : "— 0.00";

    return `
      <span class="rate-ticker-item ${direction}">
        <span class="rate-country">${countryCode}</span>
        <span class="rate-maturity">${escapeHtml(item?.label || item?.maturity || "")}</span>
        <strong>${Number.isNaN(value) ? "N/A" : `${formatNumber(value, 2)}%`}</strong>
        ${changeText ? `<span class="rate-change">${changeText}</span>` : ""}
      </span>
    `;
  };

  const items = orderTreasuryYields(koreaYields, usYields)
    .map(({ item, countryCode }) => renderYield(item, countryCode));

  if (!items.length) {
    track.innerHTML = "<div class='rate-ticker-loading'>표시할 국채 금리 데이터가 없습니다.</div>";
    track.classList.add("is-static");
    dateNode.textContent = "No data";
    return;
  }

  fillLoopingTicker(track, items);
  dateNode.textContent = `KR ${formatTickerDate(korea?.as_of_date)} · US ${formatTickerDate(unitedStates?.as_of_date)}`;
}

async function loadTreasuryTicker() {
  const track = document.getElementById("rate-ticker-track");
  const dateNode = document.getElementById("rate-ticker-date");

  try {
    const response = await fetch(TREASURY_YIELDS_URL, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} for treasury yields`);
    }
    renderRateTicker(await response.json());
  } catch (error) {
    track.classList.add("is-static");
    track.innerHTML = "<div class='rate-ticker-loading'>국채 금리 데이터를 불러오지 못했습니다.</div>";
    dateNode.textContent = "Unavailable";
    console.error(error);
  }
}

function renderEtfTicker(payload) {
  const track = document.getElementById("active-etf-ticker-track");
  const updated = document.getElementById("active-etf-ticker-updated");
  const brands = (payload?.brands || []).filter((group) =>
    ["koact", "time", "timefolio"].includes(String(group?.brand || "").toLowerCase())
  ).map((group) => ({
    label: String(group.brand).toLowerCase() === "koact" ? "KoAct" : "TIMEFOLIO",
    etfs: Array.isArray(group.etfs) ? group.etfs : []
  }));
  // Interleave the brands so both appear throughout the news-style ticker.
  const items = [];
  const count = Math.max(0, ...brands.map((group) => group.etfs.length));
  for (let index = 0; index < count; index += 1) {
    brands.forEach((group) => {
      const item = group.etfs[index];
      if (!item) return;
      const changeRate = item.change_rate == null ? NaN : Number(item.change_rate);
      const direction = !Number.isFinite(changeRate) || changeRate === 0
        ? "is-flat" : changeRate > 0 ? "is-up" : "is-down";
      const changeText = !Number.isFinite(changeRate) ? "—"
        : changeRate > 0 ? `▲ +${formatNumber(changeRate, 2)}%`
        : changeRate < 0 ? `▼ ${formatNumber(changeRate, 2)}%` : "— 0.00%";
      const price = item.current_price == null ? NaN : Number(item.current_price);
      const name = item.short_name || item.name || "";
      items.push(`
        <a class="rate-ticker-item etf-ticker-item ${direction}"
          href="https://finance.naver.com/item/main.naver?code=${encodeURIComponent(String(item.code || ""))}"
          target="_blank" rel="noopener noreferrer">
          <span class="etf-brand-label">${group.label}</span>
          <span class="rate-maturity">${escapeHtml(name)}</span>
          <strong>${Number.isFinite(price) ? `${formatInteger(price)}원` : "N/A"}</strong>
          <span class="rate-change">${changeText}</span>
        </a>
      `);
    });
  }
  if (!items.length) {
    track.classList.add("is-static");
    track.innerHTML = '<div class="rate-ticker-loading">표시할 KoAct·TIMEFOLIO ETF 시세가 없습니다.</div>';
    updated.textContent = "시세 없음";
    return;
  }
  fillLoopingTicker(track, items, 6);
  updated.textContent = payload.crawled_at_utc
    ? `${formatCompactDateTime(payload.crawled_at_utc)} 기준` : "수집 시각 없음";
  updated.title = `Naver Finance · ${items.length}개 ETF · 한국 시간(KST)`;
}

async function loadEtfBrandTickers() {
  try {
    const response = await fetch(ETF_BRANDS_URL, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status} for ETF brands`);
    renderEtfTicker(await response.json());
  } catch (error) {
    const track = document.getElementById("active-etf-ticker-track");
    track.classList.add("is-static");
    track.innerHTML = '<div class="rate-ticker-loading">ETF 시세를 불러오지 못했습니다.</div>';
    document.getElementById("active-etf-ticker-updated").textContent = "불러오기 실패";
    console.error(error);
  }
}

function bindEtfTickerDock() {
  const dock = document.getElementById("etf-ticker-dock");
  const button = document.getElementById("etf-ticker-pause");
  const setPaused = (paused) => {
    dock.classList.toggle("is-paused", paused);
    button.setAttribute("aria-pressed", String(paused));
    const label = paused ? "ETF 시세 흐름 재생" : "ETF 시세 흐름 일시정지";
    button.setAttribute("aria-label", label);
    button.title = label;
    button.querySelector("span").textContent = paused ? "▶" : "Ⅱ";
  };
  setPaused(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  button.addEventListener("click", () => setPaused(!dock.classList.contains("is-paused")));
}

function marketTone(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number === 0) {
    return "market-tone-flat";
  }
  return number > 0 ? "market-tone-up" : "market-tone-down";
}

function formatMarketAssetValue(asset, value) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return "N/A";
  }
  const digits = Number(asset?.decimals ?? 2);
  const prefix = asset?.group === "Crypto" ? "$" : "";
  return `${prefix}${formatNumber(number, digits)}`;
}

function marketHistoryForRange(history, range) {
  if (!Array.isArray(history) || !history.length || range === "2y") {
    return Array.isArray(history) ? history : [];
  }
  const daysByRange = {
    "1m": 31,
    "3m": 93,
    "6m": 186,
    "1y": 366
  };
  const days = daysByRange[range] || 93;
  const lastDate = new Date(`${history.at(-1).date}T00:00:00Z`);
  if (Number.isNaN(lastDate.getTime())) {
    return history;
  }
  const cutoff = lastDate.getTime() - days * 86400000;
  const filtered = history.filter((row) => {
    const time = new Date(`${row.date}T00:00:00Z`).getTime();
    return Number.isFinite(time) && time >= cutoff;
  });
  return filtered.length >= 2 ? filtered : history.slice(-2);
}

function marketSparkline(history, change) {
  const rows = marketHistoryForRange(history, "3m");
  const closes = rows
    .map((row) => Number(row.close))
    .filter(Number.isFinite);
  if (closes.length < 2) {
    return "";
  }
  const width = 92;
  const height = 46;
  const pad = 3;
  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const range = Math.max(max - min, 0.0001);
  const points = closes.map((value, index) => {
    const x = pad + index / (closes.length - 1) * (width - pad * 2);
    const y = pad + (max - value) / range * (height - pad * 2);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(" ");
  const areaPoints = `${pad},${height - pad} ${points} ${width - pad},${height - pad}`;
  const numericChange = Number(change);
  const color = numericChange > 0
    ? "#d8483f"
    : numericChange < 0
      ? "#3478c7"
      : "#83776a";
  return `
    <svg class="market-sparkline" viewBox="0 0 ${width} ${height}" aria-hidden="true">
      <polygon points="${areaPoints}" fill="${color}" fill-opacity=".09"></polygon>
      <polyline points="${points}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"></polyline>
    </svg>
  `;
}

function renderMarketOverviewCards() {
  const container = document.getElementById("market-overview-cards");
  if (!state.marketAssets.length) {
    container.innerHTML = "<div class='market-overview-loading'>표시할 시장 차트 데이터가 없습니다.</div>";
    return;
  }
  if (
    state.selectedMarketAsset
    && !state.marketAssets.some((asset) => asset.id === state.selectedMarketAsset)
  ) {
    state.selectedMarketAsset = null;
  }
  container.innerHTML = state.marketAssets.map((asset) => {
    const tone = marketTone(asset.change_pct);
    const cardTone = Number(asset.change_pct) > 0
      ? "market-card-up"
      : Number(asset.change_pct) < 0
        ? "market-card-down"
        : "market-card-flat";
    const direction = Number(asset.change_pct) > 0
      ? "▲"
      : Number(asset.change_pct) < 0
        ? "▼"
        : "—";
    return `
      <button
        class="market-asset-card ${cardTone} ${asset.id === state.selectedMarketAsset ? "is-selected" : ""}"
        type="button"
        data-market-asset="${escapeHtml(asset.id)}"
        aria-pressed="${asset.id === state.selectedMarketAsset ? "true" : "false"}"
        aria-label="${escapeHtml(asset.name)} ${escapeHtml(formatMarketAssetValue(asset, asset.current))}, ${direction} ${escapeHtml(formatSignedPercent(asset.change_pct, 2))}. 상세 차트 ${asset.id === state.selectedMarketAsset ? "닫기" : "열기"}"
      >
        <span class="market-asset-main">
          <span class="market-asset-label">${escapeHtml(asset.name)}</span>
          <span class="market-asset-value">${escapeHtml(formatMarketAssetValue(asset, asset.current))}</span>
          <span class="market-asset-change ${tone}">${direction} ${escapeHtml(formatSignedPercent(asset.change_pct, 2))}</span>
        </span>
        ${marketSparkline(asset.history, asset.change_pct)}
      </button>
    `;
  }).join("");
}

function renderMarketMainChart() {
  const asset = state.marketAssets.find(
    (item) => item.id === state.selectedMarketAsset
  );
  const shell = document.getElementById("market-chart-shell");
  const summary = document.getElementById("market-chart-summary");
  const container = document.getElementById("market-index-chart");
  if (!asset) {
    shell.hidden = true;
    summary.innerHTML = "";
    container.innerHTML = "";
    return;
  }
  shell.hidden = false;
  const rows = marketHistoryForRange(asset.history, state.marketChartRange);
  const closes = rows.map((row) => Number(row.close)).filter(Number.isFinite);
  if (closes.length < 2) {
    summary.innerHTML = "";
    container.innerHTML = "<div class='market-overview-loading'>유효한 차트 이력이 없습니다.</div>";
    return;
  }
  const periodReturn = closes[0]
    ? (closes.at(-1) / closes[0] - 1) * 100
    : null;
  const tone = marketTone(periodReturn);
  summary.innerHTML = `
    <p class="section-kicker">${escapeHtml(asset.group || "")} · ${escapeHtml(asset.symbol || "")}</p>
    <h3>${escapeHtml(asset.name)} <span class="${tone}">${escapeHtml(state.marketChartRange.toUpperCase())}</span></h3>
    <div class="market-chart-summary-line">
      <strong>${escapeHtml(formatMarketAssetValue(asset, closes.at(-1)))}</strong>
      <span class="${tone}">${escapeHtml(formatSignedPercent(periodReturn, 2))}</span>
    </div>
  `;

  const compactChart = window.matchMedia("(max-width: 640px)").matches;
  const width = compactChart ? 360 : 1120;
  const height = compactChart ? 220 : 300;
  const pad = compactChart
    ? { left: 48, right: 10, top: 14, bottom: 26 }
    : { left: 62, right: 18, top: 18, bottom: 30 };
  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const valueRange = Math.max(max - min, 0.0001);
  const x = (index) => pad.left
    + index / Math.max(closes.length - 1, 1) * (width - pad.left - pad.right);
  const y = (value) => pad.top
    + (max - value) / valueRange * (height - pad.top - pad.bottom);
  const points = closes.map(
    (value, index) => `${x(index).toFixed(2)},${y(value).toFixed(2)}`
  ).join(" ");
  const bottom = height - pad.bottom;
  const color = periodReturn > 0
    ? "#d8483f"
    : periodReturn < 0
      ? "#3478c7"
      : "#83776a";
  const fillId = `market-fill-${escapeHtml(asset.id)}`;
  const firstDate = formatCompactDate(rows[0]?.date);
  const lastDate = formatCompactDate(rows.at(-1)?.date);
  const mid = min + valueRange / 2;
  container.innerHTML = `
    <svg class="market-main-chart" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="${escapeHtml(asset.name)} ${escapeHtml(state.marketChartRange)} 가격 차트">
      <defs>
        <linearGradient id="${fillId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="${color}" stop-opacity=".24"></stop>
          <stop offset="1" stop-color="${color}" stop-opacity=".02"></stop>
        </linearGradient>
      </defs>
      <polygon points="${pad.left},${bottom} ${points} ${width - pad.right},${bottom}" fill="url(#${fillId})"></polygon>
      <polyline points="${points}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></polyline>
      <text class="market-chart-axis" x="${pad.left - 8}" y="${pad.top + 4}" text-anchor="end">${escapeHtml(formatMarketAssetValue(asset, max))}</text>
      <text class="market-chart-axis" x="${pad.left - 8}" y="${y(mid) + 4}" text-anchor="end">${escapeHtml(formatMarketAssetValue(asset, mid))}</text>
      <text class="market-chart-axis" x="${pad.left - 8}" y="${bottom}" text-anchor="end">${escapeHtml(formatMarketAssetValue(asset, min))}</text>
      <text class="market-chart-axis" x="${pad.left}" y="${height - 8}">${escapeHtml(firstDate)}</text>
      <text class="market-chart-axis" x="${width - pad.right}" y="${height - 8}" text-anchor="end">${escapeHtml(lastDate)}</text>
    </svg>
  `;
}

function renderMarketOverview() {
  renderMarketOverviewCards();
  renderMarketMainChart();
  document.querySelectorAll("[data-market-range]").forEach((button) => {
    button.classList.toggle(
      "is-active",
      button.dataset.marketRange === state.marketChartRange
    );
  });
}

function bindMarketOverview() {
  document.getElementById("market-overview-cards")?.addEventListener("click", (event) => {
    const card = event.target.closest("[data-market-asset]");
    if (!card) {
      return;
    }
    state.selectedMarketAsset = state.selectedMarketAsset === card.dataset.marketAsset
      ? null
      : card.dataset.marketAsset;
    renderMarketOverview();
  });
  document.querySelectorAll("[data-market-range]").forEach((button) => {
    button.addEventListener("click", () => {
      state.marketChartRange = button.dataset.marketRange;
      renderMarketOverview();
    });
  });
  const compactMarketChart = window.matchMedia("(max-width: 640px)");
  compactMarketChart.addEventListener?.("change", () => {
    if (state.selectedMarketAsset) {
      renderMarketMainChart();
    }
  });
}

async function loadMarketOverview() {
  try {
    const response = await fetch(`${MARKET_INDICES_URL}?v=${Date.now()}`, {
      cache: "no-store"
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} for market indices`);
    }
    const payload = await response.json();
    state.marketAssets = Array.isArray(payload.assets) ? payload.assets : [];
    const updated = new Date(payload.crawled_at_utc);
    document.getElementById("market-overview-updated").textContent =
      Number.isNaN(updated.getTime())
        ? "갱신일 확인 불가"
        : `${updated.toLocaleString("ko-KR")} 갱신`;
    renderMarketOverview();
  } catch (error) {
    document.getElementById("market-overview-cards").innerHTML =
      "<div class='market-overview-loading'>시장 차트 데이터를 불러오지 못했습니다.</div>";
    document.getElementById("market-chart-shell").hidden = true;
    document.getElementById("market-overview-updated").textContent = "Unavailable";
    console.error(error);
  }
}

function screenStatusLabel(status) {
  if (status === "pass") return "통과";
  if (status === "fail") return "탈락";
  return "판정 대기";
}

function confidenceLabel(value) {
  if (value === "high") return "높음";
  if (value === "medium") return "중간";
  return "낮음";
}

function marketMapGroupOptions(market) {
  if (market === "KR") {
    return [
      ["all", "한국 전체"],
      ["KOSPI", "코스피"],
      ["KOSDAQ", "코스닥"],
      ["top100", "시가총액 상위 100"],
      ["top200", "시가총액 상위 200"]
    ];
  }
  return [
    ["all", "미국 전체"],
    ["top100", "시가총액 상위 100"],
    ["top500", "시가총액 상위 500"],
    ["mega", "메가캡 · $200B 이상"],
    ["large", "대형주 · $10B 이상"]
  ];
}

function marketMapColorOptions(market) {
  if (market === "KR") {
    return [
      ["change_pct", "당일 등락률"],
      ["roe", "ROE"],
      ["foreigner_ratio", "외국인 보유율"]
    ];
  }
  return [
    ["change_pct", "당일 등락률"],
    ["return_1m", "1개월 수익률"],
    ["rsi14", "RSI(14)"]
  ];
}

function setSelectOptions(select, options, selectedValue) {
  if (!select) {
    return selectedValue;
  }
  select.innerHTML = options.map(([value, label]) => `
    <option value="${escapeHtml(value)}">${escapeHtml(label)}</option>
  `).join("");
  const available = options.some(([value]) => value === selectedValue);
  select.value = available ? selectedValue : options[0]?.[0] || "";
  return select.value;
}

function marketMapAllStocks() {
  return state.marketMapData?.markets?.[state.marketMapMarket]?.stocks || [];
}

const KOREA_MARKET_MAP_SECTOR_RULES = [
  ["정보기술", ["반도체", "전자", "디스플레이", "컴퓨터", "소프트웨어", "IT서비스", "통신장비", "핸드셋"]],
  ["헬스케어", ["제약", "바이오", "생물공학", "생명과학", "건강관리", "의료"]],
  ["금융", ["은행", "증권", "보험", "카드", "캐피탈", "금융", "창업투자"]],
  ["산업재", ["조선", "기계", "건설", "우주항공", "운송", "철도", "무역", "상업서비스", "전기장비", "전기제품", "복합기업", "항공사", "해운사", "건축제품"]],
  ["경기소비재", ["자동차", "화장품", "호텔", "레저", "백화점", "소매", "가정용", "섬유", "의류", "교육", "미디어", "엔터", "게임", "가구", "판매업체"]],
  ["필수소비재", ["식품", "음료", "담배", "생활용품"]],
  ["커뮤니케이션", ["통신서비스", "방송", "광고", "인터넷", "출판"]],
  ["소재", ["화학", "철강", "비철금속", "건축자재", "종이", "목재", "포장재"]],
  ["에너지", ["에너지", "석유", "가스"]],
  ["유틸리티", ["전기유틸리티", "가스유틸리티", "복합유틸리티"]],
  ["부동산", ["부동산", "리츠"]]
];

function marketMapKoreaBroadSector(industry) {
  const normalized = String(industry || "").replace(/\s+/g, "");
  if (!normalized || normalized === "기타") {
    return "기타";
  }
  const match = KOREA_MARKET_MAP_SECTOR_RULES.find(([, keywords]) =>
    keywords.some((keyword) => normalized.includes(keyword))
  );
  return match?.[0] || "기타";
}

function marketMapHierarchy(stock) {
  if (stock.market === "KR") {
    const industry = stock.industry || stock.sector || "기타";
    return {
      sector: stock.industry ? (stock.sector || "기타") : marketMapKoreaBroadSector(industry),
      industry
    };
  }
  return {
    sector: stock.sector || "Other",
    industry: stock.industry || "Other"
  };
}

function marketMapGroupStocks() {
  const stocks = marketMapAllStocks()
    .filter((stock) => Number.isFinite(Number(stock.market_cap)))
    .sort((a, b) => Number(b.market_cap) - Number(a.market_cap));
  const group = state.marketMapGroup;
  if (state.marketMapMarket === "KR") {
    if (group === "KOSPI" || group === "KOSDAQ") {
      return stocks.filter((stock) => stock.group === group);
    }
    if (group === "top100" || group === "top200") {
      return stocks.slice(0, group === "top100" ? 100 : 200);
    }
    return stocks;
  }
  if (group === "top100" || group === "top500") {
    return stocks.slice(0, group === "top100" ? 100 : 500);
  }
  if (group === "mega") {
    return stocks.filter((stock) => Number(stock.market_cap) >= 200e9);
  }
  if (group === "large") {
    return stocks.filter((stock) => Number(stock.market_cap) >= 10e9);
  }
  return stocks;
}

function renderMarketMapFilterOptions() {
  state.marketMapGroup = setSelectOptions(
    document.getElementById("market-map-group"),
    marketMapGroupOptions(state.marketMapMarket),
    state.marketMapGroup
  );
  state.marketMapColor = setSelectOptions(
    document.getElementById("market-map-color"),
    marketMapColorOptions(state.marketMapMarket),
    state.marketMapColor
  );
  const sectors = Array.from(
    new Set(marketMapGroupStocks().map((stock) => marketMapHierarchy(stock).sector))
  ).sort((a, b) => a.localeCompare(b, state.marketMapMarket === "KR" ? "ko" : "en"));
  state.marketMapSector = setSelectOptions(
    document.getElementById("market-map-sector"),
    [["all", "전체 섹터"], ...sectors.map((sector) => [sector, sector])],
    state.marketMapSector
  );
}

function filteredMarketMapStocks() {
  const search = state.marketMapSearch.trim().toLocaleLowerCase();
  return marketMapGroupStocks()
    .filter((stock) =>
      state.marketMapSector === "all"
      || marketMapHierarchy(stock).sector === state.marketMapSector
    )
    .filter((stock) => {
      if (!search) {
        return true;
      }
      const hierarchy = marketMapHierarchy(stock);
      return [stock.symbol, stock.name, hierarchy.sector, hierarchy.industry]
        .some((value) => String(value || "").toLocaleLowerCase().includes(search));
    });
}

function marketMapMetricConfig() {
  const configs = {
    change_pct: { label: "당일", center: 0, scale: 6, digits: 2, suffix: "%" },
    return_1m: { label: "1개월", center: 0, scale: 20, digits: 1, suffix: "%" },
    rsi14: { label: "RSI", center: 50, scale: 30, digits: 1, suffix: "" },
    roe: { label: "ROE", center: 0, scale: 25, digits: 1, suffix: "%" },
    foreigner_ratio: {
      label: "외국인",
      center: 20,
      scale: 25,
      digits: 1,
      suffix: "%"
    }
  };
  return configs[state.marketMapColor] || configs.change_pct;
}

function marketMapMetricValue(stock) {
  const value = Number(stock?.[state.marketMapColor]);
  return Number.isFinite(value) ? value : null;
}

function marketMapMetricText(stock) {
  const value = marketMapMetricValue(stock);
  if (value === null) {
    return "N/A";
  }
  const config = marketMapMetricConfig();
  const sign = value > 0 && ["change_pct", "return_1m", "roe"].includes(state.marketMapColor)
    ? "+"
    : "";
  return `${sign}${formatNumber(value, config.digits)}${config.suffix}`;
}

function marketMapTileStyle(stock) {
  const value = marketMapMetricValue(stock);
  const config = marketMapMetricConfig();
  if (value === null) {
    return "--map-tile-bg:var(--bg);--map-tile-color:var(--muted);--map-tile-border:var(--panel)";
  }
  const delta = (value - config.center) / config.scale;
  const intensity = Math.min(Math.abs(delta), 1);
  if (intensity < 0.05) {
    return "--map-tile-bg:var(--map-neutral);--map-tile-color:var(--text);--map-tile-border:var(--panel)";
  }
  const tone = delta > 0 ? "--map-up" : "--map-down";
  return `--map-tile-bg:color-mix(in srgb,var(${tone}) ${(intensity * 100).toFixed(1)}%,var(--map-neutral));--map-tile-color:var(--text);--map-tile-border:var(--panel)`;
}

function marketMapTileClass(index) {
  if (index < 3) {
    return "is-xl";
  }
  if (index < 12) {
    return "is-lg";
  }
  if (index < 30) {
    return "is-md";
  }
  return "is-sm";
}

function marketMapPrice(stock) {
  return stock.market === "KR"
    ? formatPrice(Number(stock.price))
    : `$${formatNumber(Number(stock.price), 2)}`;
}

function marketMapCap(stock) {
  return stock.market === "KR"
    ? formatMarketCap(Number(stock.market_cap))
    : formatUsdCompact(Number(stock.market_cap));
}

function formatMarketMapOptional(value, formatter) {
  if (value === null || value === undefined || value === "") {
    return "N/A";
  }
  const number = Number(value);
  return Number.isFinite(number) ? formatter(number) : "N/A";
}

const PORTFOLIO_POSITIONS = {
  ST: { x: 50, y: 12, label: "ST · 최전방 공격수", group: "attack" },
  FW: { x: 50, y: 18, label: "FW · 중앙 공격수", group: "attack" },
  CF: { x: 50, y: 18, label: "CF · 중앙 공격수", group: "attack" },
  SS: { x: 50, y: 23, label: "SS · 세컨드 스트라이커", group: "attack" },
  LF: { x: 32, y: 24, label: "LF · 왼쪽 포워드", group: "attack" },
  RF: { x: 68, y: 24, label: "RF · 오른쪽 포워드", group: "attack" },
  LWF: { x: 18, y: 27, label: "LWF · 왼쪽 윙포워드", group: "attack" },
  WF: { x: 50, y: 29, label: "WF · 윙포워드", group: "attack" },
  RWF: { x: 82, y: 27, label: "RWF · 오른쪽 윙포워드", group: "attack" },
  LW: { x: 18, y: 29, label: "LW · 왼쪽 공격수", group: "attack" },
  RW: { x: 82, y: 29, label: "RW · 오른쪽 공격수", group: "attack" },
  AM: { x: 50, y: 38, label: "AM · 공격형 미드필더", group: "midfield" },
  LAM: { x: 34, y: 40, label: "LAM · 왼쪽 공격형 미드필더", group: "midfield" },
  RAM: { x: 66, y: 40, label: "RAM · 오른쪽 공격형 미드필더", group: "midfield" },
  LM: { x: 18, y: 49, label: "LM · 왼쪽 미드필더", group: "midfield" },
  LCM: { x: 36, y: 52, label: "LCM · 왼쪽 중앙 미드필더", group: "midfield" },
  CM: { x: 50, y: 52, label: "CM · 중앙 미드필더", group: "midfield" },
  RCM: { x: 64, y: 52, label: "RCM · 오른쪽 중앙 미드필더", group: "midfield" },
  RM: { x: 82, y: 49, label: "RM · 오른쪽 미드필더", group: "midfield" },
  DM: { x: 50, y: 63, label: "DM · 수비형 미드필더", group: "midfield" },
  LDM: { x: 36, y: 63, label: "LDM · 왼쪽 수비형 미드필더", group: "midfield" },
  RDM: { x: 64, y: 63, label: "RDM · 오른쪽 수비형 미드필더", group: "midfield" },
  WB: { x: 50, y: 69, label: "WB · 윙백", group: "defense" },
  LWB: { x: 14, y: 67, label: "LWB · 왼쪽 윙백", group: "defense" },
  RWB: { x: 86, y: 67, label: "RWB · 오른쪽 윙백", group: "defense" },
  LB: { x: 14, y: 75, label: "LB · 왼쪽 수비수", group: "defense" },
  LCB: { x: 36, y: 76, label: "LCB · 왼쪽 센터백", group: "defense" },
  CB: { x: 50, y: 75, label: "CB · 중앙 수비수", group: "defense" },
  RCB: { x: 64, y: 76, label: "RCB · 오른쪽 센터백", group: "defense" },
  RB: { x: 86, y: 75, label: "RB · 오른쪽 수비수", group: "defense" },
  SW: { x: 50, y: 84, label: "SW · 스위퍼", group: "defense" },
  GK: { x: 50, y: 92, label: "GK · 골키퍼", group: "goalkeeper" }
};

const PORTFOLIO_POSITION_ALIASES = {
  CAM: "AM",
  CDM: "DM",
  RL: "RM",
  FWD: "CF",
  WG: "WF",
  MF: "CM",
  DF: "CB",
  FB: "CB",
  G: "GK",
  GOALKEEPER: "GK",
  공격수: "ST",
  미드필더: "CM",
  수비수: "CB",
  골키퍼: "GK"
};

function clonePortfolioData(payload) {
  return JSON.parse(JSON.stringify(payload));
}

function normalizePortfolioPosition(value) {
  const raw = String(value || "CM").trim().toUpperCase();
  const normalized = PORTFOLIO_POSITION_ALIASES[raw] || raw;
  return PORTFOLIO_POSITIONS[normalized] ? normalized : "CM";
}

function portfolioPositionCoordinates(holding, occurrence, total) {
  const position = normalizePortfolioPosition(holding.position);
  const base = PORTFOLIO_POSITIONS[position];
  const spacing = position === "GK" ? 8 : 13;
  const xOffset = (occurrence - ((total - 1) / 2)) * spacing;
  return {
    position,
    x: clamp(base.x + xOffset, 9, 91),
    y: base.y,
    label: base.label,
    group: base.group
  };
}

function portfolioLayoutHoldings(holdings) {
  const totals = new Map();
  holdings.forEach((holding) => {
    const position = normalizePortfolioPosition(holding.position);
    totals.set(position, (totals.get(position) || 0) + 1);
  });
  const occurrences = new Map();
  return holdings.map((holding) => {
    const position = normalizePortfolioPosition(holding.position);
    const occurrence = occurrences.get(position) || 0;
    occurrences.set(position, occurrence + 1);
    return {
      ...holding,
      layout: portfolioPositionCoordinates(holding, occurrence, totals.get(position) || 1)
    };
  });
}

function portfolioNamesByGroup(holdings, group) {
  const names = holdings
    .filter((holding) => holding.layout.group === group)
    .map((holding) => holding.name);
  return names.length ? names.join(" · ") : "비어 있음";
}

function portfolioTextMarkup(value) {
  if (!value) {
    return '<span class="portfolio-note-empty">아직 입력하지 않았습니다.</span>';
  }
  return escapeHtml(value).replace(/\n/g, "<br>");
}

function portfolioCrestTheme(code, name, type) {
  if (type === "cash" || code === "CASH") return "cash";
  const known = {
    "042700": "hanmi",
    "000660": "hynix",
    "214450": "pharma",
    "383220": "fnf",
    "138040": "meritz",
    "005930": "samsung"
  };
  return known[code] || (String(name || "").length <= 4 ? "compact" : "default");
}

function portfolioMark(code, name, type) {
  if (type === "cash" || code === "CASH") return "CASH";
  return String(name || code || "?").replace(/\s+/g, "").slice(0, 5);
}

function renderPortfolioBoard() {
  const container = document.getElementById("portfolio-board");
  const payload = state.portfolioData;
  if (!container || !payload) {
    return;
  }
  const holdings = portfolioLayoutHoldings(Array.isArray(payload.holdings) ? payload.holdings : []);
  const stockHoldings = holdings.filter((holding) => holding.type !== "cash");
  const cashHolding = holdings.find((holding) => holding.type === "cash");
  const changes = Array.isArray(payload.changes) ? payload.changes.slice(0, 3) : [];
  const stockWeight = stockHoldings.reduce((sum, holding) => sum + (Number(holding.weight_pct) || 0), 0);
  const cashWeight = Number(cashHolding?.weight_pct) || 0;

  container.innerHTML = `
    <div class="portfolio-head">
      <div>
        <p class="section-kicker">Portfolio Tactics</p>
        <h2 id="portfolio-board-title">${escapeHtml(payload.title || "나의 포트폴리오")}</h2>
        <p>ST·CF·SS·WF·AM·CM·LM·RM·DM·WB·CB·SW·GK 등 포지션을 입력하면 전술판의 표준 위치에 자동 배치합니다. 같은 포지션은 서로 겹치지 않게 펼쳐집니다.</p>
      </div>
      <div class="portfolio-head-side">
        <div class="portfolio-head-meta">
          <span>${escapeHtml(payload.formation || "자유 전술")}</span>
          <strong>${stockHoldings.length}종목 + ${cashHolding ? "GK" : "현금 없음"}</strong>
          <small>${state.portfolioUsingLocal ? "이 브라우저의 편집값 적용 중" : "공개 JSON 기본값"}</small>
        </div>
        <div class="portfolio-head-actions">
          <button type="button" data-portfolio-add>+ 종목 추가</button>
          <button type="button" data-portfolio-export>JSON 내보내기</button>
          ${state.portfolioUsingLocal ? '<button type="button" data-portfolio-reset>공개 기본값 복원</button>' : ""}
        </div>
      </div>
    </div>

    <div class="portfolio-kpis">
      <div><span>보유 종목</span><strong>${stockHoldings.length}개</strong><small>현금은 별도 GK</small></div>
      <div><span>현재 배분</span><strong>주식 ${formatNumber(stockWeight, 1)}%</strong><small>현금 ${formatNumber(cashWeight, 1)}%</small></div>
    </div>

    <div class="portfolio-layout">
      <div class="portfolio-pitch" aria-label="포트폴리오 축구 전술판">
        <span class="portfolio-pitch-halfway" aria-hidden="true"></span>
        <span class="portfolio-pitch-circle" aria-hidden="true"></span>
        <span class="portfolio-pitch-box is-top" aria-hidden="true"></span>
        <span class="portfolio-pitch-box is-bottom" aria-hidden="true"></span>
        ${holdings.map((holding) => `
          <button
            type="button"
            class="portfolio-player"
            style="--player-x:${holding.layout.x}%;--player-y:${holding.layout.y}%"
            data-portfolio-code="${escapeHtml(holding.code)}"
            aria-label="${escapeHtml(`${holding.name} 투자 노트 보기`)}"
          >
            <span class="portfolio-position-chip">${escapeHtml(holding.layout.position)}</span>
            <span class="portfolio-crest is-${escapeHtml(holding.crest_theme || "default")}">
              ${escapeHtml(holding.mark || holding.name)}
            </span>
            <span class="portfolio-player-card">
              <strong>${escapeHtml(holding.name)}</strong>
              <small>${escapeHtml(holding.role || holding.layout.label)}</small>
              <em>${formatPercent(Number(holding.weight_pct), 1)}</em>
            </span>
          </button>
        `).join("")}
      </div>

      <aside class="portfolio-tactics">
        <div class="portfolio-tactics-card">
          <p>전술 포인트</p>
          <h3>사용자가 정한 역할로 읽는 포트폴리오</h3>
          <ul>
            <li><span>공격</span><strong>${escapeHtml(portfolioNamesByGroup(holdings, "attack"))}</strong></li>
            <li><span>미드필드</span><strong>${escapeHtml(portfolioNamesByGroup(holdings, "midfield"))}</strong></li>
            <li><span>수비</span><strong>${escapeHtml(portfolioNamesByGroup(holdings, "defense"))}</strong></li>
            <li><span>골키퍼</span><strong>${escapeHtml(portfolioNamesByGroup(holdings, "goalkeeper"))}</strong></li>
          </ul>
        </div>
        <div class="portfolio-tactics-card is-change">
          <p>구성 및 변동 사항</p>
          ${changes.length ? changes.map((change) => `
            <div class="portfolio-change-row">
              <span>${escapeHtml(change.type || "변동")}</span>
              <strong>${escapeHtml(change.reason || "-")}</strong>
              <small>${escapeHtml(change.date || "")}</small>
            </div>
          `).join("") : '<div class="portfolio-change-row"><strong>기록된 변동이 없습니다.</strong></div>'}
        </div>
      </aside>
    </div>

    <p class="portfolio-disclaimer">브라우저에서 수정한 내용은 이 기기에만 저장됩니다. JSON 내보내기 파일을 공개 저장소의 data/portfolio.json에 반영하면 모든 기기에 공개할 수 있습니다.</p>
  `;
}

function portfolioHoldingByCode(code) {
  return state.portfolioData?.holdings?.find((holding) => holding.code === code) || null;
}

function closePortfolioModal() {
  const modal = document.getElementById("portfolio-modal");
  if (modal) modal.hidden = true;
  state.portfolioSelectedCode = null;
  state.portfolioModalMode = "detail";
  document.body.classList.remove("market-map-modal-open");
}

function renderPortfolioNoteCard(title, value, key) {
  return `
    <section class="portfolio-note-card is-${key}">
      <h4>${escapeHtml(title)}</h4>
      <p>${portfolioTextMarkup(value)}</p>
    </section>
  `;
}

function renderPortfolioDetail(holding) {
  const notes = holding.notes || {};
  const position = normalizePortfolioPosition(holding.position);
  const sourceUrls = Array.isArray(notes.source_urls) ? notes.source_urls : [];
  return `
    <button type="button" class="market-map-modal-close" data-portfolio-close aria-label="닫기">×</button>
    <div class="portfolio-detail-head">
      <span class="portfolio-crest is-${escapeHtml(holding.crest_theme || "default")}">${escapeHtml(holding.mark || holding.name)}</span>
      <div>
        <p>${escapeHtml(PORTFOLIO_POSITIONS[position].label)}</p>
        <h3 id="portfolio-modal-title">${escapeHtml(holding.name)}</h3>
        <span>${escapeHtml(holding.code)} · 비중 ${formatPercent(Number(holding.weight_pct), 1)}</span>
      </div>
    </div>
    <div class="portfolio-note-grid">
      ${renderPortfolioNoteCard("투자 아이디어", notes.investment_idea, "idea")}
      ${renderPortfolioNoteCard("주가 추이 및 개인적 해석", notes.price_view, "price")}
      ${renderPortfolioNoteCard("주요 변수", notes.key_variables, "variables")}
      ${renderPortfolioNoteCard("시나리오", notes.scenario, "scenario")}
      ${renderPortfolioNoteCard("주가 전망 및 촉매", notes.catalysts, "catalysts")}
    </div>
    ${sourceUrls.length ? `
      <div class="portfolio-note-sources">
        <span>참고 자료</span>
        ${sourceUrls.map((url, index) => `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">자료 ${index + 1}</a>`).join("")}
      </div>
    ` : ""}
    <div class="portfolio-detail-actions">
      <button type="button" data-portfolio-edit="${escapeHtml(holding.code)}">내용·포지션 편집</button>
      ${holding.type !== "cash" ? `<button type="button" data-portfolio-open-market="${escapeHtml(holding.code)}">국내 종목 상세 보기</button>` : ""}
    </div>
  `;
}

function renderPortfolioEditor(holding = null) {
  const isNew = !holding;
  const notes = holding?.notes || {};
  const position = normalizePortfolioPosition(holding?.position || "CM");
  return `
    <button type="button" class="market-map-modal-close" data-portfolio-close aria-label="닫기">×</button>
    <div class="portfolio-editor-head">
      <p>Portfolio Editor</p>
      <h3 id="portfolio-modal-title">${isNew ? "종목 추가" : `${escapeHtml(holding.name)} 편집`}</h3>
      <span>입력값은 이 브라우저에 저장되며 JSON으로 내보낼 수 있습니다.</span>
    </div>
    <form id="portfolio-editor-form" class="portfolio-editor-form">
      <input type="hidden" name="original_code" value="${escapeHtml(holding?.code || "")}">
      <div class="portfolio-editor-grid">
        <label><span>종목코드 또는 종목명</span><input name="code" value="${escapeHtml(holding?.code || "")}" placeholder="예: 214450 또는 파마리서치" required></label>
        <label><span>표시 이름</span><input name="name" value="${escapeHtml(holding?.name || "")}" placeholder="비워두면 종목 데이터에서 검색"></label>
        <label><span>포지션 코드</span><input name="position" list="portfolio-position-options" value="${escapeHtml(position)}" placeholder="ST, FW, CF, WF, AM, LM, RM, CB, GK" required></label>
        <label><span>비중 (%)</span><input name="weight_pct" type="number" min="0" max="100" step="0.01" value="${Number(holding?.weight_pct ?? 0)}"></label>
        <label class="is-wide"><span>전술 역할 한 줄</span><input name="role" value="${escapeHtml(holding?.role || "")}" placeholder="예: 리쥬란 글로벌 성장"></label>
      </div>
      <datalist id="portfolio-position-options">
        ${Object.entries(PORTFOLIO_POSITIONS).map(([code, item]) => `<option value="${code}">${escapeHtml(item.label)}</option>`).join("")}
      </datalist>
      <label><span>투자 아이디어</span><textarea name="investment_idea" rows="5">${escapeHtml(notes.investment_idea || "")}</textarea></label>
      <label><span>주가 추이 및 개인적 해석</span><textarea name="price_view" rows="4">${escapeHtml(notes.price_view || "")}</textarea></label>
      <label><span>주요 변수</span><textarea name="key_variables" rows="6">${escapeHtml(notes.key_variables || "")}</textarea></label>
      <label><span>시나리오</span><textarea name="scenario" rows="7">${escapeHtml(notes.scenario || "")}</textarea></label>
      <label><span>주가 전망 및 촉매</span><textarea name="catalysts" rows="5">${escapeHtml(notes.catalysts || "")}</textarea></label>
      <div class="portfolio-editor-actions">
        <button type="submit">저장</button>
        <button type="button" data-portfolio-cancel>취소</button>
        ${!isNew ? '<button type="button" class="is-danger" data-portfolio-delete>종목 삭제</button>' : ""}
      </div>
    </form>
  `;
}

function renderPortfolioModal() {
  const modal = document.getElementById("portfolio-modal");
  const container = document.getElementById("portfolio-detail");
  if (!modal || !container) return;
  const holding = portfolioHoldingByCode(state.portfolioSelectedCode);
  if (state.portfolioModalMode === "add") {
    container.innerHTML = renderPortfolioEditor(null);
  } else if (state.portfolioModalMode === "edit" && holding) {
    container.innerHTML = renderPortfolioEditor(holding);
  } else if (holding) {
    container.innerHTML = renderPortfolioDetail(holding);
  } else {
    closePortfolioModal();
    return;
  }
  modal.hidden = false;
  document.body.classList.add("market-map-modal-open");
}

function openPortfolioStock(code) {
  state.portfolioSelectedCode = code;
  state.portfolioModalMode = "detail";
  renderPortfolioModal();
}

function openPortfolioMarketDetail(code) {
  const stock = state.marketMapData?.markets?.KR?.stocks?.find((row) => row.symbol === code);
  closePortfolioModal();
  if (stock) {
    state.marketMapSelected = `KR:${code}`;
    renderMarketMapDetail(stock);
    return;
  }
  if (state.rawStocks.some((row) => row.code === code)) {
    state.selectedCode = code;
    switchWorkspace("valuation");
    document.getElementById("selected-stock-workbench")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function persistPortfolioData(payload) {
  payload.count = payload.holdings.length;
  payload.stock_count = payload.holdings.filter((holding) => holding.type !== "cash").length;
  payload.as_of = new Date().toISOString().slice(0, 10);
  state.portfolioData = payload;
  state.portfolioUsingLocal = true;
  localStorage.setItem(PORTFOLIO_STORAGE_KEY, JSON.stringify(payload));
  renderPortfolioBoard();
}

function resolvePortfolioStock(query, name) {
  const normalized = String(query || "").trim();
  return state.rawStocks.find((stock) =>
    stock.code === normalized || stock.name === normalized || stock.name === String(name || "").trim()
  ) || null;
}

function savePortfolioEditor(form) {
  const formData = new FormData(form);
  const originalCode = String(formData.get("original_code") || "").trim();
  const query = String(formData.get("code") || "").trim();
  const inputName = String(formData.get("name") || "").trim();
  const rawStock = resolvePortfolioStock(query, inputName);
  const isCash = query.toUpperCase() === "CASH" || query === "현금" || inputName === "현금";
  const code = isCash ? "CASH" : (rawStock?.code || query.toUpperCase());
  const name = isCash ? "현금" : (inputName || rawStock?.name || query);
  if (!code || !name) {
    window.alert("종목코드 또는 종목명을 입력해주세요.");
    return;
  }
  const payload = clonePortfolioData(state.portfolioData);
  const existing = portfolioHoldingByCode(originalCode);
  const duplicate = payload.holdings.find((holding) => holding.code === code && holding.code !== originalCode);
  if (duplicate) {
    window.alert("이미 포트폴리오에 있는 종목입니다.");
    return;
  }
  const type = isCash ? "cash" : "stock";
  const holding = {
    code,
    name,
    type,
    weight_pct: Number(formData.get("weight_pct")) || 0,
    position: normalizePortfolioPosition(formData.get("position")),
    role: String(formData.get("role") || "").trim(),
    mark: existing?.mark || portfolioMark(code, name, type),
    crest_theme: existing?.crest_theme || portfolioCrestTheme(code, name, type),
    notes: {
      ...(existing?.notes || {}),
      investment_idea: String(formData.get("investment_idea") || "").trim(),
      price_view: String(formData.get("price_view") || "").trim(),
      key_variables: String(formData.get("key_variables") || "").trim(),
      scenario: String(formData.get("scenario") || "").trim(),
      catalysts: String(formData.get("catalysts") || "").trim()
    }
  };
  const index = payload.holdings.findIndex((item) => item.code === originalCode);
  if (index >= 0) payload.holdings[index] = holding;
  else payload.holdings.push(holding);
  payload.changes = [
    {
      type: index >= 0 ? "내용 수정" : "신규 편입",
      date: new Date().toISOString().slice(0, 10),
      reason: `${name} · ${holding.position} 포지션 ${index >= 0 ? "수정" : "추가"}`
    },
    ...(payload.changes || [])
  ].slice(0, 20);
  persistPortfolioData(payload);
  state.portfolioSelectedCode = code;
  state.portfolioModalMode = "detail";
  renderPortfolioModal();
}

function deletePortfolioHolding() {
  const holding = portfolioHoldingByCode(state.portfolioSelectedCode);
  if (!holding || !window.confirm(`${holding.name}을(를) 포트폴리오에서 삭제할까요?`)) return;
  const payload = clonePortfolioData(state.portfolioData);
  payload.holdings = payload.holdings.filter((item) => item.code !== holding.code);
  payload.changes = [
    { type: "제외", date: new Date().toISOString().slice(0, 10), reason: `${holding.name} 포트폴리오 제외` },
    ...(payload.changes || [])
  ].slice(0, 20);
  persistPortfolioData(payload);
  closePortfolioModal();
}

function exportPortfolioJson() {
  const blob = new Blob([`${JSON.stringify(state.portfolioData, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `portfolio-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function resetPortfolioData() {
  if (!window.confirm("이 브라우저에서 수정한 내용을 지우고 공개 JSON 기본값으로 되돌릴까요?")) return;
  localStorage.removeItem(PORTFOLIO_STORAGE_KEY);
  state.portfolioData = clonePortfolioData(state.portfolioDefaultData);
  state.portfolioUsingLocal = false;
  renderPortfolioBoard();
}

function bindPortfolioBoard() {
  document.getElementById("portfolio-board")?.addEventListener("click", (event) => {
    const player = event.target.closest("[data-portfolio-code]");
    if (player) openPortfolioStock(player.dataset.portfolioCode);
    else if (event.target.closest("[data-portfolio-add]")) {
      state.portfolioSelectedCode = null;
      state.portfolioModalMode = "add";
      renderPortfolioModal();
    } else if (event.target.closest("[data-portfolio-export]")) exportPortfolioJson();
    else if (event.target.closest("[data-portfolio-reset]")) resetPortfolioData();
  });
  document.getElementById("portfolio-modal")?.addEventListener("click", (event) => {
    if (event.target.closest("[data-portfolio-close]")) closePortfolioModal();
  });
  document.getElementById("portfolio-detail")?.addEventListener("click", (event) => {
    const edit = event.target.closest("[data-portfolio-edit]");
    const market = event.target.closest("[data-portfolio-open-market]");
    if (edit) {
      state.portfolioSelectedCode = edit.dataset.portfolioEdit;
      state.portfolioModalMode = "edit";
      renderPortfolioModal();
    } else if (market) openPortfolioMarketDetail(market.dataset.portfolioOpenMarket);
    else if (event.target.closest("[data-portfolio-cancel]")) {
      if (state.portfolioSelectedCode) {
        state.portfolioModalMode = "detail";
        renderPortfolioModal();
      } else closePortfolioModal();
    } else if (event.target.closest("[data-portfolio-delete]")) deletePortfolioHolding();
  });
  document.getElementById("portfolio-detail")?.addEventListener("submit", (event) => {
    if (event.target.matches("#portfolio-editor-form")) {
      event.preventDefault();
      savePortfolioEditor(event.target);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !document.getElementById("portfolio-modal")?.hidden) {
      closePortfolioModal();
    }
  });
}

async function loadPortfolio() {
  const container = document.getElementById("portfolio-board");
  try {
    const response = await fetch(`${PORTFOLIO_URL}?v=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status} for portfolio`);
    const publicPayload = await response.json();
    state.portfolioDefaultData = publicPayload;
    const localPayload = localStorage.getItem(PORTFOLIO_STORAGE_KEY);
    if (localPayload) {
      try {
        state.portfolioData = JSON.parse(localPayload);
        state.portfolioUsingLocal = true;
      } catch (storageError) {
        localStorage.removeItem(PORTFOLIO_STORAGE_KEY);
        state.portfolioData = clonePortfolioData(publicPayload);
        state.portfolioUsingLocal = false;
        console.warn("손상된 로컬 포트폴리오를 공개 기본값으로 복원했습니다.", storageError);
      }
    } else {
      state.portfolioData = clonePortfolioData(publicPayload);
      state.portfolioUsingLocal = false;
    }
    renderPortfolioBoard();
  } catch (error) {
    if (container) container.innerHTML = '<div class="portfolio-loading">포트폴리오 데이터를 불러오지 못했습니다.</div>';
    console.error(error);
  }
}

function renderMarketMapKpis(stocks) {
  const container = document.getElementById("market-map-kpis");
  if (!container) {
    return;
  }
  const capTotal = stocks.reduce((sum, stock) => sum + (Number(stock.market_cap) || 0), 0);
  const weightedChange = capTotal
    ? stocks.reduce(
      (sum, stock) => sum
        + (Number(stock.change_pct) || 0) * (Number(stock.market_cap) || 0),
      0
    ) / capTotal
    : 0;
  const rising = stocks.filter((stock) => Number(stock.change_pct) > 0).length;
  const sectors = new Set(stocks.map((stock) => marketMapHierarchy(stock).sector)).size;
  const capText = state.marketMapMarket === "KR"
    ? formatMarketCap(capTotal)
    : formatUsdCompact(capTotal);
  container.innerHTML = [
    ["표시 대상", `${formatInteger(stocks.length)}개`, `${sectors}개 섹터`],
    ["시총 합계", capText, "현재 필터 기준"],
    ["가중 등락", formatSignedPercent(weightedChange, 2), "시가총액 가중"],
    ["상승 비율", stocks.length ? formatPercent(rising / stocks.length * 100, 1) : "N/A", `${rising}개 상승`]
  ].map(([label, value, note]) => `
    <div class="market-map-kpi">
      <span>${escapeHtml(label)}</span>
      <strong class="${label === "가중 등락" ? marketTone(weightedChange) : ""}">${escapeHtml(value)}</strong>
      <small>${escapeHtml(note)}</small>
    </div>
  `).join("");
}

function renderMarketMapDetail(stock) {
  const container = document.getElementById("market-map-detail");
  const modal = document.getElementById("market-map-modal");
  if (!container || !modal) {
    return;
  }
  if (!stock) {
    modal.hidden = true;
    container.innerHTML = "";
    document.body.classList.remove("market-map-modal-open");
    return;
  }
  modal.hidden = false;
  document.body.classList.add("market-map-modal-open");
  const isKorea = stock.market === "KR";
  const hierarchy = marketMapHierarchy(stock);
  const metrics = isKorea
    ? [
      ["시가총액", marketMapCap(stock)],
      ["거래량", formatMarketMapOptional(stock.volume, formatInteger)],
      ["ROE", formatMarketMapOptional(stock.roe, (value) => formatPercent(value, 1))],
      ["PBR", formatMarketMapOptional(stock.pbr, (value) => formatNumber(value, 2))],
      ["PER", formatMarketMapOptional(stock.per, (value) => formatNumber(value, 2))],
      ["외국인", formatMarketMapOptional(
        stock.foreigner_ratio,
        (value) => formatPercent(value, 1)
      )]
    ]
    : [
      ["시가총액", marketMapCap(stock)],
      ["거래량", formatMarketMapOptional(stock.volume, formatInteger)],
      ["RSI(14)", formatMarketMapOptional(stock.rsi14, (value) => formatNumber(value, 1))],
      ["1주 수익률", formatMarketMapOptional(
        stock.return_1w,
        (value) => formatSignedPercent(value, 1)
      )],
      ["1개월 수익률", formatMarketMapOptional(
        stock.return_1m,
        (value) => formatSignedPercent(value, 1)
      )],
      ["3개월 수익률", formatMarketMapOptional(
        stock.return_3m,
        (value) => formatSignedPercent(value, 1)
      )]
    ];
  container.innerHTML = `
    <button
      type="button"
      class="market-map-modal-close"
      data-market-map-close
      aria-label="종목 상세 팝업 닫기"
    >×</button>
    <div class="market-map-detail-head">
      <div>
        <p>${escapeHtml(`${hierarchy.sector} · ${hierarchy.industry}`)}</p>
        <h3 id="market-map-modal-title">${escapeHtml(isKorea ? stock.name : stock.symbol)}</h3>
        <span>${escapeHtml(isKorea ? stock.symbol : stock.name)}</span>
      </div>
      <span class="market-map-detail-change ${marketTone(stock.change_pct)}">
        ${escapeHtml(formatSignedPercent(Number(stock.change_pct), 2))}
      </span>
    </div>
    <div class="market-map-detail-price">${escapeHtml(marketMapPrice(stock))}</div>
    <div class="market-map-detail-grid">
      ${metrics.map(([label, value]) => `
        <div>
          <span>${escapeHtml(label)}</span>
          <strong>${escapeHtml(value)}</strong>
        </div>
      `).join("")}
    </div>
    <div class="market-map-detail-actions">
      <button type="button" data-market-map-jump="${isKorea ? "valuation" : "us"}" data-market-map-symbol="${escapeHtml(stock.symbol)}">
        ${isKorea ? "가치평가에서 보기" : "미국 시장에서 보기"}
      </button>
      <a href="${escapeHtml(stock.url)}" target="_blank" rel="noopener noreferrer">원문 시세 ↗</a>
    </div>
  `;
}

function closeMarketMapModal({ render = true } = {}) {
  state.marketMapSelected = null;
  document.getElementById("market-map-modal")?.setAttribute("hidden", "");
  document.body.classList.remove("market-map-modal-open");
  if (render) {
    renderMarketMap();
  }
}

function marketMapWeight(item) {
  const value = Number(item?.[state.marketMapSize]);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

function marketMapInsetRect(rect, left, top, right = left, bottom = top) {
  return {
    x: rect.x + left,
    y: rect.y + top,
    w: Math.max(0, rect.w - left - right),
    h: Math.max(0, rect.h - top - bottom)
  };
}

function marketMapSquarify(items, bounds, weightAccessor) {
  const weighted = items
    .map((item) => ({ item, weight: Math.max(0, Number(weightAccessor(item)) || 0) }))
    .filter((entry) => entry.weight > 0)
    .sort((a, b) => b.weight - a.weight);
  const totalWeight = weighted.reduce((sum, entry) => sum + entry.weight, 0);
  const totalArea = Math.max(0, bounds.w * bounds.h);
  if (!weighted.length || !totalWeight || !totalArea) {
    return [];
  }

  weighted.forEach((entry) => {
    entry.area = entry.weight / totalWeight * totalArea;
  });

  const output = [];
  const remaining = { ...bounds };
  const worstRatio = (row, shortSide) => {
    if (!row.length || shortSide <= 0) {
      return Number.POSITIVE_INFINITY;
    }
    const sum = row.reduce((total, entry) => total + entry.area, 0);
    const largest = Math.max(...row.map((entry) => entry.area));
    const smallest = Math.min(...row.map((entry) => entry.area));
    if (!sum || !smallest) {
      return Number.POSITIVE_INFINITY;
    }
    const sideSquared = shortSide * shortSide;
    return Math.max(
      sideSquared * largest / (sum * sum),
      (sum * sum) / (sideSquared * smallest)
    );
  };
  const placeRow = (row) => {
    const rowArea = row.reduce((total, entry) => total + entry.area, 0);
    if (remaining.w >= remaining.h) {
      const stripWidth = remaining.h ? rowArea / remaining.h : 0;
      let cursor = remaining.y;
      row.forEach((entry, index) => {
        const height = stripWidth
          ? (index === row.length - 1 ? remaining.y + remaining.h - cursor : entry.area / stripWidth)
          : 0;
        output.push({
          item: entry.item,
          rect: { x: remaining.x, y: cursor, w: stripWidth, h: height }
        });
        cursor += height;
      });
      remaining.x += stripWidth;
      remaining.w = Math.max(0, remaining.w - stripWidth);
    } else {
      const stripHeight = remaining.w ? rowArea / remaining.w : 0;
      let cursor = remaining.x;
      row.forEach((entry, index) => {
        const width = stripHeight
          ? (index === row.length - 1 ? remaining.x + remaining.w - cursor : entry.area / stripHeight)
          : 0;
        output.push({
          item: entry.item,
          rect: { x: cursor, y: remaining.y, w: width, h: stripHeight }
        });
        cursor += width;
      });
      remaining.y += stripHeight;
      remaining.h = Math.max(0, remaining.h - stripHeight);
    }
  };

  let row = [];
  weighted.forEach((entry) => {
    const shortSide = Math.min(remaining.w, remaining.h);
    const nextRow = [...row, entry];
    if (!row.length || worstRatio(nextRow, shortSide) <= worstRatio(row, shortSide)) {
      row = nextRow;
      return;
    }
    placeRow(row);
    row = [entry];
  });
  if (row.length) {
    placeRow(row);
  }
  return output;
}

function marketMapRectStyle(rect) {
  return [
    `left:${rect.x.toFixed(2)}px`,
    `top:${rect.y.toFixed(2)}px`,
    `width:${Math.max(0, rect.w).toFixed(2)}px`,
    `height:${Math.max(0, rect.h).toFixed(2)}px`
  ].join(";");
}

function marketMapTileMarkup(stock, rect) {
  const key = `${stock.market}:${stock.symbol}`;
  const primary = stock.market === "KR" ? stock.name : stock.symbol;
  const secondary = stock.market === "KR" ? stock.symbol : stock.name;
  const area = rect.w * rect.h;
  const showPrimary = rect.w >= 38 && rect.h >= 22;
  const showMetric = rect.w >= 54 && rect.h >= 39;
  const showSecondary = area >= 13500 && rect.w >= 96 && rect.h >= 68;
  const sizeClass = area >= 32000
    ? "is-xl"
    : area >= 10500
      ? "is-lg"
      : area >= 2800
        ? "is-md"
        : "is-sm";
  return `
    <button
      type="button"
      class="market-heatmap-tile ${sizeClass} ${key === state.marketMapSelected ? "is-selected" : ""}"
      style="${marketMapRectStyle(marketMapInsetRect(rect, 1, 1))};${marketMapTileStyle(stock)}"
      data-market-map-key="${escapeHtml(key)}"
      aria-label="${escapeHtml(`${primary}, ${marketMapMetricConfig().label} ${marketMapMetricText(stock)}`)}"
      aria-pressed="${key === state.marketMapSelected ? "true" : "false"}"
      title="${escapeHtml(`${primary} · ${secondary} · ${marketMapMetricConfig().label} ${marketMapMetricText(stock)}`)}"
    >
      ${showPrimary ? `<strong>${escapeHtml(primary)}</strong>` : ""}
      ${showSecondary ? `<span class="market-heatmap-tile-name">${escapeHtml(secondary)}</span>` : ""}
      ${showMetric ? `<span class="market-heatmap-tile-value">${escapeHtml(marketMapMetricText(stock))}</span>` : ""}
    </button>
  `;
}

function marketMapIndustryMarkup(group, rect, showIndustryFrame) {
  const showTitle = showIndustryFrame && rect.w >= 78 && rect.h >= 48;
  const headerHeight = showTitle ? 17 : 0;
  const stockBounds = marketMapInsetRect(
    { x: 0, y: 0, w: rect.w, h: rect.h },
    2,
    headerHeight + 2,
    2,
    2
  );
  const stockRects = marketMapSquarify(group.stocks, stockBounds, marketMapWeight);
  return `
    <div
      class="market-heatmap-industry ${showIndustryFrame ? "" : "is-flat"}"
      style="${marketMapRectStyle(rect)}"
      title="${escapeHtml(`${group.industry} · ${group.stocks.length}개 종목`)}"
    >
      ${showTitle ? `<span class="market-heatmap-industry-title">${escapeHtml(group.industry)}</span>` : ""}
      ${stockRects.map(({ item, rect: stockRect }) =>
        marketMapTileMarkup(item, stockRect)
      ).join("")}
    </div>
  `;
}

function renderMarketHeatmap(stocks) {
  const container = document.getElementById("market-heatmap");
  if (!container) {
    return;
  }
  const sorted = [...stocks].sort((a, b) => marketMapWeight(b) - marketMapWeight(a));
  const visible = state.marketMapLimit > 0
    ? sorted.slice(0, state.marketMapLimit)
    : sorted;
  if (!visible.length) {
    container.innerHTML = `
      <div class="market-map-loading">현재 조건에 맞는 종목이 없습니다.</div>
    `;
    renderMarketMapDetail(null);
    return;
  }

  const containerRect = container.getBoundingClientRect();
  const containerStyle = window.getComputedStyle(container);
  const horizontalBorder = (Number.parseFloat(containerStyle.borderLeftWidth) || 0)
    + (Number.parseFloat(containerStyle.borderRightWidth) || 0);
  const verticalBorder = (Number.parseFloat(containerStyle.borderTopWidth) || 0)
    + (Number.parseFloat(containerStyle.borderBottomWidth) || 0);
  const width = Math.max(0, Math.floor(containerRect.width - horizontalBorder));
  const height = Math.max(0, Math.floor(containerRect.height - verticalBorder));
  if (width < 20 || height < 20) {
    return;
  }

  const visibleKeys = new Set(visible.map((stock) => `${stock.market}:${stock.symbol}`));
  if (state.marketMapSelected && !visibleKeys.has(state.marketMapSelected)) {
    state.marketMapSelected = null;
  }

  const sectors = new Map();
  visible.forEach((stock) => {
    const hierarchy = marketMapHierarchy(stock);
    if (!sectors.has(hierarchy.sector)) {
      sectors.set(hierarchy.sector, {
        sector: hierarchy.sector,
        stocks: [],
        industries: new Map()
      });
    }
    const sector = sectors.get(hierarchy.sector);
    sector.stocks.push(stock);
    if (!sector.industries.has(hierarchy.industry)) {
      sector.industries.set(hierarchy.industry, []);
    }
    sector.industries.get(hierarchy.industry).push(stock);
  });

  const sectorGroups = Array.from(sectors.values()).map((group) => ({
    ...group,
    weight: group.stocks.reduce((sum, stock) => sum + marketMapWeight(stock), 0),
    cap: group.stocks.reduce((sum, stock) => sum + (Number(stock.market_cap) || 0), 0)
  }));
  const sectorRects = marketMapSquarify(
    sectorGroups,
    { x: 0, y: 0, w: width, h: height },
    (group) => group.weight
  );

  container.innerHTML = sectorRects.map(({ item: group, rect }) => {
    const weightedChange = group.cap
      ? group.stocks.reduce(
        (sum, stock) => sum
          + (Number(stock.change_pct) || 0) * (Number(stock.market_cap) || 0),
        0
      ) / group.cap
      : 0;
    const showSectorTitle = rect.w >= 76 && rect.h >= 42;
    const sectorHeaderHeight = showSectorTitle ? 24 : 0;
    const industryBounds = marketMapInsetRect(
      { x: 0, y: 0, w: rect.w, h: rect.h },
      3,
      sectorHeaderHeight + 3,
      3,
      3
    );
    const industries = Array.from(group.industries.entries()).map(
      ([industry, industryStocks]) => ({
        industry,
        stocks: industryStocks,
        weight: industryStocks.reduce((sum, stock) => sum + marketMapWeight(stock), 0)
      })
    );
    const industryRects = marketMapSquarify(
      industries,
      industryBounds,
      (industry) => industry.weight
    );
    const showIndustryFrames = industries.length > 1 && rect.w >= 150 && rect.h >= 100;
    return `
      <section
        class="market-heatmap-sector"
        style="${marketMapRectStyle(marketMapInsetRect(rect, 1, 1))}"
      >
        ${showSectorTitle ? `
          <button
            type="button"
            class="market-heatmap-sector-head"
            data-market-map-sector-filter="${escapeHtml(group.sector)}"
            title="${escapeHtml(`${group.sector}만 보기`)}"
          >
            <strong>${escapeHtml(group.sector)}</strong>
            <span class="${marketTone(weightedChange)}">${escapeHtml(formatSignedPercent(weightedChange, 2))}</span>
          </button>
        ` : ""}
        ${industryRects.map(({ item: industry, rect: industryRect }) =>
          marketMapIndustryMarkup(industry, industryRect, showIndustryFrames)
        ).join("")}
      </section>
    `;
  }).join("");

  const selected = visible.find(
    (stock) => `${stock.market}:${stock.symbol}` === state.marketMapSelected
  );
  renderMarketMapDetail(selected || null);
}

function renderMarketMap() {
  if (!state.marketMapData) {
    return;
  }
  const stocks = filteredMarketMapStocks();
  renderMarketMapKpis(stocks);
  renderMarketHeatmap(stocks);
}

function resetMarketMap() {
  state.marketMapMarket = "KR";
  state.marketMapGroup = "KOSPI";
  state.marketMapSector = "all";
  state.marketMapColor = "change_pct";
  state.marketMapSize = "market_cap";
  state.marketMapLimit = 500;
  state.marketMapSearch = "";
  state.marketMapSelected = null;
  document.getElementById("market-map-market").value = state.marketMapMarket;
  document.getElementById("market-map-size").value = state.marketMapSize;
  document.getElementById("market-map-limit").value = String(state.marketMapLimit);
  document.getElementById("market-map-search").value = "";
  renderMarketMapFilterOptions();
  renderMarketMap();
}

function bindMarketMap() {
  const bindings = [
    ["market-map-market", "change", (event) => {
      state.marketMapMarket = event.target.value;
      state.marketMapGroup = state.marketMapMarket === "KR" ? "KOSPI" : "top500";
      state.marketMapSector = "all";
      state.marketMapColor = "change_pct";
      state.marketMapSelected = null;
      renderMarketMapFilterOptions();
      renderMarketMap();
    }],
    ["market-map-group", "change", (event) => {
      state.marketMapGroup = event.target.value;
      state.marketMapSector = "all";
      state.marketMapSelected = null;
      renderMarketMapFilterOptions();
      renderMarketMap();
    }],
    ["market-map-sector", "change", (event) => {
      state.marketMapSector = event.target.value;
      state.marketMapSelected = null;
      renderMarketMap();
    }],
    ["market-map-color", "change", (event) => {
      state.marketMapColor = event.target.value;
      renderMarketMap();
    }],
    ["market-map-size", "change", (event) => {
      state.marketMapSize = event.target.value;
      renderMarketMap();
    }],
    ["market-map-limit", "change", (event) => {
      const value = Number(event.target.value);
      state.marketMapLimit = Number.isFinite(value) ? value : 500;
      renderMarketMap();
    }],
    ["market-map-search", "input", (event) => {
      state.marketMapSearch = event.target.value;
      state.marketMapSelected = null;
      renderMarketMap();
    }]
  ];
  bindings.forEach(([id, eventName, handler]) => {
    document.getElementById(id)?.addEventListener(eventName, handler);
  });
  document.getElementById("market-map-reset")?.addEventListener("click", resetMarketMap);
  document.getElementById("market-heatmap")?.addEventListener("click", (event) => {
    const tile = event.target.closest("[data-market-map-key]");
    if (tile) {
      state.marketMapSelected = tile.dataset.marketMapKey;
      renderMarketMap();
      return;
    }
    const sector = event.target.closest("[data-market-map-sector-filter]");
    if (sector) {
      state.marketMapSector = sector.dataset.marketMapSectorFilter;
      state.marketMapSelected = null;
      document.getElementById("market-map-sector").value = state.marketMapSector;
      renderMarketMap();
    }
  });
  document.getElementById("market-map-modal")?.addEventListener("click", (event) => {
    if (event.target.closest("[data-market-map-close]")) {
      closeMarketMapModal();
    }
  });
  document.getElementById("market-map-detail")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-market-map-jump]");
    if (!button) {
      return;
    }
    const symbol = button.dataset.marketMapSymbol;
    closeMarketMapModal({ render: false });
    if (button.dataset.marketMapJump === "valuation") {
      if (state.rawStocks.some((stock) => stock.code === symbol)) {
        state.selectedCode = symbol;
        switchWorkspace("valuation");
        setTimeout(() => {
          document.getElementById("selected-stock-workbench")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 120);
      }
    } else {
      state.usSelectedSymbol = symbol;
      switchWorkspace("us");
      setTimeout(() => {
        renderUsWorkspace();
        document.getElementById("us-selected-summary")
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 900);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !document.getElementById("market-map-modal")?.hidden) {
      closeMarketMapModal();
    }
  });
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (state.marketMapData) {
        renderMarketMap();
      }
    }, 140);
  });
}

async function loadMarketMap() {
  const heatmap = document.getElementById("market-heatmap");
  try {
    const response = await fetch(`${MARKET_HEATMAP_URL}?v=${Date.now()}`, {
      cache: "no-store"
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} for market heatmap`);
    }
    const payload = await response.json();
    state.marketMapData = payload;
    document.getElementById("market-map-market").value = state.marketMapMarket;
    const updated = new Date(payload.crawled_at_utc);
    document.getElementById("market-map-updated").textContent =
      Number.isNaN(updated.getTime())
        ? "갱신 시각 확인 불가"
        : `${updated.toLocaleString("ko-KR")} 갱신`;
    renderMarketMapFilterOptions();
    renderMarketMap();
  } catch (error) {
    heatmap.innerHTML = `
      <div class="market-map-loading">시장 히트맵 데이터를 불러오지 못했습니다.</div>
    `;
    document.getElementById("market-map-updated").textContent = "Unavailable";
    console.error(error);
  }
}

const TODAY_NEWS_LABELS = {
  semiconductor: "반도체",
  it: "IT",
  us: "미국",
  kospi: "코스피",
  kosdaq: "코스닥",
  korea_rates: "국내 금리",
  korea_flow: "국내 수급",
  us_rates: "미국 금리",
  battery: "2차전지",
  bio: "바이오"
};

function newsCategoryLabel(category) {
  return state.todayNewsLabels?.[category]
    || TODAY_NEWS_LABELS[category]
    || category;
}

function kstDateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Date(date.getTime() + 9 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

function newsSourceName(link) {
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return "뉴스";
  }
}

function newsThumbnailUrl(row) {
  try {
    const url = new URL(row?.thumbnail_url || "");
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function formatNewsTimestamp(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "시간 미상";
  }
  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (elapsedMinutes < 60) {
    return `${elapsedMinutes}분 전`;
  }
  if (elapsedMinutes < 1440) {
    return `${Math.floor(elapsedMinutes / 60)}시간 전`;
  }
  return formatCompactDate(value);
}

function todayNewsRows() {
  const categoryRows = state.todayNewsItems.filter(
    (row) => (row.categories || []).includes(state.todayNewsCategory)
  );
  const todayKey = kstDateKey(new Date());
  const todaysRows = categoryRows.filter(
    (row) => kstDateKey(row.published_at) === todayKey
  );
  return {
    rows: (todaysRows.length ? todaysRows : categoryRows).slice(0, 9),
    isToday: todaysRows.length > 0,
    categoryCount: todaysRows.length || categoryRows.length
  };
}

function renderTodayNews() {
  const container = document.getElementById("today-news-content");
  const { rows, isToday, categoryCount } = todayNewsRows();
  document.querySelectorAll("[data-today-news-category]").forEach((button) => {
    const selected = button.dataset.todayNewsCategory === state.todayNewsCategory;
    button.classList.toggle("is-active", selected);
    button.setAttribute("aria-selected", selected ? "true" : "false");
  });
  if (!rows.length) {
    container.innerHTML = `
      <div class="today-news-loading">
        ${escapeHtml(newsCategoryLabel(state.todayNewsCategory))} 뉴스가 아직 없습니다. 다음 뉴스 수집 후 표시됩니다.
      </div>
    `;
    return;
  }
  const [featured, ...rest] = rows;
  const featuredSource = newsSourceName(featured.link);
  const featuredLink = escapeHtml(featured.link || "#");
  const featuredThumbnail = newsThumbnailUrl(featured);
  container.innerHTML = `
    <a class="today-news-feature ${featuredThumbnail ? "has-thumbnail" : ""}" href="${featuredLink}" target="_blank" rel="noopener">
      ${featuredThumbnail ? `
        <img
          class="today-news-feature-image"
          src="${escapeHtml(featuredThumbnail)}"
          alt=""
          referrerpolicy="no-referrer"
          decoding="async"
        >
      ` : ""}
      <span class="today-news-feature-tag">${escapeHtml(newsCategoryLabel(state.todayNewsCategory))} · ${isToday ? "오늘" : "최근"}</span>
      <h3>${escapeHtml(featured.title || "-")}</h3>
      <p>${escapeHtml(featured.description || "")}</p>
      <span class="today-news-feature-meta">
        <span>${escapeHtml(featuredSource)}</span>
        <span>·</span>
        <span>${escapeHtml(formatNewsTimestamp(featured.published_at))}</span>
      </span>
    </a>
    <div class="today-news-list">
      ${rest.slice(0, 4).map((row, index) => {
        const thumbnail = newsThumbnailUrl(row);
        return `
          <a class="today-news-item ${thumbnail ? "has-thumbnail" : ""}" href="${escapeHtml(row.link || "#")}" target="_blank" rel="noopener">
            <span class="today-news-rank">${index + 2}</span>
            <span class="today-news-item-main">
              <h3>${escapeHtml(row.title || "-")}</h3>
              <span class="today-news-item-meta">
                <span>${escapeHtml(newsSourceName(row.link))}</span>
                <span>·</span>
                <span>${escapeHtml(formatNewsTimestamp(row.published_at))}</span>
              </span>
            </span>
            ${thumbnail ? `
              <img
                class="today-news-item-image"
                src="${escapeHtml(thumbnail)}"
                alt=""
                loading="lazy"
                referrerpolicy="no-referrer"
                decoding="async"
              >
            ` : ""}
          </a>
        `;
      }).join("")}
    </div>
  `;
  container.querySelectorAll(".today-news-feature-image, .today-news-item-image").forEach((image) => {
    image.addEventListener("error", () => {
      image.closest(".has-thumbnail")?.classList.remove("has-thumbnail");
      image.remove();
    }, { once: true });
  });
  document.getElementById("today-news-updated").textContent =
    `${isToday ? "오늘" : "최근"} ${categoryCount}건 · ${newsCategoryLabel(state.todayNewsCategory)}`;
}

function bindTodayNews() {
  document.querySelectorAll("[data-today-news-category]").forEach((button) => {
    button.addEventListener("click", () => {
      state.todayNewsCategory = button.dataset.todayNewsCategory;
      renderTodayNews();
    });
  });
  document.getElementById("open-intelligence-news")?.addEventListener("click", () => {
    switchWorkspace("intelligence");
    document.getElementById("news-feed")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

async function loadTodayNews() {
  try {
    const response = await fetch(`${NAVER_NEWS_URL}?v=${Date.now()}`, {
      cache: "no-store"
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} for NAVER news`);
    }
    const payload = await response.json();
    state.todayNewsItems = Array.isArray(payload.items) ? payload.items : [];
    state.todayNewsLabels = payload.category_labels || {};
    state.todayNewsCrawledAt = payload.crawled_at_utc || null;
    state.featureData.news = payload;
    renderTodayNews();
    return payload;
  } catch (error) {
    document.getElementById("today-news-content").innerHTML =
      "<div class='today-news-loading'>오늘의 뉴스는 다음 뉴스 수집 후 표시됩니다.</div>";
    document.getElementById("today-news-updated").textContent = "Unavailable";
    console.error(error);
    return { items: [] };
  }
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function average(values) {
  if (!values.length) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function standardDeviation(values) {
  if (values.length < 2) {
    return 0;
  }

  const mean = average(values);
  const variance = values.reduce((sum, value) => sum + ((value - mean) ** 2), 0) / values.length;
  return Math.sqrt(variance);
}

const VALUATION_REASON_LABELS = {
  not_corporate_security: "기업 재무평가 미적용(ETF·ETN 등)",
  unsupported_currency: "외화 재무제표의 원화 주당가치 환산 미지원",
  unverified_reporting_period: "연간 손익 기간 원문 미확인",
  non_annual_reporting_period: "사업보고서가 12개월 실적이 아니므로 기간 재구성 필요",
  report_period_mismatch: "사용한 연간 실적과 공시 원문 기준일 불일치",
  balance_period_mismatch: "평균 자본·자산의 기초·기말이 정확히 1년 간격이 아님",
  unreconciled_financial_components: "공시 손익·자본 구성항목의 합계 불일치",
  missing_latest_report: "최신 재무제표 미확보",
  stale_report: "최신 기준기간 자료 부족",
  missing_capital: "같은 기간의 지배주주 자본·자산 부족",
  nonpositive_equity: "기초·기말 자본이 0 이하",
  capital_impairment: "자본잠식",
  recent_capital_impairment: "최근 자본잠식·과소자본 이력",
  thin_equity: "지배주주 자본/자산 5% 미만",
  invalid_assets: "자산 검증 실패",
  missing_income: "최근 12개월 이익 산출자료 부족",
  unverified_discontinued_operations: "중단영업 손익 확인 불가",
  material_discontinued_profit: "중단영업이익 포함",
  continuing_loss: "계속영업 순이익 0 이하",
  owners_loss: "지배주주 순이익 0 이하",
  missing_roe: "최근 12개월 ROE 자료 부족",
  invalid_bps: "양수인 원화 BPS 확인 불가",
  unverified_inputs: "재무 입력값 검증 미완료",
  conflicting_financial_sources: "재무 원본 간 수치 불일치"
};

// These are screening warnings, not missing or inconsistent inputs to the formula.
const VALUATION_WARNINGS = new Set([
  "continuing_loss", "owners_loss", "material_discontinued_profit", "recent_capital_impairment"
]);

function requiredValuationPeriod(now = new Date(), fiscalMonth = 12, reportingSchedule = null) {
  const kst = seoulDay.format(now);
  const year = Number(kst.slice(0, 4));
  const today = Date.parse(`${kst}T00:00:00Z`);
  if (reportingSchedule && Object.keys(reportingSchedule).length) {
    let required = "";
    for (let fiscalYear = year - 2; fiscalYear <= year + 1; fiscalYear += 1) {
      for (const [key, days] of Object.entries(reportingSchedule)) {
        const month = Number(key);
        if (!Number.isInteger(month) || month < 1 || month > 12 || ![45, 60, 90].includes(days)) continue;
        const end = new Date(Date.UTC(fiscalYear, month, 0));
        let deadline = month === 12 && days === 90 ? Date.UTC(fiscalYear + 1, 2, 31) : end.getTime() + days * 86400000;
        while ([0, 6].includes(new Date(deadline).getUTCDay())) deadline += 86400000;
        const period = end.toISOString().slice(0, 10);
        if (deadline <= today && period > required) required = period;
      }
    }
    if (required) return required;
  }
  if (Number.isInteger(fiscalMonth) && fiscalMonth >= 1 && fiscalMonth < 12) {
    let required = "";
    for (let fiscalYear = year - 2; fiscalYear <= year + 1; fiscalYear += 1) {
      for (const offset of [0, 3, 6, 9]) {
        const end = new Date(Date.UTC(fiscalYear, fiscalMonth - offset, 0));
        const deadline = end.getTime() + (offset === 0 ? 90 : 45) * 86400000;
        const period = end.toISOString().slice(0, 10);
        if (deadline <= today && period > required) required = period;
      }
    }
    return required;
  }
  let end = `${year - 1}-09-30`;
  if (kst >= `${year}-03-31`) end = `${year - 1}-12-31`;
  for (const suffix of ["03-31", "06-30", "09-30"]) {
    const candidate = `${year}-${suffix}`;
    if (today >= Date.parse(`${candidate}T00:00:00Z`) + 45 * 86400000) end = candidate;
  }
  return end;
}

function applyValuationMetrics(stock, payload, reportingPeriods) {
  const saved = payload?.metrics?.[stock.code];
  const metrics = saved ? { ...saved, quality_reasons: [...(saved.quality_reasons || [])] }
    : { eligible: false, quality_reasons: ["missing_latest_report"] };
  const fiscalMonth = metrics.fiscal_month || 12;
  const scheduleKey = fiscalMonth + JSON.stringify(metrics.reporting_schedule || null);
  let requiredEnd = reportingPeriods?.get(scheduleKey);
  if (requiredEnd === undefined) {
    requiredEnd = requiredValuationPeriod(new Date(), fiscalMonth, metrics.reporting_schedule);
    reportingPeriods?.set(scheduleKey, requiredEnd);
  }
  if (metrics.period_end && metrics.period_end < requiredEnd) {
    metrics.eligible = false;
    metrics.quality_reasons = [...new Set([...metrics.quality_reasons, "stale_report"])];
  }
  const bps = metrics.bps;
  const eps = metrics.eps;
  const blockers = metrics.quality_reasons.filter(reason => !VALUATION_WARNINGS.has(reason));
  if (!blockers.length) {
    if (!Number.isFinite(metrics.roe_pct)) blockers.push("missing_roe");
    if (!Number.isFinite(bps) || bps <= 0) blockers.push("invalid_bps");
    if (!metrics.eligible && !metrics.quality_reasons.length) blockers.push("unverified_inputs");
  }
  const price = Number.isFinite(stock.current_price) && stock.current_price > 0 ? stock.current_price : null;
  const financials = metrics.financials || {};
  const inHundredMillion = (value) => Number.isFinite(value) ? value / 1e8 : null;
  return {
    ...stock,
    vendorRoe: stock.roe,
    roe: Number.isFinite(metrics.roe_pct) ? metrics.roe_pct : null,
    roa: Number.isFinite(metrics.roa_pct) ? metrics.roa_pct : null,
    pbr: price !== null && Number.isFinite(bps) && bps > 0 ? price / bps : null,
    per: price !== null && Number.isFinite(eps) && eps !== 0 ? price / eps : null,
    eps: Number.isFinite(eps) ? eps : null,
    property_total_krw_100m: inHundredMillion(financials.assets),
    debt_total_krw_100m: inHundredMillion(financials.liabilities),
    sales_krw_100m: inHundredMillion(financials.revenue_ytd),
    operating_profit_krw_100m: inHundredMillion(financials.operating_income_ytd),
    net_income_krw_100m: inHundredMillion(metrics.net_income),
    sales_increasing_rate: financials.revenue_yoy_pct ?? null,
    operating_profit_increasing_rate: financials.operating_income_yoy_pct ?? null,
    reserve_ratio: null,
    valuationMetrics: metrics,
    valuationBlockers: blockers,
    valuationEligible: blockers.length === 0
  };
}

function valuationPeriodLabel(stock) {
  const m = stock.valuationMetrics || {};
  if (!m.period_start || !m.period_end) return "기준기간 자료 부족";
  return `${m.period_start}~${m.period_end} ${m.method?.startsWith("ttm") ? "TTM" : "연간"} · ${m.basis === "CFS" ? "연결" : "별도"}`;
}

function valuationQualityLabel(stock) {
  const missingCapital = Object.values(stock.valuationMetrics?.capital_inputs || {}).flatMap((input) => {
    const fields = [["assets", "자산총계"], ["equity", "자본총계"], ["owners_equity", "지배주주 자본"]]
      .filter(([key]) => !Number.isFinite(input[key])).map(([, label]) => label);
    return fields.length ? [`${input.expected_period_end || input.period_end || "기간 미확인"}: ${fields.join("·")}`] : [];
  });
  const missing = Object.entries(stock.valuationMetrics?.income_inputs || {}).flatMap(([phase, input]) => {
    const fields = [["net_income", "전체 순이익"], ["owners_net_income", "지배주주 순이익"],
      ["continuing_net_income", "계속영업 손익"], ["discontinued_net_income", "중단영업 손익"]]
      .filter(([key]) => !Number.isFinite(input[key])).map(([, label]) => label);
    return fields.length ? [`${input.period_end || "기간 미확인"} ${phase === "annual" ? "연간" : "누적"}: ${fields.join("·")}`] : [];
  });
  const reasons = stock.valuationEligible ? stock.valuationMetrics?.quality_reasons : stock.valuationBlockers;
  return !reasons?.length ? (stock.valuationEligible ? "재무 검증 통과" : "재무 입력값 미확인")
    : reasons
      .map((reason) => reason === "missing_income" && missing.length
        ? `실적 항목 미확인 (${missing.join(" / ")})`
        : reason === "missing_capital" && missingCapital.length
          ? `자본·자산 항목 미확인 (${missingCapital.join(" / ")})`
        : reason === "non_annual_reporting_period" && stock.valuationMetrics?.reporting_period_issue
          ? `12개월 실적 재구성 필요 (${stock.valuationMetrics.reporting_period_issue.period_start}~${stock.valuationMetrics.reporting_period_issue.period_end}, ${stock.valuationMetrics.reporting_period_issue.duration_days}일 실적)`
          : VALUATION_REASON_LABELS[reason] || reason).join(" · ");
}

function valuationPriceDate() {
  return state.marketDataUpdatedAt ? formatCompactDateTime(state.marketDataUpdatedAt) : "시세 기준일 미확인";
}

function nEstimatePeriodLabel(stock) {
  const period = state.financialNPeriod;
  if (stock.nModel?.engine === "empirical_persistence" && period?.start_year && period?.end_year) {
    return `${period.start_year}~${period.end_year} 연간 이력`;
  }
  return `${stock.valuationMetrics?.period_end || "기준기간 미확인"} 실적 기준`;
}

let coverageStocks;
function renderValuationCoverage() {
  if (coverageStocks === state.rawStocks) return;
  const excluded = state.rawStocks.filter((stock) => !stock.valuationEligible);
  const reasons = new Map();
  excluded.forEach((stock) => (stock.valuationBlockers || []).forEach((reason) => {
    reasons.set(reason, (reasons.get(reason) || 0) + 1);
  }));
  const summary = document.getElementById("valuation-exclusion-summary");
  const content = document.getElementById("valuation-exclusion-details");
  if (!summary || !content) return;
  coverageStocks = state.rawStocks;
  summary.textContent = `전체 시장에서 재무 입력값 사용 불가 ${excluded.length.toLocaleString("ko-KR")}개 · 사유 보기`;
  const requiredEnd = [state.valuationMetricsPayload?.required_period_end || "", requiredValuationPeriod()].sort().at(-1);
  content.innerHTML = `<p>필요 기준기간: ${escapeHtml(requiredEnd)}. 아래 사유는 중복될 수 있습니다. 종목을 선택하면 개별 사유를 확인할 수 있습니다.</p><p>${[...reasons].map(([key, count]) => `${escapeHtml(VALUATION_REASON_LABELS[key] || key)} ${count.toLocaleString("ko-KR")}개`).join(" · ")}</p>`;
}

function getBookValuePerShare(stock) {
  if (stock.valuationMetrics) {
    return stock.valuationEligible && Number.isFinite(stock.valuationMetrics.bps)
      ? stock.valuationMetrics.bps : null;
  }
  if (!stock.current_price || !stock.pbr || stock.pbr <= 0) {
    return null;
  }

  return stock.current_price / stock.pbr;
}

function compoundFairPrice(stock, params) {
  const bps0 = getBookValuePerShare(stock);
  if (!(bps0 > 0) || !Number.isFinite(params.assumedRoe)) {
    return null;
  }

  const roe = params.assumedRoe / 100;
  const discount = params.discountRate / 100;
  const duration = params.durationYears;

  if (
    !Number.isFinite(roe)
    || !Number.isFinite(discount)
    || !Number.isFinite(duration)
    || roe <= -1
    || discount <= -1
    || duration < 0
  ) {
    return null;
  }

  const fairPrice = bps0 * (((1 + roe) / (1 + discount)) ** duration);
  return Number.isFinite(fairPrice) ? fairPrice : null;
}

function marketImpliedN(
  roePercent,
  pbr,
  discountPercent = MARKET_IMPLIED_DISCOUNT_PCT
) {
  return marketImpliedDurationResult(roePercent, pbr, discountPercent).years;
}

function marketImpliedDurationResult(
  roePercent,
  pbr,
  discountPercent = MARKET_IMPLIED_DISCOUNT_PCT
) {
  if (
    !Number.isFinite(roePercent)
    || !Number.isFinite(pbr)
    || !Number.isFinite(discountPercent)
    || pbr <= 0
    || discountPercent <= -100
  ) {
    return { years: null, status: "invalid_inputs" };
  }

  if (roePercent <= -100) return { years: null, status: "nonpositive_growth" };
  if (roePercent === discountPercent) {
    return { years: null, status: pbr === 1 ? "any_duration" : "equal_rates" };
  }
  if (pbr === 1) return { years: 0, status: "at_book" };

  // log1p keeps the inverse stable when ROE is close to the required return.
  const logGrowth = Math.log1p((roePercent - discountPercent) / (100 + discountPercent));
  const impliedN = Math.log(pbr) / logGrowth;
  if (!Number.isFinite(impliedN)) return { years: null, status: "invalid_inputs" };
  if (impliedN < 0) return { years: null, status: pbr > 1 ? "below_required" : "above_required" };
  return { years: impliedN, status: pbr < 1 ? "declining" : "calculated" };
}

function estimateMarketImpliedDuration(stock) {
  if (!stock.valuationEligible) return { years: null, status: "excluded" };
  return marketImpliedDurationResult(stock.roe, stock.pbr);
}

function formatMarketImpliedN(stock) {
  return Number.isFinite(stock.marketImpliedN) ? formatNeededYears(stock.marketImpliedN)
    : stock.marketImpliedDuration?.status === "any_duration" ? "기간 무관" : "역산 불가";
}

function marketImpliedNDescription(stock) {
  return durationExplanation(stock.marketImpliedDuration?.status);
}

function estimateLongTermReturn(stock, params) {
  if (!stock.valuationEligible || !Number.isFinite(stock.pbr) || stock.pbr <= 0
      || !Number.isFinite(params.assumedRoe) || params.assumedRoe <= -100
      || !Number.isFinite(params.durationYears) || params.durationYears <= 0) return null;
  const result = Math.expm1(Math.log1p(params.assumedRoe / 100)
    - Math.log(stock.pbr) / params.durationYears) * 100;
  return Number.isFinite(result) ? result : null;
}

function riskInputNumber(inputs, field) {
  const raw = inputs?.[field];
  if (raw === null || raw === undefined || String(raw).trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function calculatePositionRisk(inputs) {
  const loss = riskInputNumber(inputs, "failureLossPct");
  const budget = riskInputNumber(inputs, "lossBudgetPct");
  const weight = riskInputNumber(inputs, "positionWeightPct");
  const validLoss = loss !== null && loss > 0 && loss <= 100;
  const validBudget = budget !== null && budget >= 0 && budget <= 100;
  const validWeight = weight !== null && weight >= 0 && weight <= 100;
  const portfolioLossPct = validLoss && validWeight ? weight * loss / 100 : null;
  return {
    failureLossPct: validLoss ? loss : null,
    maxWeightPct: validLoss && validBudget ? Math.min(100, budget * 100 / loss) : null,
    portfolioLossPct,
    budgetExceeded: validBudget && portfolioLossPct !== null
      ? portfolioLossPct > budget + 1e-10 : null
  };
}

function calculateBinaryKelly(inputs) {
  const probability = riskInputNumber(inputs, "winProbabilityPct");
  const upside = riskInputNumber(inputs, "upsidePct");
  const loss = riskInputNumber(inputs, "failureLossPct");
  const years = riskInputNumber(inputs, "horizonYears");
  if (probability === null || probability <= 0 || probability >= 100
      || upside === null || upside <= 0 || loss === null || loss <= 0 || loss > 100
      || years === null || years <= 0 || years > 50) return null;
  const p = probability / 100;
  const rawFraction = p / (loss / 100) - (1 - p) / (upside / 100);
  if (!Number.isFinite(rawFraction)) return null;
  // Scale the unconstrained Kelly value before imposing a no-borrowing limit.
  return {
    horizonYears: years,
    rawWeightPct: rawFraction * 100,
    fullWeightPct: clamp(rawFraction, 0, 1) * 100,
    halfWeightPct: clamp(rawFraction / 2, 0, 1) * 100,
    quarterWeightPct: clamp(rawFraction / 4, 0, 1) * 100,
    capped: rawFraction > 1
  };
}

function loadPositionRiskInputs() {
  try {
    if (typeof localStorage === "undefined") return new Map();
    const saved = JSON.parse(localStorage.getItem(POSITION_RISK_STORAGE_KEY) || "{}");
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return new Map();
    return new Map(Object.entries(saved).filter(([code, inputs]) =>
      /^[0-9A-Z]{6}$/i.test(code) && inputs && typeof inputs === "object" && !Array.isArray(inputs)
    ).map(([code, inputs]) => [code, Object.fromEntries(POSITION_RISK_FIELDS.map(field =>
      [field, typeof inputs[field] === "string" || typeof inputs[field] === "number"
        ? String(inputs[field]).slice(0, 32) : ""]
    ))]));
  } catch { return new Map(); }
}

function positionRiskInputs(stock) {
  return state.positionRiskByCode.get(stock.code) || {};
}

function savePositionRiskInput(code, field, value) {
  if (!POSITION_RISK_FIELDS.includes(field)) return;
  const inputs = { ...(state.positionRiskByCode.get(code) || {}), [field]: String(value).slice(0, 32) };
  state.positionRiskByCode.set(code, inputs);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(POSITION_RISK_STORAGE_KEY, JSON.stringify(Object.fromEntries(state.positionRiskByCode)));
    }
  } catch { /* Keep the inputs in this session if browser storage is unavailable. */ }
}

function normalizeValuationScenarios(inputs) {
  if (!inputs || typeof inputs !== "object" || Array.isArray(inputs)) return null;
  const scenarios = {};
  for (const [key] of VALUATION_SCENARIOS) {
    const input = inputs[key];
    if (!input || typeof input !== "object" || Array.isArray(input)
        || !["assumedRoe", "durationYears"].every(field => ["string", "number"].includes(typeof input[field]))) return null;
    const assumedRoe = riskInputNumber(input, "assumedRoe");
    const durationYears = riskInputNumber(input, "durationYears");
    if (assumedRoe === null
        || durationYears === null || durationYears < 0.1 || durationYears > 30) return null;
    scenarios[key] = {
      assumedRoe, durationYears,
      rationale: typeof input.rationale === "string" ? input.rationale.trim().slice(0, 2000) : "",
      reviewTrigger: typeof input.reviewTrigger === "string" ? input.reviewTrigger.trim().slice(0, 1000) : ""
    };
  }
  return scenarios;
}

function loadValuationScenarios() {
  try {
    if (typeof localStorage === "undefined") return new Map();
    const saved = JSON.parse(localStorage.getItem(VALUATION_SCENARIO_STORAGE_KEY) || "{}");
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return new Map();
    return new Map(Object.entries(saved).flatMap(([code, inputs]) => {
      const scenarios = /^[0-9A-Z]{6}$/i.test(code) ? normalizeValuationScenarios(inputs) : null;
      return scenarios ? [[code, scenarios]] : [];
    }));
  } catch { return new Map(); }
}

function isSuspendedLike(stock) {
  return stock.volume === 0 && stock.diff === 0 && stock.diff_rate === 0;
}

function getMarketLabel(stock) {
  if (stock.market_label) {
    return stock.market_label;
  }
  return stock.market === "KOSDAQ" ? "코스닥" : "코스피";
}

function getMarketBadgeClass(stock) {
  return stock.market === "KOSDAQ" ? "market-badge kosdaq" : "market-badge kospi";
}

function extractReporterNames(majorHolder) {
  const holders = majorHolder?.holders || [];
  const seen = new Set();
  const names = [];

  holders.forEach((holder) => {
    const rawName = holder?.raw?.repror || holder?.holder_name || null;
    const normalized = typeof rawName === "string" ? rawName.trim() : "";
    if (!normalized || seen.has(normalized)) {
      return;
    }
    seen.add(normalized);
    names.push(normalized);
  });

  return names;
}

function inferRoeRange(stock) {
  if (!stock.valuationEligible || !Number.isFinite(stock.roe)) {
    return { conservative: null, base: null, optimistic: null, source: "excluded", values: [] };
  }
  const cleanValues = (stock.valuationMetrics?.clean_roe_history || [])
    .map((item) => item.roe).filter(Number.isFinite);
  const recentValues = [...cleanValues, stock.roe];
  return {
    conservative: Math.min(...recentValues),
    base: stock.roe,
    optimistic: Math.max(...recentValues),
    source: stock.valuationMetrics?.method?.startsWith("ttm") ? "latest_ttm" : "latest_annual",
    values: recentValues
  };
}

function estimateFinancialN(stock, historyValues) {
  const values = historyValues.filter((value) => typeof value === "number" && Number.isFinite(value));
  const avgRoe = average(values);
  const roeStd = standardDeviation(values);
  const highRoeYears = values.filter((value) => value >= 15).length;
  const underTenYears = values.filter((value) => value < 10).length;

  let score = 0;

  if (avgRoe !== null) {
    if (avgRoe >= 20) score += 2;
    else if (avgRoe >= 15) score += 1;
  }

  if (roeStd <= 3) score += 2;
  else if (roeStd <= 6) score += 1;

  if (values.length && highRoeYears === values.length) score += 2;
  else if (highRoeYears >= Math.max(2, values.length - 1)) score += 1;

  if (underTenYears === 0 && values.length >= 3) score += 1;

  if (typeof stock.sales_increasing_rate === "number") {
    if (stock.sales_increasing_rate >= 10) score += 1;
    else if (stock.sales_increasing_rate >= 0) score += 0.5;
  }

  if (typeof stock.operating_profit_increasing_rate === "number") {
    if (stock.operating_profit_increasing_rate >= 10) score += 1;
    else if (stock.operating_profit_increasing_rate >= 0) score += 0.5;
  }

  if (typeof stock.roa === "number") {
    if (stock.roa >= 8) score += 1;
    else if (stock.roa >= 5) score += 0.5;
  }

  if (typeof stock.reserve_ratio === "number") {
    if (stock.reserve_ratio >= 1000) score += 1;
    else if (stock.reserve_ratio >= 300) score += 0.5;
  }

  const debtRatio = (
    typeof stock.debt_total_krw_100m === "number" &&
    typeof stock.property_total_krw_100m === "number" &&
    stock.property_total_krw_100m > 0
  )
    ? stock.debt_total_krw_100m / stock.property_total_krw_100m
    : null;

  if (debtRatio !== null) {
    if (debtRatio <= 0.5) score += 1;
    else if (debtRatio <= 1) score += 0.5;
  }

  let estimatedN = 2;
  if (score >= 9) estimatedN = 10;
  else if (score >= 7) estimatedN = 8;
  else if (score >= 5) estimatedN = 6;
  else if (score >= 3) estimatedN = 4;

  return {
    score: Number(score.toFixed(1)),
    estimatedN,
    avgRoe,
    roeStd,
    highRoeYears,
    debtRatio
  };
}

function adaptEmpiricalNModel(estimate, fallbackModel) {
  if (!estimate?.estimate || typeof estimate.estimate.base_years !== "number") {
    return fallbackModel;
  }

  const confidence = estimate.confidence || {};
  const roe = estimate.roe || {};
  const streak = roe.trailing_high_roe_streak || {};

  return {
    score: typeof confidence.score_0_to_100 === "number"
      ? confidence.score_0_to_100
      : fallbackModel.score,
    estimatedN: estimate.estimate.base_years,
    avgRoe: typeof roe.mean_pct === "number" ? roe.mean_pct : fallbackModel.avgRoe,
    roeStd: typeof roe.volatility_pct_points === "number"
      ? roe.volatility_pct_points
      : fallbackModel.roeStd,
    highRoeYears: typeof streak.years === "number"
      ? streak.years
      : fallbackModel.highRoeYears,
    debtRatio: fallbackModel.debtRatio,
    engine: "empirical_persistence",
    status: estimate.status || "provisional",
    confidence,
    sources: estimate.sources || [],
    modifiers: estimate.modifiers || [],
    warnings: estimate.warnings || []
  };
}

function empiricalDurationRange(estimate) {
  if (!estimate?.estimate || typeof estimate.estimate.base_years !== "number") {
    return null;
  }

  return {
    conservative: clamp(
      estimate.estimate.conservative_years + state.durationOffset,
      1,
      30
    ),
    base: clamp(
      estimate.estimate.base_years + state.durationOffset,
      1,
      30
    ),
    optimistic: clamp(
      estimate.estimate.optimistic_years + state.durationOffset,
      1,
      30
    )
  };
}

function inferDurationRange(estimatedN) {
  const base = clamp(estimatedN + state.durationOffset, 1, 30);

  return {
    conservative: clamp(base - 1, 1, 30),
    base,
    optimistic: clamp(base + 2, 1, 30)
  };
}

function buildScenarioResult(stock, params) {
  const fairPrice = compoundFairPrice(stock, params);
  const gapRate = Number.isFinite(fairPrice) && stock.current_price > 0
    ? ((fairPrice - stock.current_price) / stock.current_price) * 100
    : null;
  const expectedAnnualReturn = estimateLongTermReturn(stock, params);
  // Compare the two horizons at the SAME forward ROE and required return.
  const { assumedRoe, durationYears, discountRate } = params;
  const implied = marketImpliedDurationResult(assumedRoe, stock.pbr, discountRate);
  const requiredN = stock.valuationEligible ? implied.years : null;
  const requiredRoe = stock.valuationEligible && stock.pbr > 0 && durationYears > 0
    ? Math.expm1(Math.log1p(discountRate / 100) + Math.log(stock.pbr) / durationYears) * 100 : null;
  const returnSpread = Number.isFinite(expectedAnnualReturn) && Number.isFinite(discountRate)
    ? expectedAnnualReturn - discountRate : null;

  return {
    params,
    fairPrice,
    gapRate,
    expectedAnnualReturn,
    requiredN,
    durationStatus: implied.status,
    durationGap: requiredN !== null && Number.isFinite(durationYears) ? durationYears - requiredN : null,
    requiredRoe: Number.isFinite(requiredRoe) ? requiredRoe : null,
    returnSpread
  };
}

function enrichStock(stock) {
  const majorHolder = state.dartMajorByCode.get(stock.code) || null;
  const reporterNames = extractReporterNames(majorHolder);
  const marketImpliedDuration = estimateMarketImpliedDuration(stock);
  const roeRange = inferRoeRange(stock);
  const heuristicNModel = estimateFinancialN(stock, roeRange.values);
  const financialCode = stock.valuationMetrics?.financial_ticker || stock.code;
  const financialNEstimate = state.financialNByCode.get(financialCode) || null;
  const investmentScreen = state.investmentScreenByCode.get(stock.code) || null;
  const nModel = adaptEmpiricalNModel(financialNEstimate, heuristicNModel);
  const durationRange = empiricalDurationRange(financialNEstimate)
    || inferDurationRange(nModel.estimatedN);

  const adjustedRoe = roe => Number.isFinite(roe) ? roe + state.roeAdjustment : null;

  const automaticScenarioParams = {
    conservative: {
      assumedRoe: adjustedRoe(roeRange.conservative),
      durationYears: durationRange.conservative,
      discountRate: state.discountRate
    },
    base: {
      assumedRoe: adjustedRoe(roeRange.base),
      durationYears: durationRange.base,
      discountRate: state.discountRate
    },
    optimistic: {
      assumedRoe: adjustedRoe(roeRange.optimistic),
      durationYears: durationRange.optimistic,
      discountRate: state.discountRate
    }
  };
  return withValuationScenarios({
    ...stock,
    bps: getBookValuePerShare(stock),
    marketImpliedN: marketImpliedDuration.years,
    marketImpliedDuration,
    estimatedNBase: durationRange.base,
    estimatedNScore: nModel.score,
    estimatedNRaw: nModel.estimatedN,
    estimatedNConservative: durationRange.conservative,
    estimatedNOptimistic: durationRange.optimistic,
    recommendedRoeConservative: roeRange.conservative,
    recommendedRoeBase: roeRange.base,
    recommendedRoeOptimistic: roeRange.optimistic,
    roeInferenceSource: roeRange.source,
    majorHolder,
    hasMajorHolders: Boolean(majorHolder?.has_major_holders),
    reporterNames,
    reporterCount: reporterNames.length,
    reporterSummary: reporterNames.join(", "),
    topHolderName: majorHolder?.top_holder_name || null,
    topHolderRatio: typeof majorHolder?.top_holder_ratio === "number" ? majorHolder.top_holder_ratio : null,
    latestReportDate: majorHolder?.latest_report_date || null,
    nModel,
    financialNEstimate,
    investmentScreen,
    automaticScenarioParams,
    is_suspended: stock.is_suspended ?? isSuspendedLike(stock)
  }, automaticScenarioParams, "automatic");
}

function withValuationScenarios(stock, assumptions, scenarioMode) {
  const scenarios = Object.fromEntries(VALUATION_SCENARIOS.map(([key]) =>
    [key, buildScenarioResult(stock, assumptions[key])]));
  const fairPrices = Object.values(scenarios).map(item => item.fairPrice).filter(Number.isFinite);
  const gapRates = Object.values(scenarios).map(item => item.gapRate).filter(Number.isFinite);
  const expectedReturns = Object.values(scenarios).map(item => item.expectedAnnualReturn).filter(Number.isFinite);
  return {
    ...stock, scenarios, scenarioMode,
    assumedRoeBase: scenarios.base.params.assumedRoe,
    durationBase: scenarios.base.params.durationYears,
    requiredNBase: scenarios.base.requiredN,
    durationGapBase: scenarios.base.durationGap,
    returnSpreadBase: scenarios.base.returnSpread,
    fairPriceLow: fairPrices.length ? Math.min(...fairPrices) : null,
    fairPriceHigh: fairPrices.length ? Math.max(...fairPrices) : null,
    gapRateLow: gapRates.length ? Math.min(...gapRates) : null,
    gapRateHigh: gapRates.length ? Math.max(...gapRates) : null,
    fairPriceConservative: scenarios.conservative.fairPrice,
    fairPriceBase: scenarios.base.fairPrice,
    fairPriceOptimistic: scenarios.optimistic.fairPrice,
    gapRateConservative: scenarios.conservative.gapRate,
    gapRateBase: scenarios.base.gapRate,
    gapRateOptimistic: scenarios.optimistic.gapRate,
    expectedReturnConservative: scenarios.conservative.expectedAnnualReturn,
    expectedReturnBase: scenarios.base.expectedAnnualReturn,
    expectedReturnOptimistic: scenarios.optimistic.expectedAnnualReturn,
    expectedReturnLow: expectedReturns.length ? Math.min(...expectedReturns) : null,
    expectedReturnHigh: expectedReturns.length ? Math.max(...expectedReturns) : null
  };
}

function compareValues(aValue, bValue, direction) {
  const aMissing = aValue === null || aValue === undefined || Number.isNaN(aValue);
  const bMissing = bValue === null || bValue === undefined || Number.isNaN(bValue);

  if (aMissing && bMissing) return 0;
  if (aMissing) return 1;
  if (bMissing) return -1;

  if (typeof aValue === "string" || typeof bValue === "string") {
    const result = String(aValue).localeCompare(String(bValue), "ko");
    return direction === "asc" ? result : -result;
  }

  return direction === "asc" ? aValue - bValue : bValue - aValue;
}

function compareStocks(a, b, sortKey, direction) {
  const primary = compareValues(a[sortKey], b[sortKey], direction);
  if (primary !== 0) {
    return primary;
  }
  return compareValues(a.rank, b.rank, "asc");
}

function nEstimateMethodLabel(nModel) {
  const isEmpirical = nModel?.engine === "empirical_persistence"
    || ["robust", "provisional", "prior_only"].includes(nModel?.status);
  if (!isEmpirical) {
    return "임시 점수표";
  }
  if (nModel.status === "prior_only") {
    return "업종 기준값 중심";
  }
  if (nModel.status === "provisional") {
    return "실증 엔진 · 보완 중";
  }
  return "실증 엔진";
}

const FINANCIAL_ROA_EXEMPT_KEYWORDS = [
  "은행",
  "금융",
  "증권",
  "보험",
  "화재",
  "생명",
  "손해",
  "카드",
  "캐피탈",
  "리츠",
  "스팩",
  "제1호",
  "제2호",
  "제3호",
  "제4호",
  "제5호",
  "제6호",
  "제7호",
  "제8호",
  "제9호"
];

function isFinancialRoaExempt(stock) {
  const name = String(stock.name || "");
  return FINANCIAL_ROA_EXEMPT_KEYWORDS.some((keyword) => name.includes(keyword));
}

function passesRoaFilter(stock) {
  if (state.exemptFinancialRoa && isFinancialRoaExempt(stock)) {
    return true;
  }
  return typeof stock.roa === "number" && stock.roa >= state.minRoa;
}

function matchesValuationComparison(stock) {
  if (state.valuationCondition === "all") return true;
  if (!stock.valuationEligible) return false;
  if (state.valuationCondition === "duration") return stock.durationGapBase > 0;
  const spread = stock.scenarios[state.valuationCondition]?.returnSpread;
  return Number.isFinite(spread) && spread >= -1e-10;
}

function passesFinancialChecks(stock) {
  return stock.valuationEligible && stock.valuationMetrics?.eligible === true;
}

function passesValuationScreen(stock) {
  return passesFinancialChecks(stock) && stock.roe >= state.threshold && passesRoaFilter(stock);
}

function getFilteredStocks(enrichedStocks = null) {
  return (enrichedStocks || state.rawStocks.map(enrichStock)).filter(passesValuationScreen)
    .sort((a, b) => compareStocks(a, b, state.sortKey, state.sortDirection));
}

function valuationRow(stock) {
  // Quotes without verified financials still support price and disclosure sorting.
  if (stock.valuationEligible) return enrichStock(stock);
  const majorHolder = state.dartMajorByCode.get(stock.code);
  const reporterNames = extractReporterNames(majorHolder);
  return { ...stock, majorHolder, reporterNames, reporterCount: reporterNames.length };
}

function prepareValuationStocks() {
  if (state.valuationLoading) return;
  state.valuationStocks = state.rawStocks.map(valuationRow);
  state.valuationDirty = true;
}

function stockSearchKey(text) {
  return text.toLowerCase().replace(/\s+/g, "");
}

function matchesStock(stock, query) {
  return !query || stockSearchKey(stock.name).includes(query) || stock.code.toLowerCase().includes(query);
}

function getValuationRows() {
  const query = stockSearchKey(state.valuationSearch);
  return state.valuationStocks.filter(stock => {
    if (state.valuationMarket !== "all" && stock.market !== state.valuationMarket) return false;
    if (state.valuationScope === "stocks" && /^(etf|etn)$/i.test(stock.security_type)) return false;
    if (!matchesStock(stock, query)) return false;
    if (state.valuationLoading) return true;
    if (state.valuationScope === "eligible" && !passesFinancialChecks(stock)) return false;
    if (state.valuationScope === "screened" && !passesValuationScreen(stock)) return false;
    return matchesValuationComparison(stock);
  }).sort((a, b) => compareStocks(a, b, state.sortKey, state.sortDirection));
}

function refreshValuationTable(page = 0) {
  state.valuationPage = page;
  renderTable(getValuationRows());
  document.querySelector("#valuation-panel .table-wrap").scrollTop = 0;
}

function renderWatchlist() {
  const tbody = document.getElementById("watchlist-body");
  document.getElementById("watchlist-count-badge").textContent = `${WATCHLIST_STOCKS.length}개 종목`;
  document.getElementById("watchlist-updated-badge").textContent = state.marketDataUpdatedAt
    ? `시세 ${formatCompactDateTime(state.marketDataUpdatedAt)}`
    : "시세 데이터 대기";

  tbody.innerHTML = WATCHLIST_STOCKS.map((item, index) => {
    const stock = state.rawStockByCode.get(item.code);
    const financials = state.investmentScreenByCode.get(item.code)?.long_term_financials;
    const roic = financials?.latest?.roic_pct;
    const roicYear = financials?.period?.end_year;
    const revenueCagr = financials?.cagr?.revenue_pct;
    const period = financials?.period;
    const cagrPeriod = period?.start_year && period?.end_year
      ? `${period.start_year}–${period.end_year}`
      : "기간 미확인";
    const identity = stock
      ? `<button type="button" class="watchlist-stock-link" data-select-korea-code="${item.code}" aria-label="${escapeHtml(item.name)} 상세 가치평가">${escapeHtml(item.name)}</button>`
      : `<strong>${escapeHtml(item.name)}</strong>`;

    return `
      <tr>
        <td><span class="rank-chip">${index + 1}</span></td>
        <td class="watchlist-identity-cell">${identity}<div class="table-subtext">${item.code}</div></td>
        <td class="watchlist-cagr-cell"><div class="${metricClass(revenueCagr)}">${formatPercent(revenueCagr, 1)}</div><div class="table-subtext">${revenueCagr == null ? "데이터 부족" : escapeHtml(cagrPeriod)}</div></td>
        <td class="watchlist-interpretation-cell">${escapeHtml(item.interpretation || "—")}</td>
        <td><div>${formatPercent(roic, 1)}</div><div class="table-subtext">${roic == null ? "데이터 부족" : (roicYear ? `${escapeHtml(roicYear)}년` : "연간 기준")}</div></td>
        <td>${state.valuationLoading || stock?.per == null ? "N/A" : `${formatNumber(stock.per, 2)}배`}</td>
        <td>${state.valuationLoading || stock?.pbr == null ? "N/A" : `${formatNumber(stock.pbr, 2)}배`}</td>
      </tr>
    `;
  }).join("");
}

function getPriorityCandidates(stocks) {
  const stockByCode = new Map(stocks.map((stock) => [stock.code, stock]));
  const rankings = state.investmentScreensPayload?.rankings?.buffett_watchlist
    || state.investmentScreensPayload?.rankings?.buffett_candidates
    || [];
  const candidates = rankings.map((ranking, index) => {
    const code = ranking.ticker;
    const screen = state.investmentScreenByCode.get(code) || {};
    const buffett = screen.buffett || {};
    const nEstimate = screen.n || {};
    const rawStock = state.rawStockByCode.get(code);
    const stock = stockByCode.get(code)
      || (rawStock ? enrichStock(rawStock) : {});

    return {
      ...stock,
      code,
      name: stock.name || ranking.company || screen.company || code,
      market: stock.market || screen.market,
      market_label: stock.market_label || screen.market,
      sector: screen.sector || stock.sector || "-",
      buffettRank: ranking.rank || index + 1,
      recentReturnMetric: buffett.minimum_persistence_label || buffett.minimum_persistence_metric,
      recentReturnAverage: buffett.minimum_persistence_average_pct,
      recentReturnValues: buffett.minimum_persistence_values_pct || [],
      supportingConditionCount: buffett.supporting_condition_count,
      strengthTags: buffett.strength_tags || ranking.strength_tags || [],
      riskTags: buffett.risk_tags || [],
      strictCandidate: Boolean(buffett.candidate || ranking.strict_candidate),
      epsCagr5y: buffett.eps_cagr_5y_pct,
      persistencePassYears: buffett.persistence_pass_years,
      grossMarginSigma: buffett.gross_margin_sigma_pct_points,
      fcfConversion: buffett.fcf_conversion_10y,
      netDebtToEbitda: buffett.latest_net_debt_to_ebitda,
      latestRoic: buffett.latest_screening_roic_pct,
      latestRoe: buffett.latest_roe_pct,
      incrementalRoic: buffett.incremental_roic_5y_pct,
      payoutRatio: buffett.payout_ratio_pct,
      fcfYield: buffett.valuation?.fcf_yield_pct,
      fcfYieldBasis: describeFcfBasis(buffett.valuation || {}),
      cashToMarketCap: buffett.valuation?.cash_to_market_cap_pct,
      estimatedNBase: nEstimate.base_years,
      nModel: nEstimate,
      nConfidence: nEstimate.confidence?.label,
      nConfidenceScore: nEstimate.confidence?.score_0_to_100,
      canOpenValuation: Boolean(rawStock)
    };
  });

  return candidates.sort((a, b) =>
    compareStocks(a, b, state.prioritySortKey, state.prioritySortDirection)
  );
}

function getQualityCandidates(stocks) {
  const stockByCode = new Map(stocks.map((stock) => [stock.code, stock]));
  const rankings = state.investmentScreensPayload?.rankings?.quality_equal_weight_basket || [];

  return rankings.map((ranking, index) => {
    const code = ranking.ticker;
    const screen = state.investmentScreenByCode.get(code) || {};
    const quality = screen.quality || {};
    const nEstimate = screen.n || {};
    const rawStock = state.rawStockByCode.get(code);
    const stock = stockByCode.get(code)
      || (rawStock ? enrichStock(rawStock) : {});
    const piotroski = quality.piotroski || {};

    return {
      ...stock,
      code,
      name: stock.name || ranking.company || screen.company || code,
      market: stock.market || screen.market,
      market_label: stock.market_label || screen.market,
      sector: screen.sector || stock.sector || "-",
      qualityRank: ranking.rank || index + 1,
      gpa: quality.gpa_pct,
      piotroskiScore: piotroski.score_partial,
      piotroskiKnown: piotroski.known_criteria_count,
      epsCv: quality.eps_cv_5y,
      debtPass: quality.conditions?.debt_to_equity_le_100pct,
      shareholderReturnPass: quality.conditions?.dividend_or_buyback_recent_3y,
      estimatedNBase: nEstimate.base_years,
      nModel: nEstimate,
      nConfidence: nEstimate.confidence?.label,
      nConfidenceScore: nEstimate.confidence?.score_0_to_100,
      equalWeight: ranking.weight_pct,
      canOpenValuation: Boolean(rawStock)
    };
  });
}

function metricClass(value) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "metric-neutral";
  }
  if (value > 0) return "metric-positive";
  if (value < 0) return "metric-negative";
  return "metric-neutral";
}

function formatRange(start, end, formatter) {
  if (start === null && end === null) {
    return "N/A";
  }
  if (start === null || end === null) {
    return formatter(start ?? end);
  }

  return `${formatter(start)} ~ ${formatter(end)}`;
}

function updateSortHeaders() {
  Array.from(document.querySelectorAll("th[data-sort-key]")).forEach((th) => {
    const isActive = th.dataset.sortKey === state.sortKey;
    th.setAttribute("aria-sort", isActive ? (state.sortDirection === "asc" ? "ascending" : "descending") : "none");
    th.classList.toggle("is-active", isActive);
    th.classList.toggle("asc", isActive && state.sortDirection === "asc");
    th.classList.toggle("desc", isActive && state.sortDirection === "desc");
  });
}

function updatePrioritySortHeaders() {
  Array.from(document.querySelectorAll("th[data-priority-sort-key]")).forEach((th) => {
    const isActive = th.dataset.prioritySortKey === state.prioritySortKey;
    th.classList.toggle("is-active", isActive);
    th.classList.toggle("asc", isActive && state.prioritySortDirection === "asc");
    th.classList.toggle("desc", isActive && state.prioritySortDirection === "desc");
  });
}

function describeFcfBasis(valuation) {
  if (valuation.fcf_applicable === false) return "금융업 · 일반 FCF 미적용";
  const basis = valuation.valuation_fcf_basis;
  const end = valuation.fcf_period_end || "기준일 미확인";
  if (basis === "ttm_after_leases") return `${end}까지 최근 12개월 · 리스 상환 차감`;
  if (basis === "3y_average_after_leases") {
    const years = valuation.fcf_fiscal_years || [];
    return `${years.length ? `${years[0]}–${years[years.length - 1]}년` : "최근 3년"} 평균 · 리스 상환 차감`;
  }
  return "리스 차감 FCF 이력 부족";
}

const SCREEN_PENDING_REASON_LABELS = {
  buffett: {
    financial_source_mismatch: "재무 원본과 API 불일치 · 검증 대기",
    recent_3y_persistence: "최근 3개 연속 사업연도 ROIC·ROE 이력 부족",
    cash_to_market_cap: "현금/시가총액 비율 계산 데이터 부족",
    supporting_buffett_condition: "기존 7개 조건의 강점 판정 데이터 부족",
    persistence_9_of_10: "10년 ROIC·ROE 이력 부족",
    positive_net_income_all_10y: "10년 순이익 이력 부족",
    gross_margin_sigma_le_5pp: "10년 매출총이익률 이력 부족",
    fcf_conversion_ge_0_8: "리스 차감 FCF 전환율 이력 부족 또는 금융업 미적용",
    net_debt_to_ebitda_le_2_or_net_cash: "순부채·EBITDA 이력 부족 또는 금융업 미적용",
    shares_not_increased_10y: "10년 발행주식수 이력 부족",
    incremental_roic_ge_15_or_payout_ge_50: "증분 ROIC·주주환원 데이터 부족"
  },
  quality: {
    gpa_market_top_30pct: "GP/A 시장 순위 데이터 부족",
    piotroski_f_score_ge_7: "F-Score 계산 데이터 부족",
    eps_cv_market_lowest: "EPS 변동성 데이터 부족",
    debt_to_equity_le_100pct: "부채비율 데이터 부족",
    dividend_or_buyback_recent_3y: "최근 3년 배당·자사주 데이터 부족"
  }
};

function screenPendingRows(mode) {
  const results = state.investmentScreensPayload?.results || {};
  const labels = SCREEN_PENDING_REASON_LABELS[mode] || {};
  return Object.values(results)
    .filter((row) => mode === "buffett"
      ? (row?.buffett?.watchlist_status || row?.buffett?.business_quality_status) === "pending"
      : row?.quality?.status === "pending")
    .map((row) => {
      const missing = mode === "buffett"
        ? row?.buffett?.missing_reasons || row?.buffett?.coverage?.missing || []
        : row?.quality?.coverage?.missing || [];
      return {
        code: row.ticker,
        company: row.company || row.ticker,
        market: row.market || "-",
        reasons: missing.map((key) => labels[key] || key)
      };
    })
    .sort((a, b) => (
      String(a.company).localeCompare(String(b.company), "ko")
      || String(a.code).localeCompare(String(b.code))
    ));
}

function renderScreenPendingModal() {
  const modal = document.getElementById("screen-pending-modal");
  const container = document.getElementById("screen-pending-detail");
  const mode = state.pendingDetailMode;
  if (!modal || !container || !mode) {
    return;
  }

  const allRows = screenPendingRows(mode);
  const query = state.pendingDetailSearch.trim().toLowerCase();
  const visibleRows = query
    ? allRows.filter((row) => (
      `${row.code} ${row.company} ${row.market} ${row.reasons.join(" ")}`
        .toLowerCase()
        .includes(query)
    ))
    : allRows;
  const reasonCounts = new Map();
  allRows.forEach((row) => {
    row.reasons.forEach((reason) => {
      reasonCounts.set(reason, (reasonCounts.get(reason) || 0) + 1);
    });
  });
  const valuationCodes = new Set(state.rawStockByCode.keys());
  const title = mode === "buffett"
    ? "버핏 스타일 관심종목 · 판정 대기"
    : "퀄리티 팩터 · 데이터 부족 종목";

  container.innerHTML = `
    <button
      type="button"
      class="market-map-modal-close"
      data-screen-pending-close
      aria-label="판정 대기 종목 목록 닫기"
    >×</button>
    <div class="market-map-detail-head pending-detail-head">
      <div>
        <p>수집 실패가 아니라 최근 3년 수익성 또는 강점 조건 계산에 필요한 이력이 부족한 종목입니다.</p>
        <h3 id="screen-pending-modal-title">${escapeHtml(title)}</h3>
        <span>현재 ROE·ROA 필터를 통과한 종목은 누르면 가치평가 화면으로 이동합니다.</span>
      </div>
      <span class="market-map-detail-change">${allRows.length.toLocaleString("ko-KR")}개</span>
    </div>
    <div class="pending-detail-reason-summary">
      ${Array.from(reasonCounts.entries()).map(([reason, count]) => `
        <span>${escapeHtml(reason)} <strong>${count.toLocaleString("ko-KR")}</strong></span>
      `).join("")}
    </div>
    <label class="pending-detail-search">
      <span>종목·누락 사유 검색</span>
      <input
        id="screen-pending-search"
        type="search"
        value="${escapeHtml(state.pendingDetailSearch)}"
        placeholder="종목명, 코드 또는 누락 항목"
        autocomplete="off"
      >
    </label>
    <div class="pending-detail-list-meta">
      <span>${visibleRows.length.toLocaleString("ko-KR")}개 표시</span>
      <span>누락 사유는 한 종목에 여러 개일 수 있습니다.</span>
    </div>
    <div class="pending-detail-list">
      ${visibleRows.length ? visibleRows.map((row) => {
        const canOpen = valuationCodes.has(row.code);
        return `
          <button
            type="button"
            class="pending-detail-row"
            data-screen-pending-code="${escapeHtml(row.code)}"
            title="${canOpen ? "가치평가 화면에서 보기" : "현재 ROE·ROA 필터에서는 가치평가 이동 불가"}"
            ${canOpen ? "" : "disabled"}
          >
            <span class="pending-detail-company">
              <strong>${escapeHtml(row.company)}</strong>
              <small>${escapeHtml(`${row.code} · ${row.market}`)}</small>
            </span>
            <span class="pending-detail-reasons">
              ${(row.reasons.length ? row.reasons : ["분석 조건 데이터 부족"]).map((reason) => `
                <span>${escapeHtml(reason)}</span>
              `).join("")}
            </span>
          </button>
        `;
      }).join("") : `
        <div class="market-map-detail-empty">
          <strong>검색 결과가 없습니다.</strong>
          <span>다른 종목명이나 누락 항목으로 검색해보세요.</span>
        </div>
      `}
    </div>
  `;
}

function openScreenPendingModal(mode) {
  state.pendingDetailMode = mode;
  state.pendingDetailSearch = "";
  const modal = document.getElementById("screen-pending-modal");
  if (!modal) {
    return;
  }
  modal.hidden = false;
  document.body.classList.add("market-map-modal-open");
  renderScreenPendingModal();
  window.setTimeout(() => document.getElementById("screen-pending-search")?.focus(), 0);
}

function closeScreenPendingModal({ returnFocus = true } = {}) {
  const mode = state.pendingDetailMode;
  state.pendingDetailMode = null;
  state.pendingDetailSearch = "";
  document.getElementById("screen-pending-modal")?.setAttribute("hidden", "");
  document.body.classList.remove("market-map-modal-open");
  if (returnFocus) {
    const triggerId = mode === "quality"
      ? "quality-pending-badge"
      : "buffett-pending-badge";
    document.getElementById(triggerId)?.focus();
  }
}

function bindScreenPendingModal() {
  document.getElementById("buffett-pending-badge")?.addEventListener("click", () => {
    openScreenPendingModal("buffett");
  });
  document.getElementById("quality-pending-badge")?.addEventListener("click", () => {
    openScreenPendingModal("quality");
  });
  document.getElementById("screen-pending-modal")?.addEventListener("click", (event) => {
    if (event.target.closest("[data-screen-pending-close]")) {
      closeScreenPendingModal();
      return;
    }
    const row = event.target.closest("[data-screen-pending-code]");
    if (!row || row.disabled) {
      return;
    }
    const code = row.dataset.screenPendingCode;
    closeScreenPendingModal({ returnFocus: false });
    state.selectedCode = code;
    switchWorkspace("valuation");
    window.setTimeout(() => {
      document.getElementById("selected-stock-workbench")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
  });
  document.getElementById("screen-pending-modal")?.addEventListener("input", (event) => {
    if (event.target.id !== "screen-pending-search") {
      return;
    }
    state.pendingDetailSearch = event.target.value;
    renderScreenPendingModal();
    const search = document.getElementById("screen-pending-search");
    window.setTimeout(() => {
      search?.focus();
      search?.setSelectionRange(search.value.length, search.value.length);
    }, 0);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !document.getElementById("screen-pending-modal")?.hidden) {
      closeScreenPendingModal();
    }
  });
}

function renderPriorityCandidates(stocks) {
  const tbody = document.getElementById("priority-candidates-body");
  const countBadge = document.getElementById("priority-count-badge");
  const pendingBadge = document.getElementById("buffett-pending-badge");
  const updatedBadge = document.getElementById("buffett-updated-badge");
  const candidates = getPriorityCandidates(stocks);
  const strictCandidateCount = Number(
    state.investmentScreensPayload?.summary?.buffett_candidate_count || 0
  );
  const pendingCount = Number(
    state.investmentScreensPayload?.summary?.buffett_watchlist_status_counts?.pending
      ?? state.investmentScreensPayload?.summary?.buffett_status_counts?.pending
      ?? 0
  );

  countBadge.textContent = `${candidates.length}개 관심 · 엄격 통과 ${strictCandidateCount}개`;
  pendingBadge.textContent = pendingCount
    ? `${pendingCount.toLocaleString("ko-KR")}개 판정 대기`
    : "판정 대기 없음";
  pendingBadge.disabled = pendingCount === 0;
  pendingBadge.title = pendingCount
    ? "클릭하여 종목별 누락 사유 보기"
    : "판정 대기 종목이 없습니다.";
  if (updatedBadge) {
    updatedBadge.textContent = state.investmentScreensPayload?.generated_at_utc
      ? `산출 ${formatCompactDateTime(state.investmentScreensPayload.generated_at_utc)}`
      : "산출 시각 없음";
  }

  if (!candidates.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="12" class="empty-state">
          ${pendingCount
            ? `최근 3년 수익성 또는 강점 조건을 확정할 데이터가 부족합니다. ${pendingCount.toLocaleString("ko-KR")}개 종목을 판정 중입니다.`
            : "최근 3년 수익성 최소조건과 기존 강점 조건을 함께 통과한 종목이 없습니다."}
        </td>
      </tr>
    `;
    return;
  }

  updatePrioritySortHeaders();

  tbody.innerHTML = candidates.map((stock) => `
    <tr data-code="${stock.code}" class="${stock.canOpenValuation ? "" : "is-static-row"}">
      <td class="buffett-rank-cell"><span class="rank-chip">${stock.buffettRank}</span></td>
      <td class="buffett-identity-cell">
        <span class="buffett-name-cell">
          <span class="name-cell">
            <span>${escapeHtml(stock.name)}</span>
            <span class="${getMarketBadgeClass(stock)}">${getMarketLabel(stock)}</span>
            ${stock.strictCandidate ? '<span class="buffett-strict-badge">7개+가치 통과</span>' : ""}
          </span>
          <span class="buffett-strength-tags">
            ${stock.strengthTags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join("")}
            ${stock.riskTags.map((tag) => `<span class="is-warning">${escapeHtml(tag)}</span>`).join("")}
          </span>
        </span>
      </td>
      <td class="buffett-sector-cell">${escapeHtml(stock.sector || "-")}</td>
      <td class="buffett-return-cell" title="${escapeHtml(stock.recentReturnValues.map((value) => formatPercent(value, 1)).join(" · "))}">
        <div>3년 ${escapeHtml(stock.recentReturnMetric || "ROIC")} ${formatPercent(stock.recentReturnAverage, 1)}</div>
        <div class="table-subtext">최신 보수 ROIC ${formatPercent(stock.latestRoic, 1)} · ROE ${formatPercent(stock.latestRoe, 1)}</div>
      </td>
      <td class="buffett-metric-cell">${formatPercent(stock.grossMarginSigma, 1)}</td>
      <td class="buffett-metric-cell">${stock.fcfConversion === null || stock.fcfConversion === undefined ? "N/A" : formatPercent(stock.fcfConversion * 100, 1)}</td>
      <td class="buffett-metric-cell">${formatNumber(stock.netDebtToEbitda, 2)}</td>
      <td class="buffett-metric-cell">${formatPercent(stock.incrementalRoic, 1)}</td>
      <td class="buffett-metric-cell">${formatPercent(stock.payoutRatio, 1)}</td>
      <td class="buffett-metric-cell buffett-fcf-yield-cell ${metricClass(stock.fcfYield)}">
        <div>${formatPercent(stock.fcfYield, 1)}</div>
        <div class="table-subtext">${escapeHtml(stock.fcfYieldBasis)} · 현금/시총 ${formatPercent(stock.cashToMarketCap, 1)}</div>
      </td>
      <td class="buffett-metric-cell"><div>${formatYears(stock.estimatedNBase)}</div><div class="table-subtext">${nEstimateMethodLabel(stock.nModel)}</div></td>
      <td class="buffett-metric-cell">${confidenceLabel(stock.nConfidence)} · ${formatNumber(stock.nConfidenceScore, 0)}</td>
    </tr>
  `).join("");

  Array.from(tbody.querySelectorAll("tr[data-code]")).forEach((row) => {
    row.addEventListener("click", () => {
      const stock = candidates.find((candidate) => candidate.code === row.dataset.code);
      if (!stock?.canOpenValuation) {
        return;
      }
      state.selectedCode = row.dataset.code;
      switchWorkspace("valuation");
      setTimeout(() => {
        document.getElementById("selected-stock-workbench")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 180);
    });
  });
}

function renderQualityCandidates(stocks) {
  const tbody = document.getElementById("quality-candidates-body");
  const countBadge = document.getElementById("quality-count-badge");
  const pendingBadge = document.getElementById("quality-pending-badge");
  const updatedBadge = document.getElementById("quality-updated-badge");
  const candidates = getQualityCandidates(stocks);
  const eligibleCount = Number(
    state.investmentScreensPayload?.summary?.quality_eligible_count || 0
  );
  const pendingCount = Number(
    state.investmentScreensPayload?.summary?.quality_status_counts?.pending || 0
  );

  countBadge.textContent = `${candidates.length}개 바스켓 · 전체 통과 ${eligibleCount.toLocaleString("ko-KR")}개`;
  pendingBadge.textContent = pendingCount
    ? `${pendingCount.toLocaleString("ko-KR")}개 판정 대기`
    : "판정 대기 없음";
  pendingBadge.disabled = pendingCount === 0;
  pendingBadge.title = pendingCount
    ? "클릭하여 종목별 누락 사유 보기"
    : "판정 대기 종목이 없습니다.";
  if (updatedBadge) {
    updatedBadge.textContent = state.investmentScreensPayload?.generated_at_utc
      ? `산출 ${formatCompactDateTime(state.investmentScreensPayload.generated_at_utc)}`
      : "산출 시각 없음";
  }

  if (!candidates.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="11" class="empty-state">
          ${pendingCount
            ? `퀄리티 조건 계산이 진행 중입니다. ${pendingCount.toLocaleString("ko-KR")}개 종목이 아직 판정 대기 상태입니다.`
            : "퀄리티 전 조건을 통과한 종목이 없습니다."}
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = candidates.map((stock) => `
    <tr data-code="${stock.code}" class="${stock.canOpenValuation ? "" : "is-static-row"}">
      <td><span class="rank-chip">${stock.qualityRank}</span></td>
      <td>
        <span class="name-cell">
          <span>${escapeHtml(stock.name)}</span>
          <span class="${getMarketBadgeClass(stock)}">${getMarketLabel(stock)}</span>
        </span>
      </td>
      <td>${escapeHtml(stock.sector || "-")}</td>
      <td>${formatPercent(stock.gpa, 1)}</td>
      <td>${stock.piotroskiScore === null || stock.piotroskiScore === undefined
        ? "N/A"
        : `${stock.piotroskiScore}/${stock.piotroskiKnown || 9}`}</td>
      <td>${formatNumber(stock.epsCv, 3)}</td>
      <td>${stock.debtPass === true ? '<span class="status-badge">통과</span>' : '<span class="table-subtext">확인 필요</span>'}</td>
      <td>${stock.shareholderReturnPass === true ? '<span class="status-badge">확인</span>' : '<span class="table-subtext">확인 필요</span>'}</td>
      <td><div>${formatYears(stock.estimatedNBase)}</div><div class="table-subtext">${nEstimateMethodLabel(stock.nModel)}</div></td>
      <td>${confidenceLabel(stock.nConfidence)} · ${formatNumber(stock.nConfidenceScore, 0)}</td>
      <td>${formatPercent(stock.equalWeight, 2)}</td>
    </tr>
  `).join("");

  Array.from(tbody.querySelectorAll("tr[data-code]")).forEach((row) => {
    row.addEventListener("click", () => {
      const stock = candidates.find((candidate) => candidate.code === row.dataset.code);
      if (!stock?.canOpenValuation) {
        return;
      }
      state.selectedCode = row.dataset.code;
      switchWorkspace("valuation");
      setTimeout(() => {
        document.getElementById("selected-stock-workbench")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 180);
    });
  });
}

function bindPrioritySortHeaders() {
  Array.from(document.querySelectorAll("th[data-priority-sort-key]")).forEach((th) => {
    th.addEventListener("click", () => {
      const { prioritySortKey } = th.dataset;
      if (state.prioritySortKey === prioritySortKey) {
        state.prioritySortDirection = state.prioritySortDirection === "desc" ? "asc" : "desc";
      } else {
        state.prioritySortKey = prioritySortKey;
        state.prioritySortDirection = ["name", "buffettRank"].includes(prioritySortKey)
          ? "asc"
          : "desc";
      }
      renderDashboard();
    });
  });
}

function formatReturnSpread(value) {
  return Number.isFinite(value) ? formatSignedPercent(Math.abs(value) < 0.005 ? 0 : value, 2) + "p" : "—";
}

function formatNeededYears(value) {
  if (value > 0 && value < 0.005) return "0.01년 미만";
  return Number.isFinite(value) ? formatNumber(value, 2) + "년" : "—";
}

function formatDurationGap(value) {
  if (!Number.isFinite(value)) return "—";
  return (value >= 0.005 ? "+" : "") + formatNeededYears(Math.abs(value) < 0.005 ? 0 : value);
}

const DURATION_REASONS = {
  calculated: ["", "현재 PBR을 설명하는 초과수익 지속기간입니다."],
  declining: ["가치 감소", "ROE가 요구수익률보다 낮아 할인한 장부가치가 현재가까지 줄어드는 기간입니다."],
  below_required: ["ROE < 요구수익률", "ROE가 요구수익률보다 낮아 기간이 길수록 평가액이 줄어듭니다. 장부가치보다 높은 현재가를 설명할 수 없습니다."],
  above_required: ["ROE > 요구수익률", "ROE가 요구수익률보다 높아 기간이 길수록 평가액이 늘어납니다. 장부가치보다 낮은 현재가를 설명할 수 없습니다."],
  equal_rates: ["ROE = 요구수익률", "ROE와 요구수익률이 같으면 모든 기간의 적정가는 BPS입니다. PBR 1배가 아닌 현재가를 설명할 수 없습니다."],
  any_duration: ["PBR 1배", "ROE와 요구수익률이 같고 PBR이 1배여서 모든 기간에 현재가와 일치합니다."],
  at_book: ["현재 시점", "현재가와 BPS가 같고 ROE와 요구수익률이 달라 0년에서만 일치합니다."],
  nonpositive_growth: ["ROE ≤ −100%", "ROE가 −100% 이하여서 1년 후 자기자본이 0 이하입니다. 양의 자본을 전제로 한 복리 계산을 적용할 수 없습니다."],
  invalid_inputs: ["PBR 미확인", "현재가 또는 양수인 PBR 등 역산에 필요한 값을 확인할 수 없습니다."]
};

function durationExplanation(status) {
  return (DURATION_REASONS[status] || DURATION_REASONS.invalid_inputs)[1];
}

function requiredDurationLabel(scenario) {
  if (Number.isFinite(scenario.requiredN)) return formatNeededYears(scenario.requiredN);
  if (scenario.durationStatus === "any_duration") return "기간 무관";
  if (scenario.durationStatus === "invalid_inputs") return "자료 부족";
  if (scenario.durationStatus === "nonpositive_growth") return "복리 계산 불가";
  return "설명 불가";
}

function valuationTableNote(stock) {
  if (!stock.valuationEligible) {
    return `<div class="table-subtext valuation-reason" title="${escapeHtml(valuationQualityLabel(stock))}">산출 제외 · ${escapeHtml(VALUATION_REASON_LABELS[stock.valuationBlockers?.[0]] || "재무 입력값 미확인")}</div>`;
  }
  if (!stock.valuationMetrics?.quality_reasons?.length) return "";
  return `<div class="table-subtext valuation-reason">${escapeHtml(valuationQualityLabel(stock))}</div>`;
}

function renderTable(stocks, roeTenStocks = state.valuationStocks.filter(stock => passesFinancialChecks(stock) && stock.roe >= 10)) {
  const tbody = document.getElementById("roe-table-body");
  const countBadge = document.getElementById("roe-count-badge");
  const summaryBadge = document.getElementById("table-summary-badge");
  const priceSummary = document.getElementById("valuation-price-summary");

  const belowBaseFairPriceCount = roeTenStocks.filter((stock) => (
    Number.isFinite(stock.fairPriceBase)
    && Number.isFinite(stock.current_price)
    && stock.fairPriceBase < stock.current_price
  )).length;
  const belowBaseFairPriceRatio = roeTenStocks.length
    ? (belowBaseFairPriceCount / roeTenStocks.length) * 100
    : null;

  countBadge.textContent = `${formatInteger(stocks.length)}종목`;
  summaryBadge.textContent = state.valuationScope === "screened"
    ? `검증 통과 · ROE ${state.threshold}% 이상 · ROA ${state.minRoa}% 이상${state.exemptFinancialRoa ? " (금융업 예외)" : ""}`
    : `기준 적정가 산출 ${formatInteger(stocks.filter(stock => Number.isFinite(stock.fairPriceBase)).length)}종목`;
  if (state.valuationLoading) {
    summaryBadge.textContent = state.valuationError || "재무 지표 계산 중";
    priceSummary.textContent = "시세를 먼저 표시합니다. 검색과 종목 선택이 가능합니다.";
  } else {
    renderValuationCoverage();
    priceSummary.textContent = `전체 시장 검증 통과 · ROE 10% 이상 종목 중 기준 적정가가 현재주가보다 낮은 종목: ${belowBaseFairPriceCount.toLocaleString("ko-KR")}개 / ${roeTenStocks.length.toLocaleString("ko-KR")}개 (${formatPercent(belowBaseFairPriceRatio, 1)})`;
  }

  document.getElementById("valuation-required-rate").textContent = `연 ${formatPercent(state.discountRate, 1)}`;
  updateSortHeaders();
  const pages = Math.ceil(stocks.length / VALUATION_PAGE_SIZE);
  state.valuationPage = clamp(state.valuationPage, 0, Math.max(0, pages - 1));
  const start = state.valuationPage * VALUATION_PAGE_SIZE;
  const end = Math.min(start + VALUATION_PAGE_SIZE, stocks.length);
  document.getElementById("valuation-pager").hidden = pages <= 1;
  document.getElementById("valuation-range").textContent = `${formatInteger(start + 1)}–${formatInteger(end)} / ${formatInteger(stocks.length)}종목`;
  document.getElementById("valuation-prev").disabled = state.valuationPage === 0;
  document.getElementById("valuation-next").disabled = state.valuationPage >= pages - 1;
  const pageSelect = document.getElementById("valuation-page");
  pageSelect.innerHTML = Array.from({ length: pages }, (_, i) =>
    `<option value="${i}">${i + 1} / ${pages}</option>`).join("");
  pageSelect.value = String(state.valuationPage);
  if (!stocks.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="20" class="empty-state">${state.valuationLoading && !state.rawStocks.length ? "시세를 불러오는 중입니다." : "조건에 맞는 종목이 없습니다."}</td>
      </tr>
    `;
    return;
  }

  const priceDate = escapeHtml(valuationPriceDate());
  tbody.innerHTML = stocks.slice(start, end).map((stock, index) => `
    <tr
      data-code="${stock.code}"
      class="${stock.code === state.selectedCode ? "is-selected" : ""} ${stock.is_suspended ? "is-suspended" : ""}"
    >
      <td><span class="rank-chip">${start + index + 1}</span></td>
      <td>
        <span class="name-cell">
          <button type="button" class="valuation-stock-link">${escapeHtml(stock.name)}</button>
          <span class="${getMarketBadgeClass(stock)}">${getMarketLabel(stock)}</span>
          ${stock.is_suspended ? '<span class="status-badge">거래정지</span>' : ""}
        </span>
        ${state.valuationLoading ? "" : valuationTableNote(stock)}
      </td>
      <td title="${priceDate}">${formatPrice(stock.current_price)}</td>
      ${state.valuationLoading ? `<td class="quote-pending" colspan="17">${state.valuationError ? "시세만 표시" : "재무 지표 준비 중"}</td>` : `
      <td title="자본 ${escapeHtml(stock.valuationMetrics?.period_end || "미확인")}">${formatNumber(stock.pbr, 2)}</td>
      <td title="${escapeHtml(valuationPeriodLabel(stock))}">${formatPercent(stock.roe, 2)}</td>
      ${stock.valuationEligible ? `
      <td>${formatPercent(stock.assumedRoeBase, 2)}</td>
      <td title="${durationExplanation(stock.scenarios.base.durationStatus)}">${requiredDurationLabel(stock.scenarios.base)}
        <div class="table-subtext">${escapeHtml(DURATION_REASONS[stock.scenarios.base.durationStatus][0])}</div></td>
      <td>${formatYears(stock.durationBase)}</td>
      <td class="${metricClass(stock.durationGapBase)}">${formatDurationGap(stock.durationGapBase)}</td>
      <td title="보수 ${formatPrice(stock.fairPriceConservative)} · 낙관 ${formatPrice(stock.fairPriceOptimistic)}">${formatPrice(stock.fairPriceBase)}</td>
      <td class="${metricClass(stock.gapRateBase)}">${formatSignedPercent(stock.gapRateBase, 1)}
        <div class="table-subtext value-range">${formatRange(stock.gapRateLow, stock.gapRateHigh, value => formatPercent(value, 1))}</div></td>
      <td class="return-column ${metricClass(stock.expectedReturnBase)}">${formatSignedPercent(stock.expectedReturnBase, 2)}
        <div class="table-subtext value-range">${formatRange(stock.expectedReturnLow, stock.expectedReturnHigh, value => formatPercent(value, 1))}</div></td>
      <td class="${metricClass(stock.returnSpreadBase)}">${formatReturnSpread(stock.returnSpreadBase)}</td>
      <td>${formatSignedPercent(stock.expectedReturnConservative, 2)}</td>
      ` : "<td>—</td>".repeat(9)}
      <td>${formatPercent(stock.roa, 2)}</td>
      <td>${formatNumber(stock.per, 2)}</td>
      <td>${formatMarketCap(stock.market_cap_krw_100m)}</td>
      ${stock.valuationEligible ? `
      <td>${formatYears(stock.estimatedNBase)}<div class="table-subtext">${nEstimateMethodLabel(stock.nModel)} · ${escapeHtml(nEstimatePeriodLabel(stock))}</div></td>
      <td>${formatMarketImpliedN(stock)}<div class="table-subtext">${escapeHtml(marketImpliedNDescription(stock))}</div></td>
      ` : "<td>—</td><td>—</td>"}
      <td>${stock.reporterCount ? `<div class="table-subtext">${stock.reporterCount}명</div><div class="table-subtext">${escapeHtml(summarizeReporterNames(stock.reporterNames))}</div>` : stock.majorHolder ? "공시 없음" : "미확인"}</td>
      `}
    </tr>
  `).join("");

  Array.from(tbody.querySelectorAll("tr[data-code]")).forEach((row) => {
    row.addEventListener("click", () => {
      state.selectedCode = row.dataset.code;
      renderDashboard();
      document.getElementById("selected-stock-workbench")?.scrollIntoView({ block: "start" });
    });
  });
}

function historicalEarnings(annual) {
  const sum = key => annual.length === 3 && annual.every(row => Number.isFinite(row[key]))
    ? annual.reduce((total, row) => total + row[key], 0) : null;
  const priorIncome = sum("income");
  const priorRevenue = sum("revenue");
  const margin = priorIncome > 0 && priorRevenue > 0 && annual.every(row => row.revenue > 0)
    ? priorIncome / priorRevenue : null;
  return { priorIncome, margin };
}

// Separate full-retention scenario. Neither the exit price nor the retained
// earnings in this model enter the discounted earnings or FCFE calculation.
function reverseThreeYearEarnings(cap, equity, discountPct, exitPbr, currentRoePct, annual, margin) {
  if (![cap, equity, exitPbr].every(x => Number.isFinite(x) && x > 0)
      || !Number.isFinite(discountPct) || discountPct <= -100) return null;
  const factor = 1 + discountPct / 100;
  const targetCap = cap * factor ** 3;
  const targetEquity = targetCap / exitPbr;
  const growth = Math.cbrt(targetEquity / equity);
  if (![growth, targetEquity, targetCap].every(x => Number.isFinite(x) && x > 0)) return null;
  const { priorIncome } = historicalEarnings(annual);
  const impliedPbr = Number.isFinite(currentRoePct) && currentRoePct > -100
    ? targetCap / (equity * (1 + currentRoePct / 100) ** 3) : null;
  const future = [1, 2, 3].map(year => {
    const opening = equity * growth ** (year - 1);
    const closing = year === 3 ? targetEquity : equity * growth ** year;
    const income = closing - opening;
    return {
      year, income, equity: closing,
      revenue: margin && income > 0 ? income / margin : null,
      pbr: cap * factor ** year / closing
    };
  });
  return { priorIncome, margin, future, impliedPbr, currentPbr: cap / equity,
    requiredRoe: (growth - 1) * 100, totalIncome: targetEquity - equity };
}

function issuerMarketCap(stock, stocks) {
  const metrics = stock.valuationMetrics;
  const ticker = metrics.financial_ticker || stock.code;
  const classes = metrics.share_count_includes_preferred
    ? stocks.filter(s => (s.valuationMetrics?.financial_ticker || s.code) === ticker)
    : [stock];
  if (metrics.share_count_includes_preferred && (classes.length < 2 || !classes.some(s => s.code === ticker))) return null;
  let total = 0;
  for (const share of classes) {
    if (!Number.isFinite(share.current_price) || share.current_price <= 0 || share.is_suspended || share.trade_stop) return null;
    const value = Number.isFinite(share.listed_shares_exact) && share.listed_shares_exact > 0
      ? share.current_price * share.listed_shares_exact : share.market_cap_krw_100m * 1e8;
    if (!Number.isFinite(value) || value <= 0) return null;
    total += value;
  }
  return total;
}

function marketAnnualHistory(metrics, history, annualPrices) {
  if (!history || history.corp_code !== metrics.corp_code || history.basis !== metrics.basis
      || !Number.isInteger(history.end_year) || !Array.isArray(history.annual)) return [];
  const month = String(metrics.fiscal_month || 12).padStart(2, "0");
  const lastEnd = metrics.income_inputs?.annual?.period_end;
  if (lastEnd && Number(lastEnd.slice(0, 4)) !== history.end_year) return [];
  return [2, 1, 0].map(offset => {
    const year = history.end_year - offset;
    const label = `${year}-${month}`;
    const row = history.annual.find(item => item.end?.slice(0, 7) === label);
    const quote = annualPrices.find(item => item.year === year);
    // Calendar year-end prices cannot stand in for a non-December closing price.
    const pbr = row?.equity > 0 && month === "12" && String(quote?.year_end_price_date).startsWith(`${year}12`)
      ? quote.pbr : null;
    return { ...row, label, pbr };
  });
}

function averageThreeYears(annual, key) {
  return annual.length === 3 && annual.every(row => Number.isFinite(row[key]))
    ? annual.reduce((total, row) => total + row[key], 0) / 3 : null;
}

// Solve for one constant growth rate over years 1-3. Terminal value starts
// with year 4. Only the discounting math is shared between earnings and FCFE.
function reverseDiscountedSeries(cap, base, discountPct, perpetualPct, allowSteadyGrowth = false) {
  if (![cap, discountPct, perpetualPct].every(Number.isFinite)
      || cap <= 0 || perpetualPct <= -100 || discountPct <= perpetualPct) return null;
  const r = discountPct / 100, g = perpetualPct / 100;
  const terminalFactor = (1 + g) / (r - g);
  const normalized = Number.isFinite(base) && base > 0;
  if (!normalized && !allowSteadyGrowth) return null;
  let growth = 1 + g;
  if (normalized) {
    // x is the growth factor divided by the discount factor.
    const ratio = cap / base;
    let lo = 0, hi = Math.cbrt(ratio / (1 + terminalFactor));
    for (let i = 0; i < 80; i++) {
      const x = (lo + hi) / 2;
      if (x + x ** 2 + x ** 3 * (1 + terminalFactor) < ratio) lo = x;
      else hi = x;
    }
    growth = (lo + hi) / 2 * (1 + r);
  }
  // Without a positive base, only a steady-growth benchmark is available.
  const first = normalized ? base * growth : cap * (r - g);
  const required = [first, first * growth, first * growth ** 2];
  const terminalPV = required[2] * terminalFactor / (1 + r) ** 3;
  return { required, terminalPV, growthPct: normalized ? (growth - 1) * 100 : null };
}

function reverseDiscountedEarnings(cap, income, discountPct, perpetualPct, margin, shares) {
  const model = reverseDiscountedSeries(cap, income, discountPct, perpetualPct);
  if (!model) return null;
  const future = model.required.map((value, i) => ({
    year: i + 1, income: value,
    eps: Number.isFinite(shares) && shares > 0 ? value / shares : null,
    revenue: Number.isFinite(margin) && margin > 0 ? value / margin : null
  }));
  const incomePV = future.reduce((sum, row) => sum + row.income / (1 + discountPct / 100) ** row.year, 0);
  return { future, growthPct: model.growthPct, incomePV, terminalPV: model.terminalPV };
}

function reverseFcfe(cap, base, discountPct, perpetualPct) {
  return reverseDiscountedSeries(cap, base, discountPct, perpetualPct, true);
}

function marketTrailingPeriod(metrics, history) {
  const end = metrics.period_end;
  const financials = metrics.financials;
  const revenue = end && financials?.period_end === end && financials.basis === metrics.basis
    ? financials.revenue_ttm : null;
  const income = metrics.owners_net_income;
  const margin = Number.isFinite(revenue) && revenue > 0 && Number.isFinite(income) && income > 0
    ? income / revenue : null;
  const matching = end && history && history.basis === metrics.basis && history.corp_code === metrics.corp_code;
  const flows = matching && (metrics.method === "annual"
    ? history.annual?.find(row => row.end === end) : history.ttm);
  return { ...(flows?.end === end ? flows : {}), label: "TTM", end, revenue, income, margin,
    equity: metrics.owners_equity };
}

function cashflowScenario(ttm, investments) {
  const { cash, lease, outside_interest: interest } = ttm;
  const capex = Number.isFinite(ttm.capex) && ttm.capex >= 0 ? ttm.capex : null;
  const available = [cash, lease, interest].every(Number.isFinite) ? cash - lease - interest : null;
  const base = available !== null && capex !== null ? available - capex : null;
  const future = [1, 2, 3].map(year => {
    const spend = investments[year - 1] ?? capex;
    const fcfe = available !== null && Number.isFinite(spend) && spend >= 0 ? available - spend : null;
    return { year, cash, capex: spend, lease, outside_interest: interest, beforeDebt: fcfe, net_borrowing: 0, fcfe };
  });
  return { base, capex, future };
}

function forecastGuideButton() {
  return `<button type="button" class="forecast-guide-button" aria-describedby="forecast-guide" aria-expanded="false">향후 3년<svg aria-hidden="true" viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="8" cy="8" r="6.5"/><path d="M8 7v4.5M8 4.3V5.7"/></svg></button>`;
}

// Both forecast headings share one floating table. Remove document listeners
// when changing stocks or refreshing the dashboard.
function bindForecastGuide(container) {
  const guide = container.querySelector("#forecast-guide");
  let trigger = null, pinned = false, timer;
  const controller = new AbortController();
  const { signal } = controller;
  function close() {
    clearTimeout(timer);
    if (!trigger) return;
    trigger.setAttribute("aria-expanded", "false");
    guide.hidePopover?.();
    guide.hidden = true;
    trigger = null;
    pinned = false;
  }
  container.disposeGuide = () => { close(); controller.abort(); };
  function position() {
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= innerHeight) return close();
    const gap = 10;
    const above = rect.top - gap, below = innerHeight - rect.bottom - gap;
    const up = below < guide.scrollHeight + gap && above > below;
    guide.style.maxHeight = Math.max(80, (up ? above : below) - gap) + "px";
    guide.style.top = (up ? rect.top - gap - guide.offsetHeight : rect.bottom + gap) + "px";
    guide.style.left = Math.max(gap, Math.min(rect.left, innerWidth - guide.offsetWidth - gap)) + "px";
  }
  function show(button) {
    clearTimeout(timer);
    if (trigger === button) return;
    close();
    trigger = button;
    trigger.setAttribute("aria-expanded", "true");
    guide.hidden = false;
    guide.showPopover?.();
    position();
  }
  function leave() {
    if (!pinned) timer = setTimeout(close, 170);
  }
  for (const button of container.querySelectorAll(".forecast-guide-button")) {
    button.addEventListener("pointerenter", event => { if (event.pointerType === "mouse") show(button); });
    button.addEventListener("pointerleave", leave);
    button.addEventListener("focus", () => { if (button.matches(":focus-visible")) show(button); });
    button.addEventListener("blur", () => { if (trigger === button) close(); });
    button.addEventListener("click", () => {
      if (trigger === button && pinned) return close();
      show(button);
      pinned = true;
    });
  }
  guide.addEventListener("pointerenter", () => clearTimeout(timer));
  guide.addEventListener("pointerleave", leave);
  document.addEventListener("keydown", event => { if (event.key === "Escape") close(); }, { signal });
  document.addEventListener("pointerdown", event => {
    if (trigger && !trigger.contains(event.target) && !guide.contains(event.target)) close();
  }, { signal });
  window.addEventListener("resize", position, { signal });
  window.addEventListener("scroll", position, { signal, capture: true, passive: true });
}

function renderMarketExpectations(stock) {
  const container = document.getElementById("market-expectations-panel");
  if (!container) return;
  container.disposeGuide?.();
  if (!stock) {
    container.innerHTML = "<div class='empty-state'>가치평가 표에서 종목을 선택하세요.</div>";
    return;
  }
  const metrics = stock.valuationMetrics || {};
  const ticker = metrics.financial_ticker || stock.code;
  const prices = state.investmentScreenByCode.get(ticker)?.long_term_financials?.annual || [];
  const annual = marketAnnualHistory(metrics, state.valuationHistory[ticker], prices);
  const cap = issuerMarketCap(stock, state.rawStocks);
  const equity = metrics.owners_equity;
  const discount = stock.scenarios?.base.params.discountRate ?? state.discountRate;
  container.dataset.discountRate = String(discount);
  const exit = state.exitPbrByCode.get(ticker) ?? 1;
  const perpetual = state.perpetualGrowthByCode.get(ticker) ?? 3;
  const history = historicalEarnings(annual);
  const ttm = marketTrailingPeriod(metrics, state.valuationHistory[ticker]);
  const shares = metrics.share_count_includes_preferred ? null : stock.listed_shares_exact;
  const amount = n => Number.isFinite(n) ? formatNumber(n / 1e8, 1) : "—";
  const multiple = n => Number.isFinite(n) ? `${formatNumber(n, 2)}배` : "—";
  const won = n => Number.isFinite(n) ? `${amount(n)}억 원` : "—";
  const basis = metrics.basis === "CFS" ? "연결 · 지배주주 기준" : metrics.basis === "OFS" ? "별도 기준" : "기준 미확인";
  const unavailable = !stock.valuationEligible ? valuationQualityLabel(stock)
    : !cap ? "유효한 현재가 또는 시가총액 부족" : !(equity > 0) ? "기준 자기자본 부족" : "";
  let appliedMargin = ttm.margin;
  const projection = value => reverseThreeYearEarnings(cap, equity, discount, value, stock.roe, annual, appliedMargin);
  const initial = stock.valuationEligible && !unavailable ? projection(exit) : null;
  const actuals = initial ? [...annual, { ...ttm, pbr: initial.currentPbr }] : annual;
  function table(rows, forecast, kind = "book") {
    if (!rows.length) return '<div class="annual-matrix-empty">같은 결산 기준의 연간 공시를 확인할 수 없습니다.</div>';
    const line = (label, key, formatter = amount) => `
      <tr class="${key === "income" || key === "fcfe" ? "is-emphasis" : ""}"><th scope="row">${label}</th>${rows.map(item => {
        const value = item[key];
        const title = formatter === amount && Number.isFinite(value) ? ` title="${formatInteger(value)}원"` : "";
        return `<td${item.label === "TTM" ? ' class="is-ttm"' : ""}${title}>${formatter(value)}</td>`;
      }).join("")}</tr>`;
    return `<div class="expectation-scroll" tabindex="0" aria-label="${forecast ? "향후 3년 역산" : "최근 세 사업연도 및 TTM 실적"} 금액 단위 억 원">
      <table class="expectation-table">
        <thead><tr><th scope="col">억 원</th>
          ${rows.map(item => `<th scope="col"${item.label === "TTM" ? ' class="is-ttm"' : ""}>${forecast ? `${item.year}년 차` : escapeHtml(item.label.replace("-", "."))}</th>`).join("")}
        </tr></thead>
        <tbody>
          ${kind === "cash" ? `
            ${line("영업현금흐름", "cash")}
            ${line("− 투자액", "capex")}
            ${line("− 리스 원금", "lease")}
            ${line("− 영업 외 이자", "outside_interest")}
            ${line("순차입 전 현금", "beforeDebt")}
            ${line("+ 순차입", "net_borrowing")}
            ${line(forecast ? "투자 후 FCFE" : "FCFE 추정", "fcfe")}
          ` : kind === "earnings" ? `
            ${line("필요 매출액", "revenue")}
            ${line("필요 순이익", "income")}
            ${rows[0].eps !== null ? line("필요 EPS (원)", "eps", formatInteger) : ""}
          ` : `
            ${line("매출액", "revenue")}
            ${line("순이익", "income")}
            ${line("기말 자기자본", "equity")}
            ${line("PBR", "pbr", multiple)}
          `}
        </tbody>
      </table>
    </div>`;
  }
  container.innerHTML = `
    <div class="forecast-guide" id="forecast-guide" popover="manual" role="tooltip" hidden>
      <strong>향후 3년 계산 기준</strong>
      <div class="forecast-guide-period">TTM · ${escapeHtml(metrics.period_start && metrics.period_end ? metrics.period_start + " ~ " + metrics.period_end : "최근 공시된 4개 분기")}</div>
      <table>
        <thead><tr><th scope="col">항목</th><th scope="col">적용 기준</th></tr></thead>
        <tbody>
          <tr><th scope="row">기준 매출</th><td>최근 4개 분기 매출 합계 (TTM)</td></tr>
          <tr><th scope="row">기준 순이익</th><td>최근 4개 분기 순이익 합계 (TTM)</td></tr>
          <tr><th scope="row">순이익률</th><td>TTM 순이익 ÷ TTM 매출 · 직접 조정 가능</td></tr>
          <tr><th scope="row">자기자본</th><td>가장 최근 공시된 분기 말 잔액</td></tr>
          <tr><th scope="row">영업현금흐름</th><td>최근 4개 분기 합계 (TTM)</td></tr>
          <tr><th scope="row">설비투자</th><td>TTM 투자액과 최근 3년 평균 비교</td></tr>
          <tr><th scope="row">미래 실적</th><td>현재가에서 향후 12·24·36개월의 연간 실적 역산</td></tr>
        </tbody>
      </table>
    </div>
    <div class="expectation-basis">
      <span>시세 ${escapeHtml(valuationPriceDate())} · ${formatPrice(stock.current_price)}</span>
      <span>${metrics.share_count_includes_preferred ? "보통주·우선주 합산 시총" : "시가총액"} ${won(cap)}</span>
      <span>${escapeHtml(metrics.period_end || "기준일 미확인")} 자기자본 ${won(equity)} · ${basis}</span>
    </div>
    ${initial ? `
      <div class="expectation-target-head">
        <h3>현재가에 필요한 실적 · 순이익 할인법</h3>
        <label>할인율 ${formatPercent(discount)} · 4년 차 이후 영구성장률
          <select data-perpetual-growth>${[0, 1, 2, 3, 4].map(rate => `<option value="${rate}" ${rate === perpetual ? "selected" : ""}>${rate}%</option>`).join("")}</select>
        </label>
      </div>
      <p class="expectation-note">순이익 전액을 주주에게 돌아갈 돈으로 가정한 약식 계산입니다. 투자액을 반영한 현금흐름은 아래 FCFE에서 확인하세요.</p>` : ""}
    <div class="expectation-grid">
      <div>
        <h3>최근 3년${initial ? "과 TTM" : ""} <span>DART 공시</span></h3>
        ${table(actuals, false)}
        ${initial ? '<p class="expectation-note">TTM 열의 자기자본은 최근 분기 말, PBR은 현재 시세 기준입니다.</p>' : ""}
      </div>
      <div class="expectation-future">
        <h3>${forecastGuideButton()} <span>시세 기준일부터 12개월씩 · 현재가 역산</span></h3>
        <div data-expectation-output aria-live="polite"></div>
      </div>
    </div>
    ${initial ? `
      <div class="expectation-assumptions expectation-earnings">
        <div><span>기준 순이익 · ${escapeHtml(valuationPeriodLabel(stock))}</span><strong>${won(metrics.owners_net_income)}</strong></div>
        <div><span>필요 순이익 연평균 성장률</span><strong data-income-growth></strong></div>
        <div><span>4년 차 이후 가치 비중</span><strong data-income-terminal></strong></div>
        <label><span>매출 역산용 순이익률</span>
          <span class="expectation-input"><input data-net-margin type="number" inputmode="decimal" min="0" step="any" aria-label="매출 역산용 순이익률" placeholder="${ttm.margin ? (ttm.margin * 100).toFixed(2) : "미확인"}" value="${state.netMarginByCode.get(ticker) ?? ""}">%</span>
        </label>
      </div>
      <p class="expectation-note" data-margin-note role="status"></p>
      <details class="expectation-method">
        <summary>필요 순이익과 매출을 역산하는 방법</summary>
        <p>최근 12개월 순이익에서 출발해 3년간 매년 같은 비율로 성장한다고 가정합니다. 1~3년 차 순이익과 4년 차 이후 계속가치를 할인한 합계가 현재 시가총액과 같아지는 성장률을 찾습니다.</p>
        <p>3년 말 계속가치 = 3년 차 순이익 × (1 + 영구성장률) ÷ (할인율 − 영구성장률). 할인율과 영구성장률은 아래 FCFE 역산에도 적용합니다. 기말 자기자본이나 매각대금을 중복해 더하지 않습니다.</p>
        <p>필요 매출액 = 필요 순이익 ÷ 가정한 순이익률. 기본 순이익률은 같은 기간의 TTM 순이익을 TTM 매출로 나눈 값입니다. 최근 4개 분기 실적은 직전 연간 실적에 올해 누적을 더하고 전년 동기 누적을 뺀 값입니다. 일회성 손익이나 낮은 순이익률은 필요 매출을 크게 바꿀 수 있습니다.</p>
        <p>1년 차는 시세 기준일부터 향후 12개월입니다. 2년 차는 13~24개월, 3년 차는 25~36개월의 실적입니다. 주당순이익(EPS)은 현재 상장주식 수 기준이며 우선주를 합산한 경우 생략합니다.</p>
      </details>
      <div class="expectation-target-head"><h3>3년 후 내재 PBR · 현재 ROE 유지 및 이익 전액 유보 가정</h3></div>
      <div class="expectation-assumptions">
        <div><span>현재 PBR${metrics.share_count_includes_preferred ? " · 합산" : ""}</span><strong>${multiple(initial.currentPbr)}</strong></div>
        <div><span>비교용 요구수익률</span><strong>${formatPercent(discount)}</strong></div>
        <div><span>실적 ROE</span><strong>${formatPercent(stock.roe, 2)}</strong></div>
        <div><span>3년 후 내재 PBR</span><strong>${multiple(initial.impliedPbr)}</strong></div>
      </div>
    <details class="expectation-method" data-pbr-comparison>
      <summary>다른 가정으로 비교하기 · 3년 후 PBR을 지정하면 얼마를 벌어야 할까?</summary>
      <p>3년 후 PBR 1배는 비교용 예시입니다. 현재 PBR이 높은 기업에 이 가정을 적용하면 필요한 이익이 크게 늘어납니다. 이 값은 위 순이익 할인법에 영향을 주지 않습니다.</p>
      <label class="expectation-input">3년 후 PBR 가정 <input data-exit-pbr type="number" inputmode="decimal" min="0.01" step="0.01" value="${exit}" aria-label="3년 후 PBR 가정" required>배</label>
      <div class="expectation-summary" data-expectation-summary aria-live="polite"></div>
      <div data-pbr-output></div>
      <p>시세 기준일부터 1년씩 계산합니다. 순이익을 모두 유보하고 배당·증자 등 다른 자본 변동은 없다고 가정합니다. 매년 기초 자기자본에 같은 ROE를 적용합니다.</p>
      <p>필요 ROE = (현재 PBR ÷ 3년 후 가정 PBR)<sup>1/3</sup> × (1 + 요구수익률) − 1. 기말 PBR은 요구수익률로 늘어난 시총을 해당 연도 말 자기자본으로 나눈 값입니다. 실적 ROE를 유지할 때의 내재 PBR은 별도 비교값입니다.</p>
      <p>필요 매출은 위 표와 같은 순이익률을 적용합니다. 순이익률을 확인할 수 없거나 필요 순이익이 0 이하이면 매출을 표시하지 않습니다.</p>
      <p>과거 PBR은 10년 표의 보통주 연말 종가와 BPS 기준입니다. 결산기 또는 자료가 맞지 않는 값은 —로 표시합니다. 3년 후 PBR의 기본값은 1배이며 변경값은 이 화면에서 기업별로 유지합니다.</p>
    </details>` : ""}
    <section class="expectation-cash" aria-labelledby="expectation-cash-title">
      <h3 id="expectation-cash-title">투자 후 주주에게 남는 현금 · FCFE</h3>
      <p>설비와 재고에 투자하면 당장 남는 현금은 줄어도 미래에 더 벌 수 있습니다. 순차입은 새로 빌린 돈에서 상환한 원금을 뺀 금액입니다.</p>
      <div class="expectation-grid">
        <div>
          <h3>최근 3년과 TTM <span>현금흐름표 기준${metrics.basis === "CFS" ? " · 연결 전체" : ""}</span></h3>
          ${table(actuals.map(row => ({ ...row, beforeDebt: Number.isFinite(row.fcf) && Number.isFinite(row.outside_interest)
            ? row.fcf - row.outside_interest : null })), false, "cash")}
          ${actuals.some(row => !Number.isFinite(row.fcfe))
            ? "<p>— 표시는 공시 세부 항목이 부족하거나 합계가 맞지 않아 계산을 보류한 값입니다.</p>" : ""}
        </div>
        <div class="expectation-future">
          <h3>${forecastGuideButton()} <span>TTM 영업현금흐름 유지 · 순차입 0원 가정</span></h3>
          <div data-cash-forecast aria-live="polite"></div>
        </div>
      </div>
      <div data-investment-inputs></div>
      <div data-fcfe-target></div>
      <details class="expectation-method">
        <summary>투자액과 FCFE를 읽는 방법</summary>
        <p>유형·무형자산 취득액을 투자액으로 사용합니다. 재고 등 운전자본 증감은 영업현금흐름에 이미 반영됩니다. 리스 원금과 영업현금흐름에 포함되지 않은 지급이자만 별도로 차감합니다.</p>
        <p>과거 순차입은 차입·사채 조달액에서 상환액을 뺀 값입니다. 재무활동 내역을 공시 총액과 대조할 수 없으면 순차입과 FCFE를 비워 둡니다. 연결 기준은 비지배주주 몫을 포함합니다.</p>
        <p>향후 영업현금흐름·리스 원금·영업 외 이자는 최근 4개 분기 합계를 유지합니다. 투자액은 TTM을 기본으로 하며, 큰 투자가 주기적으로 발생하면 최근 3년 평균을 적용하거나 연도별로 입력할 수 있습니다. 투자액을 바꾸면 해당 연도의 투자 후 FCFE만 변합니다.</p>
        <p>주가에 필요한 FCFE는 별도의 역산 DCF입니다. 1~3년 차 FCFE와 4년 차 이후 계속가치의 현재가치 합이 시가총액과 같아지도록 계산합니다. 3년 후 PBR과 순이익은 여기에 더하지 않습니다.</p>
      </details>
    </section>`;
  bindForecastGuide(container);
  const output = container.querySelector("[data-expectation-output]");
  if (!initial) {
    output.innerHTML = `<div class="annual-matrix-empty">역산 보류 · ${escapeHtml(unavailable || "계산 조건 미충족")}</div>`;
    container.querySelector(".expectation-cash").hidden = true;
    return;
  }
  const growth = container.querySelector("[data-perpetual-growth]");
  const marginField = container.querySelector("[data-net-margin]");
  function updateEarnings() {
    const g = Number(growth.value);
    state.perpetualGrowthByCode.set(ticker, g);
    const custom = marginField.value !== "";
    const valid = marginField.validity.valid && (!custom || marginField.valueAsNumber > 0);
    marginField.setAttribute("aria-invalid", String(!valid));
    if (valid && custom) state.netMarginByCode.set(ticker, marginField.valueAsNumber);
    else if (valid) state.netMarginByCode.delete(ticker);
    appliedMargin = !valid ? null : custom ? marginField.valueAsNumber / 100 : ttm.margin;
    const result = reverseDiscountedEarnings(cap, metrics.owners_net_income, discount, g, appliedMargin, shares);
    const comparison = history.margin ? ` · 최근 3년 합산 ${formatPercent(history.margin * 100, 2)}` : "";
    const defaultMargin = ttm.margin ? formatPercent(ttm.margin * 100, 2) : "산출 불가";
    const message = !valid ? "순이익률은 0보다 큰 숫자를 입력하세요."
      : custom ? `직접 입력한 순이익률 적용 · 비우면 TTM 기준으로 돌아갑니다.`
      : ttm.margin ? "TTM 순이익률 적용 · 직접 입력하면 필요 매출액만 바뀝니다."
      : "TTM 순이익률을 구할 수 없어 매출 역산을 보류했습니다. 순이익률을 직접 입력할 수 있습니다.";
    container.querySelector("[data-margin-note]").textContent = `${message} (TTM ${defaultMargin}${comparison})`;
    container.querySelector("[data-income-growth]").textContent = result ? formatPercent(result.growthPct, 2) : "—";
    container.querySelector("[data-income-terminal]").textContent = result ? formatPercent(result.terminalPV / cap * 100) : "—";
    output.innerHTML = result ? table(result.future, true, "earnings") +
      `<div class="expectation-margin">현재가치 기준 · 3년 순이익 ${won(result.incomePV)} + 계속가치 ${won(result.terminalPV)}</div>`
      : `<div class="annual-matrix-empty">${discount <= g ? "영구성장률은 할인율보다 낮아야 합니다." : "기준 순이익이 없거나 0 이하라 성장률을 역산할 수 없습니다."}</div>`;
  }
  growth.addEventListener("change", updateEarnings);
  marginField.addEventListener("input", () => { updateEarnings(); updatePbr(); });
  updateEarnings();

  const input = container.querySelector("[data-exit-pbr]");
  const pbrOutput = container.querySelector("[data-pbr-output]");
  const summary = container.querySelector("[data-expectation-summary]");
  function updatePbr() {
    const result = input.validity.valid ? projection(input.valueAsNumber) : null;
    if (!result) {
      input.setAttribute("aria-invalid", "true");
      pbrOutput.innerHTML = "";
      summary.textContent = "3년 후 PBR을 0.01배 이상, 소수 둘째 자리까지 입력하세요.";
      return;
    }
    input.removeAttribute("aria-invalid");
    state.exitPbrByCode.set(ticker, input.valueAsNumber);
    const margin = result.margin ? `${marginField.value ? "직접 입력한" : "TTM"} 순이익률 ${formatPercent(result.margin * 100, 2)} 적용` : "순이익률 산출 불가";
    const note = result.totalIncome <= 0 ? "필요 순이익이 0 이하라 매출 역산 보류" : margin;
    pbrOutput.innerHTML = table(result.future, true) + `<div class="expectation-margin">${note}</div>`;
    summary.innerHTML = `<span>필요 ROE <strong>${formatPercent(result.requiredRoe, 2)}</strong></span>
      <span>과거 3년 순이익 <strong>${won(result.priorIncome)}</strong></span>
      <span>향후 3년 필요 순이익 <strong>${won(result.totalIncome)}</strong></span>`;
  }
  input.addEventListener("input", updatePbr);
  updatePbr();
  if (state.investmentScreenByCode.get(ticker)?.buffett?.valuation?.fcf_applicable === false) {
    container.querySelector(".expectation-cash").innerHTML = '<p>금융업은 일반 기업과 차입의 성격이 달라 설비투자·순차입 방식의 FCFE 계산을 적용하지 않습니다.</p>';
    return;
  }
  renderMarketCashflow(container, { ticker, annual, ttm, cap, discount, growth, table, amount, won });
}

function renderMarketCashflow(container, { ticker, annual, ttm, cap, discount, growth, table, amount, won }) {
  const cashForecast = container.querySelector("[data-cash-forecast]");
  const investmentInputs = container.querySelector("[data-investment-inputs]");
  const target = container.querySelector("[data-fcfe-target]");
  const scenario = cashflowScenario(ttm, []);
  const edits = state.investmentByCode.get(ticker) || [];
  const annualMean = averageThreeYears(annual, "capex");
  investmentInputs.innerHTML = `
    <div class="expectation-investments">
      <div><strong>연도별 투자액 조정</strong>
        <span>기본값 TTM ${won(scenario.capex)} · 최근 3년 평균 ${won(annualMean)}</span>
      </div>
      ${[1, 2, 3].map(year => `<label>${year}년 차 (억 원)
        <input type="number" min="0" step="any" inputmode="decimal" aria-label="${year}년 차 투자액 (억 원)" placeholder="${scenario.capex === null ? "미확인" : amount(scenario.capex)}" value="${edits[year - 1] == null ? "" : edits[year - 1] / 1e8}">
      </label>`).join("")}
      <div class="expectation-capex-actions">
        <button type="button" data-capex-average ${annualMean === null ? "disabled" : ""}>3년 평균 적용</button>
        <button type="button" data-capex-reset>초기화</button>
      </div>
    </div>
    <p role="status"></p>`;
  const fields = Array.from(investmentInputs.querySelectorAll("input"));
  const feedback = investmentInputs.querySelector("[role=status]");
  let projected = [];
  function updateCash() {
    const values = fields.map(field => field.value ? field.valueAsNumber * 1e8 : null);
    if (fields.some(field => !field.validity.valid) || values.some(n => n !== null && !Number.isFinite(n))) {
      feedback.textContent = "투자액은 0 이상의 숫자로 입력하세요.";
      cashForecast.innerHTML = "";
      projected = [];
      updateTarget();
      return;
    }
    state.investmentByCode.set(ticker, values);
    const { future } = cashflowScenario(ttm, values);
    projected = future;
    cashForecast.innerHTML = table(future, true, "cash");
    feedback.textContent = future.every(item => Number.isFinite(item.fcfe))
      ? `3년 투자액 ${won(future.reduce((s, item) => s + item.capex, 0))} · 투자 후 누적 FCFE ${won(future.reduce((s, item) => s + item.fcfe, 0))}`
      : "TTM 자료가 부족한 항목은 —로 표시합니다. 투자액이 비어 있으면 직접 입력하거나 3년 평균을 적용하세요.";
    updateTarget();
  }
  investmentInputs.addEventListener("input", updateCash);
  investmentInputs.querySelector("[data-capex-average]").addEventListener("click", () => {
    fields.forEach(field => { field.value = String(annualMean / 1e8); });
    updateCash();
  });
  investmentInputs.querySelector("[data-capex-reset]").addEventListener("click", () => {
    fields.forEach(field => { field.value = ""; });
    updateCash();
  });
  target.innerHTML = `
    <div class="expectation-target-head">
      <h3>현재 주가에 필요한 FCFE</h3>
      <span class="expectation-note" data-fcfe-basis></span>
    </div><div data-target-results aria-live="polite"></div>`;
  const results = target.querySelector("[data-target-results]");
  function updateTarget() {
    const g = Number(growth.value);
    const model = reverseFcfe(cap, scenario.base, discount, g);
    target.querySelector("[data-fcfe-basis]").textContent = model
      ? `할인율 ${formatPercent(discount)} · ${model.growthPct === null ? "첫해부터 매년" : "4년 차 이후 영구성장률"} ${g}%` : "";
    if (!model) {
      results.textContent = "영구성장률은 요구수익률보다 낮아야 합니다.";
      return;
    }
    const explanation = model.growthPct === null
      ? `TTM 순차입 전 현금이 ${scenario.base === null ? "확인되지 않아" : "0 이하(" + won(scenario.base) + ")여서"} 첫해부터 연 ${g}%씩 성장하는 경우를 표시합니다. 첫해 필요 FCFE = 시가총액 × (할인율 − 영구성장률).`
      : `TTM 순차입 전 현금 ${won(scenario.base)}을 기준으로 필요한 연평균 성장률은 ${formatPercent(model.growthPct, 2)}입니다.`;
    results.innerHTML = `<div class="expectation-required">
      ${model.required.map((value, i) => {
        const plan = projected[i]?.fcfe;
        const delta = Number.isFinite(plan) ? Math.round((plan - value) / 1e7) / 10 : null;
        const comparison = delta === null ? "투자 후 금액 미확인" : delta === 0 ? "투자 후 금액과 동일"
          : `투자 후 ${formatNumber(Math.abs(delta), 1)}억 ${delta < 0 ? "미달" : "초과"}`;
        return `<div><span>${i+1}년 차</span><strong>${won(value)}</strong><span>${comparison}</span></div>`;
      }).join("")}
      <div><span>4년 차 이후 가치 비중</span><strong>${formatPercent(model.terminalPV / cap * 100)}</strong></div>
    </div><p>${explanation} 위 투자 계획과 독립적으로 역산합니다.</p>`;
  }
  growth.addEventListener("change", updateTarget);
  updateCash();
}

function brokerReportLink(row, source) {
  const pdf = /^https:\/\/stock\.pstatic\.net\/stock-research\/company\/[\w./-]+\.pdf$/.test(row.pdf_url)
    && !row.pdf_url.includes("..");
  const href = pdf ? row.pdf_url : `${source}/${row.id}`;
  const opinionClass = row.opinion_type === "buy" ? "buy" : row.opinion_type === "sell" ? "sell" : "";
  return `
    <a class="broker-report" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">
      <span class="broker-report-copy">
        <span class="broker-report-byline">${escapeHtml(row.broker || "발행사 미표기")}
          <time datetime="${escapeHtml(row.date)}">${escapeHtml(row.date.replaceAll("-", "."))}</time>
        </span>
        <strong class="broker-report-title" title="${escapeHtml(row.title)}">${escapeHtml(row.title)}</strong>
        <span class="broker-report-summary">${escapeHtml(row.summary || "")}</span>
      </span>
      <span class="broker-report-metrics">
        <span>목표주가</span>
        <strong>${row.target_price > 0 ? formatPrice(row.target_price) : "없음"}</strong>
        <span class="${opinionClass}"><span class="sr-only">투자의견 </span>${escapeHtml(row.opinion || "없음")}</span>
      </span>
      <span class="broker-report-original">${pdf ? "PDF 원문" : "네이버 상세"} ↗</span>
    </a>`;
}

function updateBrokerPager(list, step = 0) {
  const total = list.childElementCount;
  const height = list.firstElementChild?.getBoundingClientRect().height;
  if (!height || total <= 2) return;
  const start = clamp(Math.round(list.scrollTop / height) + step, 0, total - 2);
  if (step) list.scrollTop = start * height;
  const range = document.getElementById("broker-range");
  const label = `${start + 1}–${start + 2} / ${total}`;
  if (range.textContent !== label) range.textContent = label;
  document.getElementById("broker-prev").disabled = start === 0;
  document.getElementById("broker-next").disabled = start === total - 2;
}

function bindStockWorkbench() {
  const list = document.getElementById("broker-report-list");
  const toggle = document.getElementById("broker-reports-toggle");
  const body = document.getElementById("broker-reports-body");
  function setCollapsed(collapsed) {
    body.hidden = collapsed;
    toggle.setAttribute("aria-expanded", String(!collapsed));
    toggle.textContent = collapsed ? "펼치기" : "접기";
    if (!collapsed) updateBrokerPager(list);
  }
  try {
    setCollapsed(localStorage.getItem(BROKER_COLLAPSED_KEY) === "true");
  } catch {
    setCollapsed(false);
  }
  toggle.addEventListener("click", () => {
    setCollapsed(!body.hidden);
    try {
      localStorage.setItem(BROKER_COLLAPSED_KEY, String(body.hidden));
    } catch { /* The current page can still keep the user's preference. */ }
  });
  list.addEventListener("scroll", () => updateBrokerPager(list), { passive: true });
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => updateBrokerPager(list)).observe(list);
  document.getElementById("broker-prev").addEventListener("click", () => updateBrokerPager(list, -2));
  document.getElementById("broker-next").addEventListener("click", () => updateBrokerPager(list, 2));
  document.querySelectorAll("[data-calculation]").forEach(button => {
    button.addEventListener("click", () => {
      const heading = document.getElementById(button.dataset.calculation);
      heading.focus({ preventScroll: true });
      heading.closest(".panel").scrollIntoView({ block: "start" });
    });
  });
}

function renderBrokerReports() {
  const panel = document.getElementById("broker-reports");
  const stock = state.rawStockByCode.get(state.selectedCode);
  panel.hidden = !stock;
  if (!stock) return;

  const data = state.featureData.research;
  const list = document.getElementById("broker-report-list");
  // Keep the reader's scroll position when only valuation assumptions change.
  if (list.dataset.code === stock.code && list.dataset.asOf === data?.crawled_at_utc && data?.reports) return;
  const source = `https://stock.naver.com/domestic/stock/${encodeURIComponent(stock.code)}/research`;
  document.getElementById("broker-reports-source").href = source;
  const rows = data?.reports?.[stock.code] || [];
  const status = document.getElementById("broker-report-status");
  status.textContent = !data ? "리포트를 불러오는 중입니다."
    : !data.reports ? "리포트를 불러오지 못했습니다. 네이버 증권에서 확인해 주세요."
    : !rows.length ? `최근 ${data.window_days}일간 수집된 리포트가 없습니다.`
    : `최근 ${data.window_days}일 · 최신순 ${rows.length}건`;
  status.title = data?.crawled_at_utc ? `${formatCompactDateTime(data.crawled_at_utc)} 수집` : "";
  document.getElementById("broker-pager").hidden = rows.length <= 2;
  list.hidden = !rows.length;
  list.tabIndex = rows.length > 2 ? 0 : -1;
  list.dataset.code = data?.reports ? stock.code : "";
  list.dataset.asOf = data?.crawled_at_utc || "";
  list.innerHTML = rows.map(row => brokerReportLink(row, source)).join("");
  list.scrollTop = 0;
  updateBrokerPager(list);
}

// Only the selected detail has a working copy. The market table always uses
// automatic inputs, and the portfolio never consumes a valuation scenario.
function beginValuationComparison(stock) {
  if (state.valuationPreview?.code !== stock.code) {
    state.valuationPreview = {
      code: stock.code, rate: state.discountRate,
      inputs: Object.fromEntries(VALUATION_SCENARIOS.map(([key]) => [key, { ...stock.scenarios[key].params }]))
    };
  }
  return state.valuationPreview;
}

function comparisonStock(stock) {
  const preview = state.valuationPreview;
  if (!stock?.valuationEligible || !preview || preview.code !== stock.code) return stock;
  const inputs = normalizeValuationScenarios(preview.inputs);
  if (!inputs) return null;
  for (const params of Object.values(inputs)) params.discountRate = preview.rate;
  return withValuationScenarios(stock, inputs, "preview");
}

function overviewResultMarkup(scenario, label) {
  const { assumedRoe, durationYears, discountRate } = scenario.params;
  const spread = scenario.returnSpread;
  const duration = scenario.durationGap;
  const comparison = scenario.durationStatus === "nonpositive_growth" ? "복리 계산 불가"
    : !Number.isFinite(spread) ? "현재가를 확인할 수 없습니다."
    : Math.abs(spread) < 0.005 ? "요구수익률과 같음"
    : `요구수익률보다 ${formatNumber(Math.abs(spread), 2)}%p ${spread > 0 ? "높음" : "낮음"}`;
  const durationNote = scenario.durationStatus !== "calculated" ? durationExplanation(scenario.durationStatus)
    : Math.abs(duration) < 0.005 ? "예상 기간과 필요 기간이 같습니다."
    : `예상 기간이 ${formatNeededYears(Math.abs(duration))} 더 ${duration > 0 ? "깁니다" : "짧습니다"}.`;
  return `<div class="scenario-answer">
    <div>
      <span>${label} 가정 · 연 기대수익률</span>
      <strong>${formatSignedPercent(scenario.expectedAnnualReturn, 2)}</strong>
      <span class="${metricClass(spread)}">${comparison}</span>
    </div>
    <div class="scenario-requirement">
      <div><span>ROE ${formatPercent(assumedRoe, 2)}라면 필요한 기간</span><b>${requiredDurationLabel(scenario)}</b></div>
      <div><span>${formatYears(durationYears)}이라면 필요한 ROE</span><b>${formatPercent(scenario.requiredRoe, 2)}</b></div>
      <small>연 ${formatPercent(discountRate, 1)} 기준 · ${durationNote}</small>
    </div>
  </div>`;
}

function renderOverviewResults(stock) {
  const prices = document.getElementById("valuation-overview-prices");
  const basis = document.getElementById("valuation-overview-basis");
  const comparison = comparisonStock(stock);
  const scenarios = comparison?.scenarios;
  const active = prices.dataset.selected;
  const pending = state.valuationPreview?.code === stock.code;
  document.getElementById("valuation-overview-mode").textContent = pending ? "임시 비교 · 저장 안 함" : "자동 추정";
  document.getElementById("overview-cancel").disabled = !pending;
  const automatic = document.getElementById("overview-automatic");
  automatic.hidden = !pending;
  if (pending) {
    document.getElementById("overview-automatic-values").innerHTML = VALUATION_SCENARIOS.map(([key, name]) => {
      const s = stock.scenarios[key];
      return `<div><b>${name}</b><span>ROE ${formatPercent(s.params.assumedRoe, 2)} · ${formatYears(s.params.durationYears)}</span>
        <span>${formatPrice(s.fairPrice)} · 연 ${formatSignedPercent(s.expectedAnnualReturn, 2)}</span></div>`;
    }).join("");
  }
  if (!scenarios) {
    basis.innerHTML = '<p class="risk-feedback" role="alert">ROE는 숫자로, N은 0.1~30년 범위로 입력하세요. 입력이 끝나면 비교 결과가 표시됩니다.</p>';
    prices.hidden = true;
    return;
  }
  prices.hidden = false;
  const label = VALUATION_SCENARIOS.find(([key]) => key === active)[1];
  const { assumedRoe, discountRate } = scenarios[active].params;
  const actual = marketImpliedDurationResult(stock.roe, stock.pbr, discountRate);
  const actualNote = assumedRoe !== stock.roe && actual.status !== "calculated"
    ? `<p class="valuation-scenario-warning">실적 ROE ${formatPercent(stock.roe, 2)} 기준 · ${durationExplanation(actual.status)}</p>` : "";
  basis.innerHTML = actualNote + overviewResultMarkup(scenarios[active], label);
  const range = (field, formatter) => {
    const values = Object.values(scenarios).map(item => item[field]).filter(Number.isFinite);
    return values.length === 3 ? formatRange(Math.min(...values), Math.max(...values), formatter) : "—";
  };
  prices.innerHTML = `<div class="scenario-line scenario-headers" aria-hidden="true">
      <span>시나리오</span><span>예상 ROE</span><span>예상 N</span><span>적정가</span><span>괴리율</span><span>연 기대수익률</span>
    </div>
    ${VALUATION_SCENARIOS.map(([key, name]) => {
      const s = scenarios[key];
      const roe = formatPercent(s.params.assumedRoe, 2), n = formatYears(s.params.durationYears);
      return `<button type="button" class="scenario-line" data-overview-scenario="${key}" aria-controls="valuation-overview-basis"
        aria-label="${name} 시나리오 선택, ROE ${roe}, 지속기간 ${n}, 적정가 ${formatPrice(s.fairPrice)}, 괴리율 ${formatPercent(s.gapRate)}, 연 기대수익률 ${formatPercent(s.expectedAnnualReturn, 2)}">
        <span>${name}<small>${roe}<span>${n}</span></small></span><span>${roe}</span><span>${n}</span>
        <span>${formatPrice(s.fairPrice)}</span><span class="${metricClass(s.gapRate)}">${formatSignedPercent(s.gapRate, 1)}</span>
        <strong class="${metricClass(s.expectedAnnualReturn)}">${formatSignedPercent(s.expectedAnnualReturn, 2)}</strong>
      </button>`;
    }).join("")}
    <div class="scenario-bounds">
      <span>적정가 ${range("fairPrice", formatPrice)}</span>
      <span>괴리율 ${range("gapRate", formatPercent)}</span>
      <span>연 수익률 ${range("expectedAnnualReturn", formatPercent)}</span>
    </div>`;
  prices.querySelectorAll("[data-overview-scenario]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.overviewScenario === active));
    button.addEventListener("click", () => {
      prices.dataset.selected = button.dataset.overviewScenario;
      renderOverviewFields(stock);
      renderOverviewResults(stock);
      prices.querySelector?.('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  });
}

function refreshComparison(stock) {
  renderOverviewResults(stock);
  // Keep the last valid values below while the user is typing a number.
  const selected = comparisonStock(stock);
  if (!selected) return;
  renderDurationPanel(selected);
  renderFairValuePanel(selected);
  renderPositionRiskPanel(selected);
  const panel = document.getElementById("market-expectations-panel");
  if (panel?.dataset.discountRate !== String(selected.scenarios.base.params.discountRate)) {
    const raw = state.rawStockByCode.get(selected.code);
    if (!state.dashboardVersion || raw?.detailsLoaded) {
      renderMarketExpectations(raw ? { ...selected, valuationMetrics: raw.valuationMetrics } : selected);
    }
  }
}

function editScenario(stock, key, field, value) {
  beginValuationComparison(stock).inputs[key][field] = value;
  refreshComparison(stock);
}

function renderOverviewFields(stock) {
  const selected = document.getElementById("valuation-overview-prices").dataset.selected;
  const label = VALUATION_SCENARIOS.find(([key]) => key === selected)[1];
  const inputs = document.getElementById("valuation-overview-inputs");
  const preview = state.valuationPreview;
  const params = preview?.inputs[selected] || stock.scenarios[selected].params;
  const requiredRate = preview?.rate ?? state.discountRate;
  inputs.innerHTML = `<label>${label} 예상 ROE (%)
      <input data-field="assumedRoe" type="number" step="any" required value="${escapeHtml(String(params.assumedRoe))}">
    </label>
    <div class="overview-years"><label for="overview-n">지속기간 N (년)</label>
      <div><button type="button" data-delta="-1" aria-label="지속기간 1년 줄이기">−</button>
        <input id="overview-n" data-field="durationYears" type="number" min="0.1" max="30" step="any" required value="${escapeHtml(String(params.durationYears))}">
        <button type="button" data-delta="1" aria-label="지속기간 1년 늘리기">+</button></div>
    </div>
    <label>비교용 요구수익률
      <select data-overview-rate>
        ${Array.from({ length: 21 }, (_, i) => 5 + i / 2).map(rate =>
          `<option value="${rate}" ${requiredRate === rate ? "selected" : ""}>${formatPercent(rate, 1)}</option>`).join("")}
      </select>
    </label>
    <div class="overview-basis-note">현재 PBR ${formatNumber(stock.pbr, 2)}배 · BPS ${formatPrice(stock.bps)} · 실적 ROE ${formatPercent(stock.roe, 2)}
      <span>이익 전액 유보 · N년 후 PBR 1배</span>
      ${stock.valuationMetrics?.quality_reasons?.length ? `<span>재무 유의 · ${escapeHtml(valuationQualityLabel(stock))}</span>` : ""}</div>`;
  inputs.querySelectorAll?.("[data-field]").forEach(field => {
    field.addEventListener("input", () => editScenario(stock, selected, field.dataset.field, field.value));
  });
  inputs.querySelectorAll?.("[data-delta]").forEach(button => {
    button.addEventListener("click", () => {
      const n = inputs.querySelector("#overview-n");
      const current = Number.isFinite(n.valueAsNumber) ? n.valueAsNumber : stock.scenarios[selected].params.durationYears;
      n.value = Number(clamp(current + Number(button.dataset.delta), 0.1, 30).toFixed(6));
      editScenario(stock, selected, "durationYears", n.value);
    });
  });
  inputs.querySelector?.("[data-overview-rate]")?.addEventListener("change", event => {
    beginValuationComparison(stock).rate = Number(event.target.value);
    refreshComparison(stock);
  });
}

function renderQuoteHeader(stock) {
  document.getElementById("selected-workbench-name").textContent = stock?.name || "선택 종목";
  document.getElementById("selected-workbench-code").textContent = stock
    ? `${stock.code} · ${getMarketLabel(stock)}` : "가치평가 테이블에서 종목을 선택하세요";
  document.getElementById("selected-quote-time").textContent = stock ? `현재가 · ${valuationPriceDate()}` : "현재가";
  document.getElementById("selected-quote-price").textContent = stock ? formatPrice(stock.current_price) : "—";
}

function renderValuationOverview(stock) {
  renderQuoteHeader(stock);
  const mode = document.getElementById("valuation-overview-mode");
  const prices = document.getElementById("valuation-overview-prices");
  const inputs = document.getElementById("valuation-overview-inputs");
  prices.hidden = inputs.hidden = !stock?.valuationEligible;
  if (!stock?.valuationEligible || state.valuationPreview?.code !== stock.code) state.valuationPreview = null;
  document.getElementById("valuation-overview-actions").hidden = prices.hidden;
  document.getElementById("overview-automatic").hidden = true;
  if (prices.hidden) {
    mode.textContent = stock ? "산출 제외" : "";
    prices.replaceChildren();
    prices.dataset.code = "";
    document.getElementById("valuation-overview-basis").textContent = stock ? valuationQualityLabel(stock) : "선택된 종목이 없습니다.";
    return;
  }
  if (prices.dataset.code !== stock.code) {
    prices.dataset.selected = "base";
    document.getElementById("overview-automatic").open = false;
  }
  prices.dataset.code = stock.code;
  renderOverviewFields(stock);
  renderOverviewResults(stock);
  document.getElementById("overview-cancel").onclick = () => {
    state.valuationPreview = null;
    renderOverviewFields(stock);
    refreshComparison(stock);
  };
}

function renderSelectedSummary(stock) {
  const container = document.getElementById("selected-stock-summary");
  if (!stock) {
    container.innerHTML = "<div class='empty-state'>선택된 종목이 없습니다.</div>";
    return;
  }

  const financials = stock.investmentScreen?.long_term_financials || {};
  const period = financials.period || {};
  const latest = financials.latest || {};
  const averages = financials.averages || {};
  const cagr = financials.cagr || {};
  const annual = Array.isArray(financials.annual)
    ? [...financials.annual].sort((a, b) => Number(a.year) - Number(b.year))
    : [];
  const valuation = financials.market_valuation || {};
  const buffettValuation = stock.investmentScreen?.buffett?.valuation || {};
  const periodLabel = period.start_year && period.end_year
    ? `${period.start_year}–${period.end_year}`
    : "장기 재무 기간 미확정";
  const observationLabel = period.observation_count
    ? `${period.observation_count}개 사업연도${period.consecutive ? " 연속" : " · 일부 결측"}`
    : "DART 장기 이력 부족";
  const fcfBasisLabel = describeFcfBasis(buffettValuation)
    + (buffettValuation.interim_operating_income_yoy_pct == null ? "" : ` · 최근 누적 영업이익 YoY ${formatPercent(buffettValuation.interim_operating_income_yoy_pct, 1)}`);
  const epsGrowthLabel = cagr.eps_source === "net_income_cagr_split_fallback"
    ? `${periodLabel} · 주식분할 구간은 순이익 CAGR로 보정`
    : cagr.eps_source === "net_income_cagr_share_data_fallback"
    ? `${periodLabel} · 주식수 결측으로 순이익 CAGR 대체`
    : periodLabel;
  const summaryCard = (label, value, subtext = "") => `
    <div class="summary-card">
      <span class="label">${escapeHtml(label)}</span>
      <span class="value">${value}</span>
      ${subtext ? `<span class="summary-subtext">${subtext}</span>` : ""}
    </div>
  `;
  const annualRows = [
    ["ROE", "roe_pct", (value) => formatPercent(value, 1)],
    ["PBR", "pbr", (value) => `${formatNumber(value, 2)}×`],
    ["보수 ROIC", "screening_roic_pct", (value) => formatPercent(value, 1)],
    ["ROCE", "roce_pct", (value) => formatPercent(value, 1)],
    ["영업이익률", "operating_margin_pct", (value) => formatPercent(value, 1)],
    ["매출 YoY", "revenue_growth_yoy_pct", (value) => formatPercent(value, 1)],
    ["리스 차감 FCF / 순이익", "fcf_after_leases_to_net_income_pct", (value) => formatPercent(value, 0)],
    ["부채 / 자본", "debt_to_equity_pct", (value) => formatPercent(value, 0)]
  ];
  const annualMatrix = annual.length ? `
    <div class="annual-matrix-scroll" tabindex="0" aria-label="${escapeHtml(stock.name)} 연도별 10년 재무지표">
      <table class="annual-matrix">
        <thead>
          <tr>
            <th scope="col">지표</th>
            ${annual.map((row) => `<th scope="col">${escapeHtml(String(row.year))}</th>`).join("")}
          </tr>
        </thead>
        <tbody>
          ${annualRows.map(([label, key, formatter]) => `
            <tr>
              <th scope="row">${escapeHtml(label)}</th>
              ${annual.map((row) => {
                const value = row[key];
                const missing = value === null || value === undefined || !Number.isFinite(Number(value));
                return `<td class="${missing ? "is-missing" : ""}">${missing ? "—" : formatter(Number(value))}</td>`;
              }).join("")}
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  ` : `<div class="annual-matrix-empty">연도별 DART 재무 이력이 부족합니다.</div>`;

  container.innerHTML = `
    <div class="summary-hero">
      <div class="summary-period">${escapeHtml(periodLabel)} · ${escapeHtml(observationLabel)}</div>
      ${annualMatrix}
      <div class="summary-market-strip">
        <div><span>시가총액</span><strong>${formatMarketCap(stock.market_cap_krw_100m)}</strong></div>
        <div><span>자동 추정 N</span><strong>${stock.valuationEligible ? formatYears(stock.estimatedNBase) : "—"}</strong></div>
      </div>
    </div>

    <div class="summary-grid">
      ${summaryCard("최신 ROE", formatPercent(stock.roe, 1), `${escapeHtml(valuationPeriodLabel(stock))} · ${escapeHtml(valuationQualityLabel(stock))}`)}
      ${summaryCard("보수 ROIC", formatPercent(latest.screening_roic_pct, 1), `${period.end_year || "기간 미확인"} 연간 · 현금 미차감 · 평균 투하자본 · 장기 평균 ${formatPercent(averages.screening_roic_pct, 1)}`)}
      ${summaryCard("ROCE", formatPercent(latest.roce_pct, 1), `${period.end_year || "기간 미확인"} 연간 · 장기 평균 ${formatPercent(averages.roce_pct, 1)}`)}
      ${summaryCard("영업이익률", formatPercent(latest.operating_margin_pct, 1), `${period.end_year || "기간 미확인"} 연간 · 장기 평균 ${formatPercent(averages.operating_margin_pct, 1)}`)}
      ${summaryCard("매출 CAGR", formatPercent(cagr.revenue_pct, 1), periodLabel)}
      ${summaryCard("영업이익 CAGR", formatPercent(cagr.operating_income_pct, 1), periodLabel)}
      ${summaryCard("순이익 CAGR", formatPercent(cagr.net_income_pct, 1), periodLabel)}
      ${summaryCard("EPS CAGR", formatPercent(cagr.eps_pct, 1), epsGrowthLabel)}
      ${summaryCard("최신 실적 PER / PBR", `${formatNumber(stock.per, 2)}× / ${formatNumber(stock.pbr, 2)}×`, `${escapeHtml(valuationPeriodLabel(stock))} · 시세 ${escapeHtml(valuationPriceDate())} · 현재 주식수 기준`)}
      ${summaryCard("장기 EPS PEG", formatNumber(valuation.peg_eps_cagr_long_term, 2), `현재 PER ÷ 보정 EPS CAGR`)}
      ${summaryCard("피터 린치식 PEG", formatNumber(valuation.lynch_peg_eps_cagr_long_term_plus_dividend, 2), `EPS 성장 + 배당 ${formatPercent(valuation.dividend_yield_pct, 1)}`)}
      ${summaryCard("이익 / 리스 차감 FCF 수익률", `${formatPercent(valuation.earnings_yield_pct, 1)} / ${formatPercent(buffettValuation.fcf_yield_pct, 1)}`, fcfBasisLabel)}
      ${summaryCard("부채 / 자본", formatPercent(latest.debt_to_equity_pct, 1), "DART 최신 사업연도")}
      ${summaryCard("버핏 스타일 / 퀄리티", `${screenStatusLabel(stock.investmentScreen?.buffett?.watchlist_status)} / ${screenStatusLabel(stock.investmentScreen?.quality?.status)}`, stock.investmentScreen?.quality?.selected_for_basket ? "퀄리티 바스켓 포함" : "현재 판정")}
    </div>
    <div class="summary-method-note">
      연도별 PBR = 네이버 연말 종가 ÷ DART 해당 연도 지배주주 BPS · ROCE = 영업이익 ÷ (총자산 − 유동부채) · CAGR은 양수인 시작·종료값만 산출 · 주식분할 구간의 EPS 성장률은 지배주주 순이익 CAGR로 보정
    </div>
  `;
}

function renderDurationPanel(stock) {
  const container = document.getElementById("duration-panel");

  if (!stock) {
    container.innerHTML = "<div class='empty-state'>선택 종목이 없습니다.</div>";
    return;
  }

  if (!stock.valuationEligible) {
    container.innerHTML = `<div class="empty-state">지속기간 산출 제외: ${escapeHtml(valuationQualityLabel(stock))}</div>`;
    return;
  }

  container.innerHTML = `
    <div class="calc-grid">
      <div class="calc-item">
        <div class="label">기준 가정 · 예상 N</div>
        <div class="value">${formatYears(stock.durationBase)}</div>
        <div class="table-subtext">${stock.scenarioMode === "preview" ? "임시 비교" : "자동 추정"} · 예상 ROE ${formatPercent(stock.assumedRoeBase, 2)}</div>
      </div>
      <div class="calc-item">
        <div class="label">연 ${formatPercent(stock.scenarios.base.params.discountRate, 1)}에 필요한 N</div>
        <div class="value">${requiredDurationLabel(stock.scenarios.base)}</div>
        <div class="table-subtext">${durationExplanation(stock.scenarios.base.durationStatus)}</div>
      </div>
      <div class="calc-item">
        <div class="label">예상 N − 필요 N</div>
        <div class="value ${metricClass(stock.durationGapBase)}">${formatDurationGap(stock.durationGapBase)}</div>
      </div>
      <div class="calc-item">
        <div class="label">자동 추정 지속기간 N</div>
        <div class="value">${formatYears(stock.estimatedNBase)}</div>
      </div>
      <div class="calc-item">
        <div class="label">참고 · 시장 내재 N (실적 기준)</div>
        <div class="value">${formatMarketImpliedN(stock)}</div>
        <div class="table-subtext">${escapeHtml(marketImpliedNDescription(stock))}</div>
      </div>
      <div class="calc-item">
        <div class="label">${stock.nModel.engine === "empirical_persistence" ? "지속기간 N 신뢰도" : "임시 N 점수"}</div>
        <div class="value">
          ${stock.nModel.engine === "empirical_persistence"
            ? `${escapeHtml(stock.nModel.confidence?.label || "low")} · ${formatNumber(stock.estimatedNScore, 1)}/100`
            : `${formatNumber(stock.estimatedNScore, 1)}점`}
        </div>
      </div>
      <div class="calc-item">
        <div class="label">지속기간 N 보정치</div>
        <div class="value">${formatSignedYears(state.durationOffset)}</div>
      </div>
      <div class="calc-item">
        <div class="label">ROE 평균 / 변동성</div>
        <div class="value">
          ${formatPercent(stock.nModel.avgRoe, 1)} /
          ${formatNumber(stock.nModel.roeStd, 1)}
        </div>
      </div>
      <div class="calc-item">
        <div class="label">고ROE 유지연수</div>
        <div class="value">${stock.nModel.highRoeYears}년</div>
      </div>
      <div class="calc-item">
        <div class="label">지속기간 산출 방식</div>
        <div class="value">${nEstimateMethodLabel(stock.nModel)}</div>
      </div>
    </div>
    <div class="calc-note">
      N 산출 이력: ${escapeHtml(nEstimatePeriodLabel(stock))}. 시장 내재 N 입력: ${escapeHtml(valuationPeriodLabel(stock))}와 최신 자본 기준 PBR.<br>
      ${stock.nModel.engine === "empirical_persistence"
        ? `업종별 4년 ROE 자기상관, 고ROE 생존기간과 기업별 변동성·재투자율·GP/A 수정자를 결합한 향후 고ROE 지속기간입니다. 산출 상태는 ${nEstimateMethodLabel(stock.nModel)}입니다.`
        : "아직 실증 지속기간 데이터가 없는 종목이므로 기존 임시 점수표를 자동 초깃값으로 사용합니다."}
      필요 N은 기준 시나리오의 예상 ROE와 비교용 요구수익률을 사용합니다. 실적 기준 시장 내재 N은 현재 PBR과 실적 ROE를 할인율 10%로 역산합니다.
      필요 N = ln(PBR) ÷ ln[(1 + ROE) ÷ (1 + 요구수익률)]입니다. 두 수익률이 가까우면 작은 차이로도 기간이 크게 달라집니다.
      ROE가 요구수익률보다 낮을 때 양의 N은 할인한 장부가치가 현재가까지 줄어드는 기간입니다. 양의 기간으로 설명할 수 없으면 그 이유를 표시합니다.
      적정가와 장기 추정 수익률에는 시나리오별 N을 적용합니다. 자동 추정 N은 과거 고ROE 지속성을 바탕으로 한 비교용 기간이며, 적자 지속기간이나 흑자 전환 시점을 예측하지 않습니다.
    </div>
  `;
}

function renderFairValuePanel(stock) {
  const container = document.getElementById("fair-value-panel");
  if (!stock?.valuationEligible) {
    container.innerHTML = stock
      ? `<div class="empty-state">가치평가 산출 제외 · ${escapeHtml(valuationQualityLabel(stock))}</div>`
      : "<div class='empty-state'>선택 종목이 없습니다.</div>";
    return;
  }

  const { conservative, base, optimistic } = stock.scenarios;
  const unordered = [conservative, base, optimistic].every(s => Number.isFinite(s.fairPrice))
    && (conservative.fairPrice > base.fairPrice || base.fairPrice > optimistic.fairPrice);
  const previous = state.previousScenarios.get(stock.code);
  container.innerHTML = `
    <div class="valuation-scenario-status">
      <span class="status-badge">${stock.scenarioMode === "preview" ? "임시 비교" : "자동 추정"}</span>
      <span>기준 시나리오 · 예상 ROE ${formatPercent(base.params.assumedRoe, 2)} · 지속기간 ${formatYears(base.params.durationYears)}</span>
      <button class="ghost-button" type="button" data-compare-top>상단에서 가정 비교 ↑</button>
    </div>
    <div class="calc-grid">
      <div class="calc-item"><div class="label">기준 적정가 / 현재가</div><div class="value">${formatPrice(base.fairPrice)} / ${formatPrice(stock.current_price)}</div></div>
      <div class="calc-item"><div class="label">기준 괴리율</div><div class="value">${formatSignedPercent(base.gapRate, 2)}</div></div>
      <div class="calc-item"><div class="label">적정가 범위</div><div class="value">${formatRange(stock.fairPriceLow, stock.fairPriceHigh, formatPrice)}</div></div>
      <div class="calc-item"><div class="label">괴리율 범위</div><div class="value">${formatRange(stock.gapRateLow, stock.gapRateHigh, formatPercent)}</div></div>
    </div>
    ${unordered ? '<p class="valuation-scenario-warning">보수·기준·낙관 순서와 적정가 순서가 다릅니다. ROE가 요구수익률보다 낮으면 N이 길수록 가치가 낮아질 수 있습니다.</p>' : ""}
    <div class="calc-note">
      적정가 = BPS × [(1 + ROE) / (1 + 요구수익률)]<sup>N</sup>. 요구수익률 ${formatPercent(base.params.discountRate, 1)}, BPS ${formatPrice(stock.bps)} 기준입니다.<br>
      괴리율은 현재가 대비 적정가의 차이입니다. 범위는 세 가정의 최솟값과 최댓값이며 미래 가격이나 손실 한도를 보장하지 않습니다.<br>
      실적 기준 시장 내재 N ${formatMarketImpliedN(stock)} (${escapeHtml(marketImpliedNDescription(stock))})은 참고용입니다.
      이익 전액 유보와 N년 후 장부가치 회수를 가정하므로 배당과 자산가치 훼손은 별도로 확인하세요.
    </div>
    ${previous ? `<details class="screen-method"><summary>이 브라우저에 남아 있는 이전 가정과 메모</summary>
      ${VALUATION_SCENARIOS.map(([key, label]) => {
        const past = previous[key];
        return `<p class="section-description"><b>${label}</b> · ROE ${formatPercent(past.assumedRoe, 2)} · N ${formatYears(past.durationYears)}
          <br>판단 근거 · ${escapeHtml(past.rationale || "—")}<br>재검토 조건 · ${escapeHtml(past.reviewTrigger || "—")}</p>`;
      }).join("")}</details>` : ""}
  `;
  container.querySelector?.("[data-compare-top]")?.addEventListener("click", () => {
    document.getElementById("valuation-overview-title").scrollIntoView({ behavior: "smooth", block: "center" });
    document.querySelector("#valuation-overview-inputs input")?.focus({ preventScroll: true });
  });
}

function renderPositionRiskResults(stock) {
  const inputs = positionRiskInputs(stock);
  const risk = calculatePositionRisk(inputs);
  const result = document.getElementById("position-risk-results");
  const value = number => number === null ? "입력 대기" : formatPercent(number, 1);
  const feedback = risk.budgetExceeded === true
    ? "입력한 비중의 실패 시 손실이 계좌 손실예산을 초과합니다."
    : risk.budgetExceeded === false ? "입력한 실패 시나리오에서 계좌 손실예산 이내입니다."
    : "실패손실률은 0% 초과 100% 이하, 계좌 손실예산과 비중은 0~100%로 입력하세요.";
  result.innerHTML = `
    <div class="calc-grid">
      <div class="calc-item"><div class="label">손실예산 기준 비중 상한</div><div class="value">${value(risk.maxWeightPct)}</div><div class="table-subtext">계좌 손실예산 ÷ 실패손실률 · 최대 100%</div></div>
      <div class="calc-item"><div class="label">입력한 비중의 계좌 손실</div><div class="value ${risk.budgetExceeded ? "negative" : ""}">${value(risk.portfolioLossPct)}</div><div class="table-subtext">종목 비중 × 실패손실률</div></div>
    </div>
    <p class="risk-feedback ${risk.budgetExceeded ? "is-over-budget" : ""}">${feedback}</p>
    ${risk.failureLossPct === null ? "" : `<div class="risk-examples" aria-label="비중별 계좌 손실 예시">${[1, 3, 5, 10].map(weight => `<div><span>비중 ${weight}%</span><strong>계좌 손실 ${formatPercent(weight * risk.failureLossPct / 100, 2)}</strong></div>`).join("")}</div>`}
  `;
  const kelly = calculateBinaryKelly(inputs);
  document.getElementById("kelly-reference-results").innerHTML = kelly === null
    ? '<p class="risk-feedback">동일한 평가기간 T, 상승 시 누적수익률, 위 실패손실률, 승률을 모두 입력하면 참고값을 표시합니다. 승률은 0% 초과 100% 미만이어야 합니다.</p>'
    : `<div class="scenario-grid">
        <div class="calc-item"><div class="label">풀 켈리 참고</div><div class="value">${formatPercent(kelly.fullWeightPct, 1)}</div></div>
        <div class="calc-item"><div class="label">1/2 켈리 참고</div><div class="value">${formatPercent(kelly.halfWeightPct, 1)}</div></div>
        <div class="calc-item"><div class="label">1/4 켈리 참고</div><div class="value">${formatPercent(kelly.quarterWeightPct, 1)}</div></div>
      </div><p class="risk-feedback">입력한 ${formatNumber(kelly.horizonYears, 2)}년의 두 결과가 반복된다는 가정입니다. 현금 수익률은 0%이며 각 참고 비중은 0~100%로 제한합니다.${kelly.capped ? " 차입 제한 전 풀 켈리 이론값은 100%를 초과합니다." : ""} 손실예산 상한과 함께 확인하세요.</p>`;
}

function renderPositionRiskPanel(stock) {
  const container = document.getElementById("position-risk-panel");
  if (!stock) {
    container.innerHTML = "<div class='empty-state'>선택 종목이 없습니다.</div>";
    return;
  }
  if (!stock.valuationEligible) {
    container.innerHTML = `<div class="empty-state">수익률·비중 분석 산출 제외: ${escapeHtml(valuationQualityLabel(stock))}</div>`;
    return;
  }
  const inputs = positionRiskInputs(stock);
  const input = (field, label, min, max, step, placeholder) => `
    <label for="position-${field}"><span>${label}</span>
      <input id="position-${field}" data-position-risk-field="${field}" type="number" min="${min}" ${max === null ? "" : `max="${max}"`} step="${step}" placeholder="${placeholder}" value="${escapeHtml(inputs[field] ?? "")}">
    </label>`;
  container.innerHTML = `
    <div class="scenario-grid">
      ${[["보수적", stock.scenarios.conservative], ["기준", stock.scenarios.base], ["낙관적", stock.scenarios.optimistic]].map(([label, scenario]) => `<div class="calc-item"><div class="label">${label} 장기 추정 수익률</div><div class="value ${metricClass(scenario.expectedAnnualReturn)}">${formatPercent(scenario.expectedAnnualReturn, 1)}</div><div class="table-subtext">ROE ${formatPercent(scenario.params.assumedRoe, 1)} · 시나리오 N ${formatYears(scenario.params.durationYears)}</div></div>`).join("")}
    </div>
    <div class="calc-note">장기 추정 수익률은 현재 PBR과 각 시나리오의 ROE·자체 N으로 역산한 연환산 값입니다. 이익 전액 유보, 같은 ROE 유지, N년 뒤 PBR 1배를 가정합니다.</div>
    <section class="risk-section" aria-labelledby="position-risk-heading">
      <h4 id="position-risk-heading">실패했을 때 감당할 수 있는 비중</h4>
      <p class="risk-feedback">실패손실률은 보수적 적정가의 괴리율과 별도로 판단하세요. 입력한 손실이 커지면 계좌 손실도 커지므로 비중 상한은 보장된 최대손실이나 권장 비중이 아닙니다.</p>
      <div class="inline-controls risk-controls">
        ${input("failureLossPct", "실패 시 종목 손실률 (%)", 0.1, 100, 0.1, "직접 입력")}
        ${input("lossBudgetPct", "허용할 계좌 손실 (%)", 0, 100, 0.1, "직접 입력")}
        ${input("positionWeightPct", "검토 중인 종목 비중 (%)", 0, 100, 0.1, "직접 입력")}
      </div>
      <div id="position-risk-results" aria-live="polite"></div>
      <p class="risk-feedback">같은 업종·사업에 노출된 종목들의 동시 손실은 별도로 합산해서 살펴보세요. 입력은 이 브라우저에서 종목별로 유지됩니다.</p>
    </section>
    <details class="screen-method risk-section">
      <summary>확률과 동일기간 손익을 입력해 켈리 참고값 보기</summary>
      <p class="risk-feedback">N은 ROE의 지속기간이고 T는 투자 결과를 평가할 기간입니다. 아래 상승수익률과 위 실패손실률은 같은 T년의 배당 포함 누적수익·손실로 입력하세요. 오늘의 적정가 괴리율을 미래 수익률로 자동 대입하지 않습니다.</p>
      <div class="inline-controls risk-controls">
        ${input("horizonYears", "동일 평가기간 T (년)", 0.25, 50, 0.25, "직접 입력")}
        ${input("upsidePct", "상승 시 누적수익률 (%)", 0.1, null, 0.1, "직접 입력")}
        ${input("winProbabilityPct", "상승 시나리오 확률 (%)", 0.1, 99.9, 0.1, "직접 입력")}
      </div>
      <div id="kelly-reference-results" aria-live="polite"></div>
      <p class="risk-feedback">N 신뢰도 점수는 승률로 사용하지 않습니다. 켈리 참고값은 p ÷ 손실률 − (1−p) ÷ 상승수익률로 계산하며, 입력 확률과 두 결과에 조건부인 복리 성장 기준입니다.</p>
    </details>
  `;
  renderPositionRiskResults(stock);
  container.querySelectorAll("[data-position-risk-field]").forEach(element => {
    element.addEventListener("input", () => {
      savePositionRiskInput(stock.code, element.dataset.positionRiskField, element.value);
      renderPositionRiskResults(stock);
    });
  });
}

let screenRequest;
async function renderScreens() {
  if (state.valuationLoading) return;
  if (!state.investmentScreensPayload) {
    screenRequest ??= dashboardJson(INVESTMENT_SCREENS_URL);
    try {
      state.investmentScreensPayload = await screenRequest;
      state.investmentScreenByCode = buildInvestmentScreenMap(state.investmentScreensPayload);
    } catch {
      screenRequest = null;
      for (const id of ["priority-candidates-body", "quality-candidates-body"]) {
        document.getElementById(id).innerHTML = '<tr><td colspan="12">자료를 불러오지 못했습니다. 탭을 다시 열어 주세요.</td></tr>';
      }
      return;
    }
  }
  if (state.activeWorkspace !== "screens") return;
  const stocks = getFilteredStocks(state.valuationStocks);
  renderPriorityCandidates(stocks);
  renderQualityCandidates(stocks);
}

const detailRequests = new Map();
let selectionRevision = 0;

async function renderStockFinancials(stock, revision) {
  const ticker = stock.valuationMetrics?.financial_ticker || stock.code;
  const shard = ticker.slice(-3, -1);
  if (state.dashboardVersion && !stock.detailsLoaded) {
    const panels = ["market-expectations-panel", "selected-stock-summary"].map(id => document.getElementById(id));
    for (const panel of panels) panel.textContent = "재무 이력을 불러오는 중입니다.";
    if (!detailRequests.has(shard)) {
      detailRequests.set(shard, viewJson(state.dashboardVersion, shard));
    }
    try {
      const data = await detailRequests.get(shard);
      if (revision !== selectionRevision) return;
      Object.assign(state.valuationHistory, data.companies);
      for (const [code, screen] of Object.entries(data.results)) state.investmentScreenByCode.set(code, screen);
      for (const [code, metrics] of Object.entries(data.metrics)) {
        const raw = state.rawStockByCode.get(code);
        if (!raw) continue;
        // Keep browser-side checks for expired reporting periods.
        raw.valuationMetrics = { ...metrics, ...raw.valuationMetrics, financials: metrics.financials };
        raw.detailsLoaded = true;
      }
      stock = enrichStock(state.rawStockByCode.get(stock.code));
    } catch {
      detailRequests.delete(shard);
      if (revision !== selectionRevision) return;
      for (const panel of panels) panel.textContent = "재무 이력을 불러오지 못했습니다. 페이지를 새로고침해 주세요.";
      return;
    }
  }
  renderMarketExpectations(comparisonStock(stock) || stock);
  renderSelectedSummary(stock);
}

function renderDashboard() {
  if (state.activeWorkspace === "priority") return renderWatchlist();
  if (state.activeWorkspace === "screens") return renderScreens();
  if (state.activeWorkspace !== "valuation" || !state.rawStocks.length) return;
  if (state.valuationDirty) {
    const rows = getValuationRows();
    if (!state.rawStockByCode.has(state.selectedCode)) {
      state.selectedCode = rows[0]?.code || state.rawStocks[0].code;
    }
    renderTable(rows);
    state.valuationDirty = false;
  } else {
    for (const row of document.querySelectorAll("#roe-table-body tr[data-code]")) {
      row.classList.toggle("is-selected", row.dataset.code === state.selectedCode);
    }
  }
  const selectedRawStock = state.rawStockByCode.get(state.selectedCode);
  const revision = ++selectionRevision;
  const workbench = document.getElementById("selected-stock-workbench");
  workbench.classList.toggle("waiting-for-valuation", state.valuationLoading);
  if (state.valuationLoading) {
    renderQuoteHeader(selectedRawStock);
    return;
  }
  const selectedStock = selectedRawStock ? enrichStock(selectedRawStock) : null;
  loadWorkspaceData("valuation");
  renderValuationOverview(selectedStock);
  const detail = comparisonStock(selectedStock) || selectedStock;
  renderBrokerReports();
  renderMarketHistory(detail);
  renderDurationPanel(detail);
  renderFairValuePanel(detail);
  renderPositionRiskPanel(detail);
  if (selectedStock) renderStockFinancials(selectedStock, revision);
}

function syncControlLabels() {
  document.getElementById("discount-value").textContent = `${formatNumber(state.discountRate, 1)}%`;
  document.getElementById("duration-value").textContent = formatSignedYears(state.durationOffset);
}

function bindControls() {
  const thresholdSelect = document.getElementById("roe-threshold-select");
  const roaThresholdSelect = document.getElementById("roa-threshold-select");
  const financialRoaExemptInput = document.getElementById("financial-roa-exempt-input");
  const discountRange = document.getElementById("discount-range");
  const durationRange = document.getElementById("duration-range");
  const roeAdjustmentInput = document.getElementById("assumed-roe-input");

  thresholdSelect.value = String(state.threshold);
  roaThresholdSelect.value = String(state.minRoa);
  financialRoaExemptInput.checked = state.exemptFinancialRoa;
  discountRange.value = String(state.discountRate);
  durationRange.value = String(state.durationOffset);
  roeAdjustmentInput.value = String(state.roeAdjustment);
  syncControlLabels();

  for (const control of [thresholdSelect, roaThresholdSelect, financialRoaExemptInput]) {
    control.addEventListener("change", () => {
      state.threshold = Number(thresholdSelect.value);
      state.minRoa = Number(roaThresholdSelect.value);
      state.exemptFinancialRoa = financialRoaExemptInput.checked;
      document.getElementById("valuation-scope").value = state.valuationScope = "screened";
      refreshValuationTable();
    });
  }

  let searchFrame;
  for (const [id, key] of [
    ["valuation-market", "valuationMarket"], ["valuation-scope", "valuationScope"],
    ["valuation-condition", "valuationCondition"], ["valuation-search", "valuationSearch"]
  ]) {
    const control = document.getElementById(id);
    if (key === "valuationSearch") state[key] = control.value;
    else control.value = state[key];
    control.addEventListener(control.type === "search" ? "input" : "change", () => {
      state[key] = control.value;
      cancelAnimationFrame(searchFrame);
      if (key === "valuationSearch") searchFrame = requestAnimationFrame(() => refreshValuationTable());
      else refreshValuationTable();
    });
  }
  document.getElementById("valuation-prev").addEventListener("click", () => refreshValuationTable(state.valuationPage - 1));
  document.getElementById("valuation-next").addEventListener("click", () => refreshValuationTable(state.valuationPage + 1));
  document.getElementById("valuation-page").addEventListener("change", event => refreshValuationTable(Number(event.target.value)));

  discountRange.addEventListener("input", (event) => {
    state.discountRate = Number(event.target.value);
    if (state.valuationPreview) state.valuationPreview.rate = state.discountRate;
    syncControlLabels();
    prepareValuationStocks();
    renderDashboard();
  });

  durationRange.addEventListener("input", (event) => {
    state.durationOffset = Number(event.target.value);
    syncControlLabels();
    prepareValuationStocks();
    renderDashboard();
  });

  roeAdjustmentInput.addEventListener("input", (event) => {
    state.roeAdjustment = Number(event.target.value);
    prepareValuationStocks();
    renderDashboard();
  });
}

function bindTableSortHeaders() {
  Array.from(document.querySelectorAll("th[data-sort-key]")).forEach((th) => {
    th.tabIndex = 0;
    th.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        th.click();
      }
    });
    th.addEventListener("click", () => {
      const { sortKey } = th.dataset;
      if (state.sortKey === sortKey) {
        state.sortDirection = state.sortDirection === "desc" ? "asc" : "desc";
      } else {
        state.sortKey = sortKey;
        state.sortDirection = sortKey === "name" ? "asc" : "desc";
      }
      refreshValuationTable();
    });
  });
}

function renderError(message) {
  renderWatchlist();
  document.getElementById("priority-candidates-body").innerHTML = `<tr><td colspan="12" class="empty-state">${message}</td></tr>`;
  document.getElementById("quality-candidates-body").innerHTML = `<tr><td colspan="11" class="empty-state">${message}</td></tr>`;
  document.getElementById("roe-table-body").innerHTML = `<tr><td colspan="20" class="empty-state">${message}</td></tr>`;
  document.getElementById("selected-stock-summary").innerHTML = `<div class="empty-state">${message}</div>`;
  document.getElementById("duration-panel").innerHTML = `<div class="empty-state">${message}</div>`;
  document.getElementById("fair-value-panel").innerHTML = `<div class="empty-state">${message}</div>`;
  document.getElementById("position-risk-panel").innerHTML = `<div class="empty-state">${message}</div>`;
}

function buildDartMajorMap(payload) {
  const map = new Map();
  const rows = payload?.stocks || [];

  rows.forEach((row) => {
    if (row?.code) {
      map.set(row.code, row);
    }
  });

  return map;
}

function buildFinancialNMap(payload) {
  const map = new Map();
  const estimates = payload?.estimates || {};

  Object.entries(estimates).forEach(([code, estimate]) => {
    if (code && estimate) {
      map.set(code, estimate);
    }
  });

  return map;
}

function buildInvestmentScreenMap(payload) {
  const map = new Map();
  const results = payload?.results || {};

  Object.entries(results).forEach(([code, result]) => {
    if (code && result) {
      map.set(code, result);
    }
  });

  return map;
}

async function dashboardJson(url, cache = "no-cache") {
  const response = await fetch(url, { cache });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response.json();
}

function viewJson(version, name) {
  return dashboardJson(`${DASHBOARD_URL}/${version}/${name}.json`, "force-cache");
}

async function loadQuotes() {
  try {
    const { version, columns, rows, crawled_at_utc } = await dashboardJson(`${DASHBOARD_URL}/quotes.json`);
    if (!version || !rows?.length || !columns?.length) throw new Error("Missing quote index");
    const stocks = rows.map(row => {
      const stock = {};
      columns.forEach((key, i) => { stock[key] = row[i]; });
      return stock;
    });
    return { stocks, version, crawled_at_utc };
  } catch {
    // A local checkout or an older deployment may only have the raw sources.
    return dashboardJson(MARKET_DATA_URL);
  }
}

async function loadValuationInputs(version) {
  if (version) {
    try {
      const data = await viewJson(version, "valuation");
      if (!data?.valuation?.metrics) throw new Error("Missing valuation inputs");
      state.dashboardVersion = version;
      for (const [code, [start_year, end_year, roic_pct, revenue_pct]] of Object.entries(data.watch)) {
        state.investmentScreenByCode.set(code, { long_term_financials: {
          period: { start_year, end_year }, latest: { roic_pct }, cagr: { revenue_pct }
        } });
      }
      return data;
    } catch (error) {
      state.dashboardVersion = null;
      console.warn("Using original valuation files", error);
    }
  }
  const [valuation, financialN, holders, history, screens] = await Promise.all([
    dashboardJson(VALUATION_METRICS_URL),
    dashboardJson(FINANCIAL_N_URL).catch(() => ({})),
    dashboardJson(DART_MAJOR_URL).catch(() => ({})),
    dashboardJson(VALUATION_HISTORY_URL).catch(() => ({})),
    dashboardJson(INVESTMENT_SCREENS_URL).catch(() => ({}))
  ]);
  state.valuationHistory = history.companies || {};
  state.investmentScreenByCode = buildInvestmentScreenMap(screens);
  state.investmentScreensPayload = screens;
  return { valuation, financialN, holders };
}

async function loadStocks() {
  state.valuationLoading = true;
  bindControls();
  bindPrioritySortHeaders();
  bindTableSortHeaders();
  try {
    const market = await loadQuotes();
    const inputs = loadValuationInputs(market.version);
    state.marketDataUpdatedAt = market.crawled_at_utc || null;
    updateLastUpdated(state.marketDataUpdatedAt);
    state.rawStocks = market.stocks;
    state.rawStockByCode = new Map(market.stocks.map(stock => [stock.code, stock]));
    state.valuationStocks = market.stocks;
    state.valuationDirty = true;
    updateStockSuggestions();
    renderDashboard();
    if (state.pendingSearch) openStockSearch(state.pendingSearch);

    const { valuation, financialN, holders } = await inputs;
    state.valuationMetricsPayload = valuation;
    state.dartMajorByCode = buildDartMajorMap(holders);
    state.financialNByCode = buildFinancialNMap(financialN);
    state.financialNPeriod = financialN.source_panel?.period || null;

    // Keep the quote list searchable between batches. Publish only complete rows.
    const periods = new Map();
    const stocks = [], rows = [];
    const adjustments = [state.discountRate, state.durationOffset, state.roeAdjustment];
    let sliceStart = Date.now();
    for (const quote of market.stocks) {
      const stock = applyValuationMetrics(quote, valuation, periods);
      stocks.push(stock);
      rows.push(valuationRow(stock));
      if (rows.length % 64 === 0 && Date.now() - sliceStart >= 12) {
        await new Promise(resolve => setTimeout(resolve, 0));
        sliceStart = Date.now();
      }
    }
    state.rawStocks = stocks;
    state.rawStockByCode = new Map(stocks.map(stock => [stock.code, stock]));
    state.valuationStocks = rows;
    state.valuationLoading = false;
    if (adjustments[0] !== state.discountRate || adjustments[1] !== state.durationOffset || adjustments[2] !== state.roeAdjustment) {
      prepareValuationStocks();
    }
    state.valuationDirty = true;
    renderDashboard();
  } catch (error) {
    if (state.rawStocks.length) {
      state.valuationError = "재무 자료를 불러오지 못했습니다. 새로고침해 주세요.";
      document.getElementById("valuation-exclusion-summary").textContent = state.valuationError;
      document.querySelector(".workbench-loading").textContent = state.valuationError;
      state.valuationDirty = true;
      renderError(state.valuationError);
      renderDashboard();
    } else {
      state.valuationError = "시세를 불러오지 못했습니다. 페이지를 새로고침해 주세요.";
      document.getElementById("stock-search-status").textContent = state.valuationError;
      document.getElementById("roe-count-badge").textContent = "시세 없음";
      document.getElementById("table-summary-badge").textContent = state.valuationError;
      renderError(state.valuationError);
    }
    console.error(error);
  }
}

function formatKrwCompact(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return "N/A";
  }
  const absolute = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (absolute >= 1_0000_0000_0000) {
    return `${sign}${formatNumber(absolute / 1_0000_0000_0000, 2)}조원`;
  }
  if (absolute >= 1_0000_0000) {
    return `${sign}${formatNumber(absolute / 1_0000_0000, 1)}억원`;
  }
  if (absolute >= 1_0000) {
    return `${sign}${formatNumber(absolute / 1_0000, 1)}만원`;
  }
  return `${formatInteger(amount)}원`;
}

function formatUsdCompact(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return "N/A";
  }
  if (Math.abs(amount) >= 1e12) {
    return `$${formatNumber(amount / 1e12, 2)}T`;
  }
  if (Math.abs(amount) >= 1e9) {
    return `$${formatNumber(amount / 1e9, 2)}B`;
  }
  if (Math.abs(amount) >= 1e6) {
    return `$${formatNumber(amount / 1e6, 1)}M`;
  }
  return `$${formatNumber(amount, 0)}`;
}

function metricTone(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number === 0) {
    return "";
  }
  return number > 0 ? "money-positive" : "money-negative";
}

function kpiCard(label, value, note = "") {
  return `
    <div class="kpi-card">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      ${note ? `<small>${escapeHtml(note)}</small>` : ""}
    </div>
  `;
}

function emptyFeature(message) {
  return `<div class="empty-state">${escapeHtml(message)}</div>`;
}

async function fetchOptionalJson(url, fallback = {}) {
  try {
    const response = await fetch(`${url}?v=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.warn(`Optional data unavailable: ${url}`, error);
    return { ...fallback, _unavailable: true, _url: url };
  }
}

function setWorkspaceLoading(name, loading) {
  const view = document.querySelector(`[data-workspace-view="${name}"]`);
  if (!view) {
    return;
  }
  view.classList.toggle("is-loading", loading);
}

async function loadWorkspaceData(name, force = false) {
  if (["priority", "screens"].includes(name)) {
    return;
  }
  if ((!force && state.loadedWorkspaces.has(name)) || state.loadingWorkspaces.has(name)) {
    return;
  }
  state.loadingWorkspaces.add(name);
  setWorkspaceLoading(name, true);
  try {
    if (name === "market" || name === "portfolio") {
      if (!state.marketMapData) await loadMarketMap();
    } else if (name === "valuation") {
      state.featureData.research = await fetchOptionalJson(NAVER_RESEARCH_URL);
      renderBrokerReports();
      if (!state.featureData.research.reports) return;
    } else if (name === "korea") {
      const [flow, short] = await Promise.all([
        fetchOptionalJson(KOREA_FLOW_URL, { markets: {} }),
        fetchOptionalJson(KOREA_SHORT_URL, { markets: {} })
      ]);
      state.featureData.koreaFlow = flow;
      state.featureData.koreaShort = short;
      renderKoreaWorkspace();
    } else if (name === "disclosures") {
      const [filings, events, insiders] = await Promise.all([
        fetchOptionalJson(DART_DISCLOSURES_URL, { filings: [], category_counts: {} }),
        fetchOptionalJson(DART_EVENTS_URL, {
          counts: {},
          dividends: [],
          contracts: [],
          buybacks: [],
          convertible_bonds: []
        }),
        fetchOptionalJson(DART_INSIDERS_URL, {
          rows: [],
          confirmed_purchases: [],
          purchase_candidates: []
        })
      ]);
      state.featureData.dartFilings = filings;
      state.featureData.dartEvents = events;
      state.featureData.dartInsiders = insiders;
      renderDisclosureWorkspace();
    } else if (name === "us") {
      const [market, interest, volume, finnhub] = await Promise.all([
        fetchOptionalJson(US_MARKET_URL, { stocks: [] }),
        fetchOptionalJson(US_SHORT_INTEREST_URL, { rows: [] }),
        fetchOptionalJson(US_SHORT_VOLUME_URL, { symbols: [] }),
        fetchOptionalJson(FINNHUB_URL, { stocks: {} })
      ]);
      state.featureData.usMarket = market;
      state.featureData.usShortInterest = interest;
      state.featureData.usShortVolume = volume;
      state.featureData.finnhub = finnhub;
      renderUsWorkspace();
    } else if (name === "intelligence") {
      const [news, briefing, sec, finnhub] = await Promise.all([
        loadTodayNews(),
        fetchOptionalJson(AI_BRIEFING_URL, {}),
        fetchOptionalJson(SEC_FILINGS_URL, { filings: {}, category_counts: {} }),
        fetchOptionalJson(FINNHUB_URL, { stocks: {} })
      ]);
      state.featureData.news = news;
      state.featureData.briefing = briefing;
      state.featureData.sec = sec;
      state.featureData.finnhub = finnhub;
      renderIntelligenceWorkspace();
    } else if (name === "data") {
      state.featureData.manifest = await fetchOptionalJson(DATA_MANIFEST_URL, { files: [] });
      renderDataWorkspace();
    }
    state.loadedWorkspaces.add(name);
  } finally {
    state.loadingWorkspaces.delete(name);
    setWorkspaceLoading(name, false);
  }
}

function switchWorkspace(name, updateHash = true) {
  const target = document.querySelector(`[data-workspace-view="${CSS.escape(name)}"]`);
  if (!target) {
    return;
  }
  state.activeWorkspace = name;
  document.getElementById("analysis-mode-link").hash = name;
  document.querySelectorAll("[data-workspace-view]").forEach((view) => {
    view.classList.toggle("is-active", view === target);
  });
  document.querySelectorAll("[data-workspace]").forEach((button) => {
    const selected = button.dataset.workspace === name;
    button.classList.toggle("is-active", selected);
    if (selected) {
      button.setAttribute("aria-current", "page");
    } else {
      button.removeAttribute("aria-current");
    }
  });
  if (updateHash) {
    history.replaceState(null, "", `#${name}`);
  }
  if (name !== "valuation") loadWorkspaceData(name);
  if (state.rawStocks.length) renderDashboard();
  if (name === "market") {
    requestAnimationFrame(renderMarketMap);
  }
  if (updateHash) {
    if (name === "valuation" && window.matchMedia("(max-width: 640px)").matches) {
      target.scrollIntoView({ block: "start" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    document.querySelector(`.workspace-tabs [data-workspace="${name}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
  }
}

function institutionNetValue(row) {
  const direct = Number(row?.["기관합계"]);
  if (Number.isFinite(direct)) {
    return direct;
  }
  return ["금융투자", "보험", "투신", "사모", "은행", "기타금융", "연기금"]
    .reduce((sum, key) => sum + (Number(row?.[key]) || 0), 0);
}

function investorHistoryValue(row, investor) {
  if (investor === "foreign") {
    return Number(row?.["외국인"] ?? row?.["외국인합계"]) || 0;
  }
  if (investor === "individual") {
    return Number(row?.["개인"]) || 0;
  }
  return institutionNetValue(row);
}

function renderMultiLineChart(container, history, series) {
  if (!container || !history.length) {
    if (container) {
      container.innerHTML = emptyFeature("표시할 시계열 데이터가 없습니다.");
    }
    return;
  }
  const width = 920;
  const height = 260;
  const padding = { left: 58, right: 20, top: 22, bottom: 32 };
  const values = series.flatMap((item) => history.map((row) => Number(item.value(row)) || 0));
  const maximum = Math.max(...values.map((value) => Math.abs(value)), 1);
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const x = (index) => padding.left + (history.length === 1 ? plotWidth / 2 : index / (history.length - 1) * plotWidth);
  const y = (value) => padding.top + plotHeight / 2 - (value / maximum) * (plotHeight / 2 - 8);
  const lines = series.map((item) => {
    const points = history.map((row, index) => `${x(index)},${y(item.value(row))}`).join(" ");
    return `<polyline points="${points}" fill="none" stroke="${item.color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></polyline>`;
  }).join("");
  const zeroY = y(0);
  const firstDate = formatCompactDate(history[0]?.date);
  const lastDate = formatCompactDate(history.at(-1)?.date);
  container.innerHTML = `
    <div class="chart-legend">
      ${series.map((item) => `<span><i class="legend-dot" style="background:${item.color}"></i>${escapeHtml(item.label)}</span>`).join("")}
    </div>
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img">
      <line x1="${padding.left}" x2="${width - padding.right}" y1="${zeroY}" y2="${zeroY}" stroke="rgba(71,55,40,.22)" stroke-dasharray="5 5"></line>
      <text x="${padding.left}" y="${height - 9}" fill="#6e655c" font-size="12">${escapeHtml(firstDate)}</text>
      <text x="${width - padding.right}" y="${height - 9}" text-anchor="end" fill="#6e655c" font-size="12">${escapeHtml(lastDate)}</text>
      <text x="${padding.left - 8}" y="${padding.top + 5}" text-anchor="end" fill="#6e655c" font-size="11">${escapeHtml(formatKrwCompact(maximum))}</text>
      <text x="${padding.left - 8}" y="${height - padding.bottom}" text-anchor="end" fill="#6e655c" font-size="11">${escapeHtml(formatKrwCompact(-maximum))}</text>
      ${lines}
    </svg>
  `;
}

function renderKoreaWorkspace() {
  const flow = state.featureData.koreaFlow || {};
  const short = state.featureData.koreaShort || {};
  const kpiNode = document.getElementById("korea-market-kpis");
  const latestKospi = (flow?.markets?.KOSPI?.daily_net_value || []).at(-1);
  const latestKosdaq = (flow?.markets?.KOSDAQ?.daily_net_value || []).at(-1);
  kpiNode.innerHTML = [
    kpiCard("수급 기준일", flow.trade_date || "연결 대기", "18시 이후 확정"),
    kpiCard("코스피 외국인", formatKrwCompact(investorHistoryValue(latestKospi, "foreign")), "순매수"),
    kpiCard("코스닥 외국인", formatKrwCompact(investorHistoryValue(latestKosdaq, "foreign")), "순매수"),
    kpiCard("공매도 기준일", short.transaction_date || "연결 대기", `잔고 ${short.balance_date || "-"}`)
  ].join("");
  renderFlowSummary();
  renderFlowTickerTable();
  renderKoreaShortTable();
}

function renderFlowSummary() {
  const market = state.featureData.koreaFlow?.markets?.[state.flowMarket] || {};
  const history = market.daily_net_value || [];
  const latest = history.at(-1);
  const container = document.getElementById("flow-summary-cards");
  container.innerHTML = [
    ["외국인", "foreign"],
    ["기관", "institution"],
    ["개인", "individual"]
  ].map(([label, key]) => {
    const value = investorHistoryValue(latest, key);
    return `<div class="kpi-card"><span>${label} 순매수</span><strong class="${metricTone(value)}">${escapeHtml(formatKrwCompact(value))}</strong><small>${escapeHtml(formatCompactDate(latest?.date))}</small></div>`;
  }).join("");
  renderMultiLineChart(document.getElementById("flow-chart"), history, [
    { label: "외국인", color: "#b85c38", value: (row) => investorHistoryValue(row, "foreign") },
    { label: "기관", color: "#0a7a5f", value: (row) => investorHistoryValue(row, "institution") },
    { label: "개인", color: "#4a73b8", value: (row) => investorHistoryValue(row, "individual") }
  ]);
}

function renderFlowTickerTable() {
  const market = state.featureData.koreaFlow?.markets?.[state.flowMarket] || {};
  const investor = state.flowInvestor;
  const query = state.flowSearch.trim().toLowerCase();
  let rows = [...(market.by_ticker || [])].filter((row) => {
    const text = `${row.ticker || ""} ${row.name || ""}`.toLowerCase();
    return !query || text.includes(query);
  });
  rows.sort((left, right) => {
    const a = Number(left?.[investor]?.net_value) || 0;
    const b = Number(right?.[investor]?.net_value) || 0;
    return state.flowDirection === "buy" ? b - a : a - b;
  });
  rows = rows.slice(0, 100);
  const body = document.getElementById("flow-ticker-body");
  if (!rows.length) {
    body.innerHTML = "<tr><td colspan='6' class='empty-state'>수급 데이터가 아직 없습니다.</td></tr>";
    return;
  }
  body.innerHTML = rows.map((row, index) => {
    const metric = row[investor] || {};
    return `
      <tr data-select-korea-code="${escapeHtml(row.ticker || "")}">
        <td>${index + 1}</td>
        <td><strong>${escapeHtml(row.name || row.ticker || "-")}</strong><div class="table-subtext">${escapeHtml(row.ticker || "")}</div></td>
        <td class="${metricTone(metric.net_value)}">${escapeHtml(formatKrwCompact(metric.net_value))}</td>
        <td class="${metricTone(metric.net_volume)}">${escapeHtml(formatInteger(metric.net_volume))}주</td>
        <td>${escapeHtml(formatKrwCompact(metric.buy_value))}</td>
        <td>${escapeHtml(formatKrwCompact(metric.sell_value))}</td>
      </tr>
    `;
  }).join("");
}

function renderKoreaShortTable() {
  const short = state.featureData.koreaShort || {};
  const market = short?.markets?.[state.shortMarket] || {};
  const query = state.shortSearch.trim().toLowerCase();
  const head = document.getElementById("short-table-head");
  const body = document.getElementById("short-table-body");
  document.getElementById("short-delay-note").textContent =
    `거래 ${short.transaction_date || "-"} · 잔고 ${short.balance_date || "-"} · 잔고는 거래소 공개 시차가 있습니다.`;
  if (state.shortMode === "balance") {
    head.innerHTML = "<tr><th>순위</th><th>종목</th><th>잔고 수량</th><th>잔고 금액</th><th>시가총액</th><th>잔고 비중</th></tr>";
    const rows = (market.balance_top50 || []).filter((row) =>
      !query || `${row.ticker || ""} ${row.name || ""}`.toLowerCase().includes(query)
    );
    body.innerHTML = rows.length ? rows.map((row, index) => `
      <tr data-select-korea-code="${escapeHtml(row.ticker || "")}">
        <td>${escapeHtml(row.rank ?? index + 1)}</td>
        <td><strong>${escapeHtml(row.name || row.ticker || "-")}</strong><div class="table-subtext">${escapeHtml(row.ticker || "")}</div></td>
        <td>${escapeHtml(formatInteger(row.short_balance))}주</td>
        <td>${escapeHtml(formatKrwCompact(row.short_balance_value))}</td>
        <td>${escapeHtml(formatKrwCompact(row.market_cap))}</td>
        <td class="money-negative">${escapeHtml(formatPercent(row.balance_ratio, 2))}</td>
      </tr>
    `).join("") : "<tr><td colspan='6' class='empty-state'>공매도 잔고 데이터가 아직 없습니다.</td></tr>";
  } else {
    head.innerHTML = "<tr><th>순위</th><th>종목</th><th>공매도 거래대금</th><th>총 거래대금</th><th>대금 비중</th><th>거래량 비중</th></tr>";
    const rows = [...(market.by_ticker || [])]
      .filter((row) => !query || `${row.ticker || ""} ${row.name || ""}`.toLowerCase().includes(query))
      .sort((a, b) => Number(b.value_ratio || 0) - Number(a.value_ratio || 0))
      .slice(0, 100);
    body.innerHTML = rows.length ? rows.map((row, index) => `
      <tr data-select-korea-code="${escapeHtml(row.ticker || "")}">
        <td>${index + 1}</td>
        <td><strong>${escapeHtml(row.name || row.ticker || "-")}</strong><div class="table-subtext">${escapeHtml(row.ticker || "")}</div></td>
        <td>${escapeHtml(formatKrwCompact(row.short_value))}</td>
        <td>${escapeHtml(formatKrwCompact(row.total_value))}</td>
        <td class="money-negative">${escapeHtml(formatPercent(row.value_ratio, 2))}</td>
        <td>${escapeHtml(formatPercent(row.volume_ratio, 2))}</td>
      </tr>
    `).join("") : "<tr><td colspan='6' class='empty-state'>공매도 거래 데이터가 아직 없습니다.</td></tr>";
  }
}

function eventImpact(row, type) {
  if (type === "dividends") {
    return Number(row.market_yield_common_pct || row.total_dividend_krw || 0);
  }
  if (type === "contracts") {
    return Number(row.sales_ratio_pct || row.contract_amount_krw || 0);
  }
  if (type === "convertible_bonds") {
    return Number(row.dilution_pct || row.amount_krw || 0);
  }
  return Number(row.amount_krw || row.shares || 0);
}

function eventMetrics(row, type) {
  if (type === "dividends") {
    return [
      ["주당 배당", row.dps_common_krw == null ? "N/A" : formatPrice(row.dps_common_krw)],
      ["시가배당률", formatPercent(row.market_yield_common_pct, 2)],
      ["배당 총액", formatKrwCompact(row.total_dividend_krw)],
      ["배당 기준일", row.record_date || "N/A"]
    ];
  }
  if (type === "contracts") {
    return [
      ["계약 금액", formatKrwCompact(row.contract_amount_krw)],
      ["매출 대비", formatPercent(row.sales_ratio_pct, 2)],
      ["계약 상대", row.counterparty || "N/A"],
      ["종료일", row.end_date || "N/A"]
    ];
  }
  if (type === "convertible_bonds") {
    return [
      ["발행 금액", formatKrwCompact(row.amount_krw)],
      ["희석률", formatPercent(row.dilution_pct, 2)],
      ["전환가", formatPrice(row.conversion_price_krw)],
      ["표면이자", formatPercent(row.coupon_pct, 2)]
    ];
  }
  return [
    ["예정 금액", formatKrwCompact(row.amount_krw)],
    ["예정 수량", row.shares == null ? "N/A" : `${formatInteger(row.shares)}주`],
    ["보유 비중", formatPercent(row.treasury_held_pct, 2)],
    ["방법", row.method || row.category || "N/A"]
  ];
}

function renderDisclosureWorkspace() {
  const events = state.featureData.dartEvents || {};
  const insiders = state.featureData.dartInsiders || {};
  const filings = state.featureData.dartFilings || {};
  const counts = events.counts || {};
  document.getElementById("disclosure-kpis").innerHTML = [
    kpiCard("자사주", `${counts.buybacks || 0}건`, "취득·처분·신탁"),
    kpiCard("배당·수주", `${(counts.dividends || 0) + (counts.contracts || 0)}건`, `배당 ${counts.dividends || 0} · 수주 ${counts.contracts || 0}`),
    kpiCard("CB", `${counts.convertible_bonds || 0}건`, "금액·전환가·희석률"),
    kpiCard("임원 매수", `${insiders.confirmed_purchase_count || 0}건`, `증가 후보 ${insiders.purchase_candidate_count || 0}`)
  ].join("");
  renderEventCards();
  renderInsiderTable();
  renderFilingFeed();
}

function renderEventCards() {
  const rows = [...(state.featureData.dartEvents?.[state.eventType] || [])];
  const query = state.eventSearch.trim().toLowerCase();
  const filtered = rows.filter((row) =>
    !query || `${row.ticker || ""} ${row.company || ""} ${row.report_name || ""}`.toLowerCase().includes(query)
  );
  filtered.sort((a, b) => state.eventSort === "date"
    ? String(b.file_date || "").localeCompare(String(a.file_date || ""))
    : eventImpact(b, state.eventType) - eventImpact(a, state.eventType));
  const container = document.getElementById("event-cards");
  if (!filtered.length) {
    container.innerHTML = emptyFeature("해당 유형의 상세 공시가 아직 없습니다.");
    return;
  }
  container.innerHTML = filtered.slice(0, 60).map((row) => `
    <article class="event-card">
      <div class="event-card-head">
        <div>
          <h3>${escapeHtml(row.company || row.ticker || "-")}</h3>
          <p>${escapeHtml(row.ticker || "")} · ${escapeHtml(row.file_date || "-")}</p>
        </div>
        <span class="status-chip ${state.eventType === "convertible_bonds" ? "is-warning" : "is-positive"}">${escapeHtml(state.eventType === "convertible_bonds" ? "희석" : state.eventType === "contracts" ? "수주" : state.eventType === "dividends" ? "배당" : row.category || "자사주")}</span>
      </div>
      <div class="event-metrics">
        ${eventMetrics(row, state.eventType).map(([label, value]) => `<div class="event-metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("")}
      </div>
      <div class="event-card-meta">
        <p>${escapeHtml(row.purpose || row.report_name || "")}</p>
        ${row.dart_url ? `<a class="source-link" href="${escapeHtml(row.dart_url)}" target="_blank" rel="noopener">DART ↗</a>` : ""}
      </div>
    </article>
  `).join("");
}

function renderInsiderTable() {
  const payload = state.featureData.dartInsiders || {};
  let rows = state.insiderMode === "confirmed"
    ? payload.confirmed_purchases || []
    : state.insiderMode === "candidate"
      ? payload.purchase_candidates || []
      : payload.rows || [];
  const query = state.insiderSearch.trim().toLowerCase();
  rows = rows.filter((row) =>
    !query || `${row.ticker || ""} ${row.company || ""} ${row.filer || ""}`.toLowerCase().includes(query)
  ).slice(0, 150);
  const body = document.getElementById("insider-table-body");
  if (!rows.length) {
    body.innerHTML = "<tr><td colspan='9' class='empty-state'>조건에 맞는 임원·주요주주 증감이 없습니다.</td></tr>";
    return;
  }
  body.innerHTML = rows.map((row) => {
    const change = Number(row.shares_change);
    const chip = row.confirmed_purchase
      ? "<span class='status-chip is-positive'>매수 확인</span>"
      : row.purchase_candidate
        ? "<span class='status-chip is-warning'>보유 증가</span>"
        : change < 0
          ? "<span class='status-chip is-negative'>보유 감소</span>"
          : "<span class='status-chip'>변동</span>";
    return `
      <tr data-select-korea-code="${escapeHtml(row.ticker || "")}">
        <td>${escapeHtml(formatCompactDate(row.file_date))}</td>
        <td><strong>${escapeHtml(row.company || row.ticker || "-")}</strong><div class="table-subtext">${escapeHtml(row.ticker || "")}</div></td>
        <td>${escapeHtml(row.filer || "-")}</td>
        <td>${escapeHtml(row.position || "-")}</td>
        <td>${chip}</td>
        <td class="${metricTone(change)}">${change > 0 ? "+" : ""}${escapeHtml(formatInteger(change))}주</td>
        <td>${escapeHtml(formatKrwCompact(row.estimated_change_value_krw))}</td>
        <td>${escapeHtml((row.change_reasons || []).join(", ") || "미확인")}</td>
        <td>${row.dart_url ? `<a class="source-link" href="${escapeHtml(row.dart_url)}" target="_blank" rel="noopener">원문 ↗</a>` : "-"}</td>
      </tr>
    `;
  }).join("");
}

function renderFilingFeed() {
  const rows = state.featureData.dartFilings?.filings || [];
  const query = state.filingSearch.trim().toLowerCase();
  const filtered = rows.filter((row) => {
    const categories = row.categories || [];
    const categoryMatch = state.filingCategory === "all" || categories.includes(state.filingCategory);
    const text = `${row.stock_code || ""} ${row.corp_name || ""} ${row.report_nm || ""}`.toLowerCase();
    return categoryMatch && (!query || text.includes(query));
  }).slice(0, 200);
  const container = document.getElementById("filing-feed");
  container.innerHTML = filtered.length ? filtered.map((row) => `
    <a class="feed-item source-link" href="${escapeHtml(row.dart_url || "#")}" target="_blank" rel="noopener">
      <span class="status-chip">${escapeHtml((row.categories || [])[0] || "공시")}</span>
      <span class="feed-item-main">
        <strong>${escapeHtml(row.report_nm || "-")}</strong>
        <span>${escapeHtml(row.corp_name || "")} · ${escapeHtml(row.stock_code || "")} · 제출 ${escapeHtml(row.flr_nm || "-")}</span>
      </span>
      <span class="feed-date">${escapeHtml(formatCompactDate(row.rcept_dt))}</span>
    </a>
  `).join("") : emptyFeature("최근 DART 공시 데이터가 아직 없습니다.");
}

function renderUsWorkspace() {
  const market = state.featureData.usMarket || {};
  const interest = state.featureData.usShortInterest || {};
  const volume = state.featureData.usShortVolume || {};
  document.getElementById("us-market-kpis").innerHTML = [
    kpiCard("미국 종목", `${formatInteger(market.count || 0)}개`, `차트 ${formatInteger(market.history_count || 0)}개`),
    kpiCard("상승 종목", `${(market.stocks || []).filter((row) => Number(row.change_pct) > 0).length}개`, "당일 기준"),
    kpiCard("공매도 잔고", `${formatInteger(interest.count || 0)}개`, interest.settlement_date || "-"),
    kpiCard("일일 숏볼륨", `${formatInteger(volume.symbol_count || 0)}개`, volume.trade_date || "-")
  ].join("");
  renderUsStockTable();
  renderUsShortTable();
}

function usStockSortValue(row) {
  if (state.usStockSort === "change") {
    return Math.abs(Number(row.change_pct) || 0);
  }
  if (state.usStockSort === "return_1m") {
    return Number(row.metrics?.return_1m) || -Infinity;
  }
  if (state.usStockSort === "rsi") {
    return Number(row.metrics?.rsi14) || -Infinity;
  }
  return Number(row.market_cap_usd) || 0;
}

function renderUsStockTable() {
  const query = state.usStockSearch.trim().toLowerCase();
  let rows = [...(state.featureData.usMarket?.stocks || [])].filter((row) =>
    !query || `${row.symbol || ""} ${row.name || ""} ${row.sector || ""}`.toLowerCase().includes(query)
  );
  rows.sort((a, b) => usStockSortValue(b) - usStockSortValue(a));
  rows = rows.slice(0, 150);
  if (!state.usSelectedSymbol || !rows.some((row) => row.symbol === state.usSelectedSymbol)) {
    state.usSelectedSymbol = rows[0]?.symbol || null;
  }
  const body = document.getElementById("us-stock-table-body");
  body.innerHTML = rows.length ? rows.map((row) => `
    <tr data-us-symbol="${escapeHtml(row.symbol || "")}" class="${row.symbol === state.usSelectedSymbol ? "is-selected" : ""}">
      <td><strong>${escapeHtml(row.symbol || "-")}</strong></td>
      <td>${escapeHtml(row.name || "-")}<div class="table-subtext">${escapeHtml(row.sector || "미분류")}</div></td>
      <td>$${escapeHtml(formatNumber(row.price, 2))}</td>
      <td class="${metricTone(row.change_pct)}">${escapeHtml(formatSignedPercent(row.change_pct, 2))}</td>
      <td class="${metricTone(row.metrics?.return_1m)}">${escapeHtml(formatSignedPercent(row.metrics?.return_1m, 1))}</td>
      <td>${escapeHtml(formatNumber(row.metrics?.rsi14, 1))}</td>
      <td>${escapeHtml(formatUsdCompact(row.market_cap_usd))}</td>
    </tr>
  `).join("") : "<tr><td colspan='7' class='empty-state'>조건에 맞는 미국 종목이 없습니다.</td></tr>";
  renderUsSelected();
}

function renderPriceLineChart(container, history) {
  if (!history.length) {
    container.innerHTML = emptyFeature("이 종목의 차트 이력이 수집되지 않았습니다.");
    return;
  }
  const width = 760;
  const height = 280;
  const pad = 25;
  const closes = history.map((row) => Number(row.close)).filter(Number.isFinite);
  if (!closes.length) {
    container.innerHTML = emptyFeature("유효한 종가 이력이 없습니다.");
    return;
  }
  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const range = Math.max(max - min, 0.01);
  const points = closes.map((value, index) => {
    const x = pad + (index / Math.max(closes.length - 1, 1)) * (width - pad * 2);
    const y = pad + ((max - value) / range) * (height - pad * 2);
    return `${x},${y}`;
  }).join(" ");
  const positive = closes.at(-1) >= closes[0];
  container.innerHTML = `
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img">
      <defs><linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${positive ? "#0a7a5f" : "#bf3d3d"}" stop-opacity=".24"/><stop offset="1" stop-color="${positive ? "#0a7a5f" : "#bf3d3d"}" stop-opacity="0"/></linearGradient></defs>
      <polygon points="${pad},${height - pad} ${points} ${width - pad},${height - pad}" fill="url(#priceFill)"></polygon>
      <polyline points="${points}" fill="none" stroke="${positive ? "#0a7a5f" : "#bf3d3d"}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></polyline>
      <text x="${pad}" y="18" fill="#6e655c" font-size="12">$${escapeHtml(formatNumber(max, 2))}</text>
      <text x="${pad}" y="${height - 6}" fill="#6e655c" font-size="12">$${escapeHtml(formatNumber(min, 2))}</text>
    </svg>
  `;
}

function renderUsSelected() {
  const stock = (state.featureData.usMarket?.stocks || [])
    .find((row) => row.symbol === state.usSelectedSymbol);
  const summary = document.getElementById("us-selected-summary");
  const chart = document.getElementById("us-price-chart");
  const analyst = document.getElementById("us-analyst-summary");
  if (!stock) {
    summary.innerHTML = emptyFeature("종목을 선택하세요.");
    chart.innerHTML = "";
    analyst.innerHTML = "";
    return;
  }
  summary.innerHTML = `
    <div class="stock-detail-title">
      <div><p class="section-kicker">${escapeHtml(stock.symbol || "")}</p><h2>${escapeHtml(stock.name || "-")}</h2><p>${escapeHtml(stock.sector || "미분류")} · ${escapeHtml(stock.industry || "-")}</p></div>
      <div><strong class="${metricTone(stock.change_pct)}">${escapeHtml(formatSignedPercent(stock.change_pct, 2))}</strong><p>$${escapeHtml(formatNumber(stock.price, 2))}</p></div>
    </div>
    <div class="kpi-grid">
      ${kpiCard("1개월", formatSignedPercent(stock.metrics?.return_1m, 1), "수익률")}
      ${kpiCard("RSI 14", formatNumber(stock.metrics?.rsi14, 1), "기술적 강도")}
      ${kpiCard("52주 고가", stock.metrics?.week52_high == null ? "N/A" : `$${formatNumber(stock.metrics.week52_high, 2)}`, "일봉 기준")}
    </div>
  `;
  renderPriceLineChart(chart, stock.history || []);
  renderUsAnalystSummary(analyst, stock.symbol);
}

function renderUsAnalystSummary(container, symbol) {
  const row = state.featureData.finnhub?.stocks?.[symbol];
  if (!row) {
    container.innerHTML = emptyFeature("이 종목의 Finnhub 애널리스트 데이터가 아직 없습니다.");
    return;
  }
  const recommendation = Array.isArray(row.recommendations) ? row.recommendations[0] : null;
  const earnings = Array.isArray(row.earnings_surprises) ? row.earnings_surprises[0] : null;
  const metrics = row.metrics?.metric || {};
  const positive = Number(recommendation?.strongBuy || 0) + Number(recommendation?.buy || 0);
  const neutral = Number(recommendation?.hold || 0);
  const negative = Number(recommendation?.sell || 0) + Number(recommendation?.strongSell || 0);
  container.innerHTML = `
    <div class="analyst-heading">
      <div><p class="section-kicker">Finnhub</p><h3>애널리스트·기업 지표</h3></div>
      <span class="feed-date">${escapeHtml(formatCompactDate(recommendation?.period))}</span>
    </div>
    <div class="analyst-vote-grid">
      <div><span>매수</span><strong class="money-positive">${escapeHtml(formatInteger(positive))}</strong></div>
      <div><span>중립</span><strong>${escapeHtml(formatInteger(neutral))}</strong></div>
      <div><span>매도</span><strong class="money-negative">${escapeHtml(formatInteger(negative))}</strong></div>
    </div>
    <div class="event-metrics analyst-metrics">
      <div class="event-metric"><span>PER TTM</span><strong>${escapeHtml(formatNumber(metrics.peBasicExclExtraTTM, 2))}</strong></div>
      <div class="event-metric"><span>배당수익률</span><strong>${escapeHtml(formatPercent(metrics.dividendYieldIndicatedAnnual, 2))}</strong></div>
      <div class="event-metric"><span>베타</span><strong>${escapeHtml(formatNumber(metrics.beta, 2))}</strong></div>
      <div class="event-metric"><span>최근 EPS 서프라이즈</span><strong class="${metricTone(earnings?.surprisePercent)}">${escapeHtml(formatSignedPercent(earnings?.surprisePercent, 1))}</strong></div>
    </div>
  `;
}

function renderUsShortTable() {
  const query = state.usShortSearch.trim().toLowerCase();
  const head = document.getElementById("us-short-table-head");
  const body = document.getElementById("us-short-table-body");
  if (state.usShortMode === "volume") {
    head.innerHTML = "<tr><th>순위</th><th>티커</th><th>공매도량</th><th>총 거래량</th><th>공매도 비중</th><th>면제 거래량</th></tr>";
    const rows = [...(state.featureData.usShortVolume?.symbols || [])]
      .filter((row) => !query || String(row.symbol || "").toLowerCase().includes(query))
      .sort((a, b) => Number(b.short_volume_ratio || 0) - Number(a.short_volume_ratio || 0))
      .slice(0, 150);
    body.innerHTML = rows.length ? rows.map((row, index) => `
      <tr><td>${index + 1}</td><td><strong>${escapeHtml(row.symbol || "-")}</strong></td>
      <td>${escapeHtml(formatInteger(row.short_volume))}</td><td>${escapeHtml(formatInteger(row.total_volume))}</td>
      <td class="money-negative">${escapeHtml(formatPercent(row.short_volume_ratio, 2))}</td><td>${escapeHtml(formatInteger(row.short_exempt_volume))}</td></tr>
    `).join("") : "<tr><td colspan='6' class='empty-state'>FINRA 일일 공매도 데이터가 없습니다.</td></tr>";
  } else {
    head.innerHTML = "<tr><th>순위</th><th>티커</th><th>회사</th><th>공매도 잔고</th><th>이전 대비</th><th>변화율</th><th>Days to Cover</th></tr>";
    const rows = [...(state.featureData.usShortInterest?.rows || [])]
      .filter((row) => !query || `${row.symbol || row.symbolCode || ""} ${row.issueName || ""}`.toLowerCase().includes(query))
      .sort((a, b) => Number(b.calculated_days_to_cover || b.daysToCoverQuantity || 0) - Number(a.calculated_days_to_cover || a.daysToCoverQuantity || 0))
      .slice(0, 150);
    body.innerHTML = rows.length ? rows.map((row, index) => `
      <tr><td>${index + 1}</td><td><strong>${escapeHtml(row.symbol || row.symbolCode || "-")}</strong></td>
      <td>${escapeHtml(row.issueName || "-")}</td><td>${escapeHtml(formatInteger(row.currentShortPositionQuantity))}</td>
      <td class="${metricTone(row.changePreviousNumber)}">${escapeHtml(formatInteger(row.changePreviousNumber))}</td>
      <td class="${metricTone(row.changePercent)}">${escapeHtml(formatSignedPercent(row.changePercent, 2))}</td>
      <td>${escapeHtml(formatNumber(row.calculated_days_to_cover ?? row.daysToCoverQuantity, 2))}</td></tr>
    `).join("") : "<tr><td colspan='7' class='empty-state'>FINRA 공매도 잔고 데이터가 없습니다.</td></tr>";
  }
}

function renderBriefingInline(value) {
  const codeTokens = [];
  let text = escapeHtml(value || "").replace(/`([^`\n]+)`/g, (_, code) => {
    const token = `@@BRIEFING_CODE_${codeTokens.length}@@`;
    codeTokens.push(`<code>${code}</code>`);
    return token;
  });
  text = text
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/__([^_\n]+)__/g, "<strong>$1</strong>")
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=$|[\s).,!?:;])/g, "$1<em>$2</em>");
  return text.replace(
    /@@BRIEFING_CODE_(\d+)@@/g,
    (_, index) => codeTokens[Number(index)] || ""
  );
}

function renderBriefingMarkdown(markdown) {
  const lines = String(markdown || "").replace(/\r\n?/g, "\n").split("\n");
  const output = [];
  let paragraph = [];
  let listType = "";
  let codeLines = [];
  let inCodeBlock = false;

  const flushParagraph = () => {
    if (!paragraph.length) {
      return;
    }
    output.push(`<p>${paragraph.join("<br>")}</p>`);
    paragraph = [];
  };
  const closeList = () => {
    if (!listType) {
      return;
    }
    output.push(`</${listType}>`);
    listType = "";
  };
  const openList = (type) => {
    flushParagraph();
    if (listType === type) {
      return;
    }
    closeList();
    output.push(`<${type}>`);
    listType = type;
  };

  lines.forEach((rawLine) => {
    const line = rawLine.trimEnd();
    if (/^\s*```/.test(line)) {
      flushParagraph();
      closeList();
      if (inCodeBlock) {
        output.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
        codeLines = [];
      }
      inCodeBlock = !inCodeBlock;
      return;
    }
    if (inCodeBlock) {
      codeLines.push(rawLine);
      return;
    }
    if (!line.trim()) {
      flushParagraph();
      closeList();
      return;
    }

    const heading = line.match(/^\s*(#{1,4})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      closeList();
      const level = Math.min(5, heading[1].length + 2);
      output.push(`<h${level}>${renderBriefingInline(heading[2])}</h${level}>`);
      return;
    }
    if (/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line)) {
      flushParagraph();
      closeList();
      output.push("<hr>");
      return;
    }

    const unordered = line.match(/^\s*[-+*]\s+(.+)$/);
    if (unordered) {
      openList("ul");
      output.push(`<li>${renderBriefingInline(unordered[1])}</li>`);
      return;
    }
    const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (ordered) {
      openList("ol");
      output.push(`<li>${renderBriefingInline(ordered[1])}</li>`);
      return;
    }
    const quote = line.match(/^\s*>\s?(.*)$/);
    if (quote) {
      flushParagraph();
      closeList();
      output.push(`<blockquote>${renderBriefingInline(quote[1])}</blockquote>`);
      return;
    }

    closeList();
    paragraph.push(renderBriefingInline(line.trim()));
  });

  if (inCodeBlock && codeLines.length) {
    output.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
  }
  flushParagraph();
  closeList();
  return output.join("");
}

function renderIntelligenceWorkspace() {
  const news = state.featureData.news || {};
  const briefing = state.featureData.briefing || {};
  const sec = state.featureData.sec || {};
  const finnhub = state.featureData.finnhub || {};
  document.getElementById("intelligence-kpis").innerHTML = [
    kpiCard("뉴스", `${news.count || 0}건`, "NAVER 검색 API"),
    kpiCard("SEC 기업", `${sec.company_count || 0}개`, "주요 공시 추적"),
    kpiCard("Finnhub", `${finnhub.count || 0}개`, "지표·애널리스트"),
    kpiCard("AI 브리핑", briefing.generated_at_utc ? "생성 완료" : "연결 대기", formatCompactDate(briefing.generated_at_utc))
  ].join("");
  document.getElementById("ai-briefing-content").innerHTML =
    briefing.briefing
      ? renderBriefingMarkdown(briefing.briefing)
      : "<p class='briefing-empty'>AI 브리핑 데이터가 아직 없습니다.</p>";
  populateNewsCategories();
  renderNewsFeed();
  populateSecCategories();
  renderSecFeed();
}

function populateNewsCategories() {
  const select = document.getElementById("news-category-select");
  const categories = new Set((state.featureData.news?.items || []).flatMap((row) => row.categories || []));
  const current = state.newsCategory;
  select.innerHTML = `<option value="all">전체</option>${[...categories].sort().map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(newsCategoryLabel(category))}</option>`).join("")}`;
  select.value = categories.has(current) ? current : "all";
  state.newsCategory = select.value;
}

function renderNewsFeed() {
  const query = state.newsSearch.trim().toLowerCase();
  const rows = (state.featureData.news?.items || []).filter((row) => {
    const categoryMatch = state.newsCategory === "all" || (row.categories || []).includes(state.newsCategory);
    const text = `${row.title || ""} ${row.description || ""}`.toLowerCase();
    return categoryMatch && (!query || text.includes(query));
  }).slice(0, 100);
  document.getElementById("news-feed").innerHTML = rows.length ? rows.map((row) => `
    <a class="feed-item source-link" href="${escapeHtml(row.link || "#")}" target="_blank" rel="noopener">
      <span class="status-chip">${escapeHtml((row.categories || [])[0] || "뉴스")}</span>
      <span class="feed-item-main"><strong>${escapeHtml(row.title || "-")}</strong><span>${escapeHtml(row.description || "")}</span></span>
      <span class="feed-date">${escapeHtml(formatCompactDate(row.published_at))}</span>
    </a>
  `).join("") : emptyFeature("조건에 맞는 뉴스가 없습니다.");
}

function populateSecCategories() {
  const select = document.getElementById("sec-category-select");
  const categories = Object.keys(state.featureData.sec?.filings || {});
  const current = state.secCategory;
  select.innerHTML = `<option value="all">전체</option>${categories.map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join("")}`;
  select.value = categories.includes(current) ? current : "all";
  state.secCategory = select.value;
}

function renderSecFeed() {
  const groups = state.featureData.sec?.filings || {};
  const rows = state.secCategory === "all"
    ? Object.values(groups).flat()
    : groups[state.secCategory] || [];
  const seen = new Set();
  const query = state.secSearch.trim().toLowerCase();
  const filtered = rows.filter((row) => {
    const key = `${row.accessionNumber || ""}:${row.symbol || ""}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    const text = `${row.symbol || ""} ${row.company || ""} ${row.form || ""} ${row.primaryDocument || ""}`.toLowerCase();
    return !query || text.includes(query);
  }).sort((a, b) => String(b.filingDate || "").localeCompare(String(a.filingDate || ""))).slice(0, 150);
  document.getElementById("sec-filing-feed").innerHTML = filtered.length ? filtered.map((row) => `
    <a class="feed-item source-link" href="${escapeHtml(row.filing_url || "#")}" target="_blank" rel="noopener">
      <span class="status-chip">${escapeHtml(row.form || "SEC")}</span>
      <span class="feed-item-main"><strong>${escapeHtml(row.company || row.symbol || "-")}</strong><span>${escapeHtml(row.symbol || "")} · ${escapeHtml((row.categories || []).join(", "))}</span></span>
      <span class="feed-date">${escapeHtml(formatCompactDate(row.filingDate))}</span>
    </a>
  `).join("") : emptyFeature("SEC 주요 공시 데이터가 아직 없습니다.");
}

function friendlyDataName(path) {
  const names = {
    "data/korea_investor_flow.json": "국내 투자자 수급",
    "data/korea_short_selling.json": "국내 공매도",
    "data/dart_event_details.json": "DART 이벤트 상세",
    "data/dart_insider_trades.json": "DART 임원매수",
    "data/dart_disclosures.json": "DART 최근 공시",
    "data/us_market_snapshot.json": "미국 시장 스냅샷",
    "data/us_finnhub.json": "Finnhub 기업·애널리스트",
    "data/us_sec_filings.json": "SEC 주요 공시",
    "data/us_finra_short_interest.json": "FINRA 공매도 잔고",
    "data/us_finra_short_volume.json": "FINRA 일일 공매도",
    "data/naver_news.json": "NAVER 뉴스",
    "data/naver_research.json": "네이버 증권 국내 종목 리포트",
    "data/ai_market_briefing.json": "AI 시장 브리핑",
    "data/treasury_yields.json": "한·미 국채 금리",
    "data/market_indices.json": "주요 지수·가상자산 차트",
    "data/market_heatmap.json": "한·미 시장 히트맵",
    "data/portfolio.json": "공개 포트폴리오 전술판",
    "data/naver_etf_brands.json": "KoAct·TIME ETF",
    "data/market_sum.json": "국내 종목 시세",
    "data/market_sum_by_roe.json": "국내 가치평가 원본",
    "data/valuation_metrics.json": "최신 실적 ROE·ROA와 왜곡 검증",
    "data/valuation_history.json": "시장 기대치 비교용 DART 3개년 실적",
    "data/fnguide_roe_history.json": "FnGuide ROE 이력",
    "data/dart_major_holders.json": "DART 주요주주",
    "data/financial_n_estimates.json": "고ROE 지속기간 N 엔진",
    "data/investment_screens.json": "버핏·퀄리티 스크리닝"
  };
  return names[path] || path.replace("data/", "").replace(".json", "");
}

function renderDataWorkspace() {
  const manifest = state.featureData.manifest || {};
  const files = manifest.files || [];
  const totalBytes = files.reduce((sum, row) => sum + (Number(row.bytes) || 0), 0);
  const healthy = files.filter((row) => !row.error && Number(row.bytes) > 2).length;
  document.getElementById("data-trust-kpis").innerHTML = [
    kpiCard("수집 파일", `${files.length}개`, "manifest 기준"),
    kpiCard("정상 파일", `${healthy}개`, healthy === files.length ? "모두 읽기 가능" : "일부 확인 필요"),
    kpiCard("총 용량", `${formatNumber(totalBytes / 1024 / 1024, 1)}MB`, "JSON 합계"),
    kpiCard("상태 기준", formatCompactDate(manifest.generated_at_utc), "브라우저 로드 기준")
  ].join("");
  const expected = [
    "data/market_sum.json",
    "data/market_sum_by_roe.json",
    "data/fnguide_roe_history.json",
    "data/dart_major_holders.json",
    "data/financial_n_estimates.json",
    "data/investment_screens.json",
    "data/valuation_history.json",
    "data/treasury_yields.json",
    "data/market_indices.json",
    "data/market_heatmap.json",
    "data/portfolio.json",
    "data/naver_etf_brands.json",
    "data/korea_investor_flow.json",
    "data/korea_short_selling.json",
    "data/dart_disclosures.json",
    "data/dart_event_details.json",
    "data/dart_insider_trades.json",
    "data/us_market_snapshot.json",
    "data/us_finnhub.json",
    "data/us_sec_filings.json",
    "data/us_finra_short_interest.json",
    "data/us_finra_short_volume.json",
    "data/naver_news.json",
    "data/naver_research.json",
    "data/ai_market_briefing.json"
  ];
  const known = new Set(files.map((row) => row.file));
  const rows = [
    ...files,
    ...expected.filter((path) => !known.has(path)).map((file) => ({ file, missing: true }))
  ];
  const container = document.getElementById("data-status-grid");
  container.innerHTML = rows.length ? rows.map((row) => {
    const ok = !row.missing && !row.error && Number(row.bytes) > 2;
    const source = Array.isArray(row.source) ? row.source.join(" + ") : row.source;
    return `
      <article class="data-status-card">
        <div class="data-status-head">
          <h3>${escapeHtml(friendlyDataName(row.file || "-"))}</h3>
          <span class="status-chip ${ok ? "is-positive" : "is-warning"}">${ok ? "정상" : "대기"}</span>
        </div>
        <dl>
          <dt>파일</dt><dd>${escapeHtml(row.file || "-")}</dd>
          <dt>기준일</dt><dd>${escapeHtml(formatCompactDate(row.data_date))}</dd>
          <dt>건수</dt><dd>${escapeHtml(row.count == null ? "-" : formatInteger(row.count))}</dd>
          <dt>크기</dt><dd>${row.bytes ? `${formatNumber(row.bytes / 1024, 1)}KB` : "-"}</dd>
          <dt>출처</dt><dd title="${escapeHtml(source || "")}">${escapeHtml(source || "-")}</dd>
        </dl>
      </article>
    `;
  }).join("") : emptyFeature("데이터 manifest가 아직 없습니다.");
}

function updateStockSuggestions() {
  const query = stockSearchKey(document.getElementById("stock-search-input").value || "");
  const suggestions = [];
  if (query) {
    for (const stock of state.rawStocks) {
      if (matchesStock(stock, query)) suggestions.push(stock);
      if (suggestions.length === 12) break;
    }
  }
  document.getElementById("stock-search-options").innerHTML = suggestions.map(stock =>
    `<option value="${escapeHtml(stock.code)}">${escapeHtml(stock.name)}</option>`
  ).join("");
}

function openStockSearch(value) {
  const query = stockSearchKey(value);
  const status = document.getElementById("stock-search-status");
  state.pendingSearch = "";
  if (!query) {
    status.textContent = "종목명 또는 코드를 입력하세요.";
    return;
  }
  if (!state.rawStocks.length) {
    if (state.valuationError) {
      status.textContent = state.valuationError;
      return;
    }
    state.pendingSearch = value;
    status.textContent = "시세가 도착하면 바로 검색합니다.";
    return;
  }
  const exact = state.rawStockByCode.get(query.toUpperCase())
    || state.rawStocks.find(stock => stockSearchKey(stock.name) === query);
  const matches = exact ? [exact] : state.rawStocks.filter(stock => matchesStock(stock, query));
  if (!matches.length) {
    status.textContent = "일치하는 국내 종목이 없습니다.";
    return;
  }
  if (matches.length === 1) {
    state.selectedCode = matches[0].code;
    status.textContent = `${matches[0].name} 상세 가치평가를 열었습니다.`;
  } else {
    status.textContent = `${matches.length}개 종목이 검색됩니다.`;
    for (const [id, key] of [["market", "valuationMarket"], ["scope", "valuationScope"], ["condition", "valuationCondition"]]) {
      document.getElementById("valuation-" + id).value = state[key] = "all";
    }
    document.getElementById("valuation-search").value = state.valuationSearch = value;
    state.valuationPage = 0;
    state.valuationDirty = true;
  }
  switchWorkspace("valuation", false);
  history.replaceState(null, "", "#valuation");
  if (matches.length > 1) document.querySelector("#valuation-panel .table-wrap").scrollTop = 0;
  const anchor = document.getElementById(matches.length === 1 ? "selected-stock-workbench" : "valuation-panel");
  anchor.setAttribute("tabindex", "-1");
  anchor.focus({ preventScroll: true });
  anchor.scrollIntoView({ block: "start" });
}

function bindFeatureControls() {
  bindStockWorkbench();
  document.getElementById("valuation-filter-toggle").addEventListener("click", event => {
    const open = document.getElementById("valuation-panel").classList.toggle("filters-open");
    event.currentTarget.setAttribute("aria-expanded", String(open));
    event.currentTarget.textContent = open ? "접기" : "필터·기준";
  });
  document.querySelectorAll("[data-workspace]").forEach((button) => {
    button.addEventListener("click", () => switchWorkspace(button.dataset.workspace));
  });

  document.querySelectorAll("[data-detail-panel]").forEach((button) => {
    button.addEventListener("click", () => {
      const panel = document.getElementById(button.dataset.detailPanel);
      const expanded = panel.classList.toggle("show-detail-metrics");
      button.setAttribute("aria-expanded", String(expanded));
      button.textContent = expanded ? "핵심 지표만 보기" : "상세 지표 보기";
    });
  });

  const stockInput = document.getElementById("stock-search-input");
  stockInput?.addEventListener("input", () => {
    state.pendingSearch = "";
    document.getElementById("stock-search-status").textContent = "";
    updateStockSuggestions();
  });
  document.getElementById("stock-search-form")?.addEventListener("submit", event => {
    event.preventDefault();
    openStockSearch(stockInput.value);
  });

  const bindings = [
    ["flow-market-select", "change", (event) => { state.flowMarket = event.target.value; state.shortMarket = state.flowMarket; document.getElementById("short-market-select").value = state.shortMarket; renderFlowSummary(); renderFlowTickerTable(); renderKoreaShortTable(); }],
    ["flow-investor-select", "change", (event) => { state.flowInvestor = event.target.value; renderFlowTickerTable(); }],
    ["flow-direction-select", "change", (event) => { state.flowDirection = event.target.value; renderFlowTickerTable(); }],
    ["flow-search-input", "input", (event) => { state.flowSearch = event.target.value; renderFlowTickerTable(); }],
    ["short-market-select", "change", (event) => { state.shortMarket = event.target.value; renderKoreaShortTable(); }],
    ["short-mode-select", "change", (event) => { state.shortMode = event.target.value; renderKoreaShortTable(); }],
    ["short-search-input", "input", (event) => { state.shortSearch = event.target.value; renderKoreaShortTable(); }],
    ["event-type-select", "change", (event) => { state.eventType = event.target.value; renderEventCards(); }],
    ["event-sort-select", "change", (event) => { state.eventSort = event.target.value; renderEventCards(); }],
    ["event-search-input", "input", (event) => { state.eventSearch = event.target.value; renderEventCards(); }],
    ["insider-mode-select", "change", (event) => { state.insiderMode = event.target.value; renderInsiderTable(); }],
    ["insider-search-input", "input", (event) => { state.insiderSearch = event.target.value; renderInsiderTable(); }],
    ["filing-category-select", "change", (event) => { state.filingCategory = event.target.value; renderFilingFeed(); }],
    ["filing-search-input", "input", (event) => { state.filingSearch = event.target.value; renderFilingFeed(); }],
    ["us-stock-sort-select", "change", (event) => { state.usStockSort = event.target.value; renderUsStockTable(); }],
    ["us-stock-search-input", "input", (event) => { state.usStockSearch = event.target.value; renderUsStockTable(); }],
    ["us-short-mode-select", "change", (event) => { state.usShortMode = event.target.value; renderUsShortTable(); }],
    ["us-short-search-input", "input", (event) => { state.usShortSearch = event.target.value; renderUsShortTable(); }],
    ["news-category-select", "change", (event) => { state.newsCategory = event.target.value; renderNewsFeed(); }],
    ["news-search-input", "input", (event) => { state.newsSearch = event.target.value; renderNewsFeed(); }],
    ["sec-category-select", "change", (event) => { state.secCategory = event.target.value; renderSecFeed(); }],
    ["sec-search-input", "input", (event) => { state.secSearch = event.target.value; renderSecFeed(); }]
  ];
  bindings.forEach(([id, eventName, handler]) => {
    document.getElementById(id)?.addEventListener(eventName, handler);
  });

  document.getElementById("refresh-data-status")?.addEventListener("click", () => {
    state.loadedWorkspaces.delete("data");
    loadWorkspaceData("data", true);
  });

  document.addEventListener("click", (event) => {
    const usRow = event.target.closest("[data-us-symbol]");
    if (usRow) {
      state.usSelectedSymbol = usRow.dataset.usSymbol;
      renderUsStockTable();
      return;
    }
    const koreaRow = event.target.closest("[data-select-korea-code]");
    if (koreaRow && !event.target.closest("a[href]")) {
      const code = koreaRow.dataset.selectKoreaCode;
      if (state.rawStocks.some((row) => row.code === code)) {
        state.selectedCode = code;
        switchWorkspace("valuation");
        document.getElementById("selected-stock-workbench")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  });
}

function syncResponsiveTableLabels(table) {
  const headers = Array.from(table.querySelectorAll("thead th")).map(
    (header) => header.textContent.trim()
  );
  const hasSortableColumns = table.querySelector(
    "th[data-sort-key], th[data-priority-sort-key]"
  );
  table.classList.toggle("has-mobile-sort", Boolean(hasSortableColumns));

  table.querySelectorAll("tbody tr").forEach((row) => {
    Array.from(row.cells).forEach((cell, index) => {
      const label = headers[index];
      if (label) {
        cell.dataset.label = label;
      } else {
        cell.removeAttribute("data-label");
      }
    });
  });
}

function initResponsiveTables() {
  const root = document.querySelector(".dashboard-layout");
  if (!root) {
    return;
  }

  root.querySelectorAll(".table-wrap table").forEach(syncResponsiveTableLabels);
  // A stock detail or a ticker update must not relabel every cell on the site.
  new MutationObserver(changes => {
    const changed = new Set();
    for (const change of changes) {
      const table = change.target.closest?.(".table-wrap table");
      if (table) {
        changed.add(table);
        continue;
      }
      for (const node of change.addedNodes) {
        if (node.matches?.(".table-wrap table")) changed.add(node);
        node.querySelectorAll?.(".table-wrap table").forEach(t => changed.add(t));
      }
    }
    changed.forEach(syncResponsiveTableLabels);
  }).observe(root, { childList: true, subtree: true });
}

function bindSiteModes() {
  const analysisLink = document.getElementById("analysis-mode-link");
  const reportLink = document.getElementById("report-mode-link");
  const reportMain = document.getElementById("report-main");
  const analysisOnly = document.querySelectorAll("[data-analysis-only]");
  const skipLink = document.querySelector(".skip-link");
  let analysisStarted = false;

  function syncLocation() {
    const route = location.hash.slice(1);
    const reportSlug = route.startsWith("reports/") ? route.slice("reports/".length) : null;
    const showReport = route === "reports" || Object.hasOwn(PUBLISHED_REPORTS, reportSlug);
    const wasReport = !reportMain.hidden;
    if (showReport !== wasReport) {
      if (showReport && document.body.classList.contains("market-map-modal-open")) {
        closeMarketMapModal({ render: false });
        closePortfolioModal();
        closeScreenPendingModal({ returnFocus: false });
        reportLink.focus({ preventScroll: true });
      }
      reportMain.hidden = !showReport;
      analysisOnly.forEach((element) => { element.hidden = showReport; });
      document.body.classList.toggle("report-mode", showReport);
      const [active, inactive] = showReport ? [reportLink, analysisLink] : [analysisLink, reportLink];
      active.setAttribute("aria-current", "page");
      inactive.removeAttribute("aria-current");
      skipLink.hash = showReport ? reportMain.id : "dashboard-main";
      window.scrollTo(0, 0);
    }
    if (showReport) {
      document.dispatchEvent(new CustomEvent("report-mode-open", { detail: { slug: reportSlug } }));
      return;
    }

    document.title = "최재혁 방식 가치평가";
    switchWorkspace(route || "priority", false);
    if (!analysisStarted) {
      analysisStarted = true;
      loadStocks();
      loadTreasuryTicker();
      loadEtfBrandTickers();
      loadMarketOverview();
      loadPortfolio();
      renderWatchlist();
    }
  }

  skipLink.addEventListener("click", (event) => {
    event.preventDefault();
    document.getElementById(skipLink.hash.slice(1)).focus();
  });
  window.addEventListener("hashchange", syncLocation);
  syncLocation();
}

function bindPublishedReports() {
  const viewer = document.getElementById("report-viewer");
  const content = document.getElementById("report-content");
  const buttons = document.querySelectorAll("[data-published-report]");
  const requests = new Map();
  let selectedSlug = Object.keys(PUBLISHED_REPORTS)[0];
  let renderedSlug = null;

  function loadPublication(slug = selectedSlug) {
    if (!Object.hasOwn(PUBLISHED_REPORTS, slug)) return;
    selectedSlug = slug;
    const publication = PUBLISHED_REPORTS[slug];
    viewer.setAttribute("aria-label", `${publication.company} 리포트`);
    document.title = `${publication.company} 리포트 | 최재혁 방식 가치평가`;
    document.getElementById("report-mode-link").hash = `reports/${slug}`;
    buttons.forEach((button) => {
      if (button.dataset.publishedReport === slug) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    });
    if (renderedSlug === slug) return;
    renderedSlug = null;
    content.innerHTML = '<p class="report-loading" role="status">리포트를 불러오는 중입니다.</p>';
    if (!requests.has(slug)) {
      requests.set(slug, fetch(`./assets/reports/${slug}.html?v=20261220`)
      .then((response) => {
        if (!response.ok) throw new Error(`Report HTTP ${response.status}`);
        return response.text();
      }));
    }
    return requests.get(slug)
      .then((html) => {
        if (selectedSlug !== slug) return;
        // Versioned, same-origin publications maintained with the site.
        content.innerHTML = html;
        renderedSlug = slug;
      })
      .catch(() => {
        requests.delete(slug);
        if (selectedSlug !== slug) return;
        content.innerHTML = '<div class="report-loading"><p role="status">리포트를 불러오지 못했습니다.</p><button class="report-button" type="button" data-report-retry>다시 불러오기</button></div>';
      });
  }

  document.addEventListener("report-mode-open", (event) => loadPublication(event.detail.slug || selectedSlug));
  buttons.forEach((button) => button.addEventListener("click", () => {
    const slug = button.dataset.publishedReport;
    const nextHash = `#reports/${slug}`;
    if (location.hash === nextHash) loadPublication(slug);
    else location.hash = nextHash;
    viewer.scrollIntoView({ block: "start", behavior: "auto" });
  }));
  viewer.addEventListener("click", (event) => {
    const jump = event.target.closest("[data-report-jump]");
    if (jump) {
      const target = document.getElementById(jump.dataset.reportJump);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start", behavior: "auto" });
    }
    if (event.target.closest("[data-report-print]")) window.print();
    if (event.target.closest("[data-report-retry]")) loadPublication();
  });
}

bindFeatureControls();
bindEtfTickerDock();
bindMarketOverview();
bindTodayNews();
bindMarketMap();
bindPortfolioBoard();
bindScreenPendingModal();
initResponsiveTables();
bindPublishedReports();
bindSiteModes();
