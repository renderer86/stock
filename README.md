# stock

한국·미국 국채 금리, 국내외 종목 시세·차트·기업지표, 뉴스, 공시와 공매도 데이터를
자동 수집해 보여주는 정적 주식 대시보드입니다.

## 대시보드 화면

상단 작업공간 탭에서 수집 결과를 용도별로 확인할 수 있습니다.

- `주시해야 될 종목`: 지정한 12개 관심 종목의 해석과 매출 CAGR·ROIC·PER·PBR 비교
- `가치평가`: ROE·ROA 필터, 적정가 시나리오, DART 주요주주
- `버핏·퀄리티`: 버핏 스타일·퀄리티 팩터 후보의 핵심 지표 비교
- `시장`: 한국·미국 국채 금리, 시장 히트맵
- `국내 수급·공매도`: 투자자별 순매수 차트·종목 순위, 공매도 거래·잔고
- `공시·임원매수`: 자사주·배당·수주·CB 금액 상세, 확인된 임원매수와 후보, 최근 공시
- `미국 시장`: 종목 검색·가격 차트·기술지표, Finnhub 추천·기업지표, FINRA 공매도
- `뉴스·브리핑`: NAVER 뉴스, Gemini 브리핑, SEC 주요 공시
- `포트폴리오`: 보유 종목 전술판, 주식·현금 비중, 종목별 투자 메모
- `데이터 상태`: 생성된 전체 JSON의 기준일·건수·크기·출처

상단의 고정 메뉴 아래에는 8개 주요 시장의 가격·등락률을 한 줄로 표시합니다.
시장을 선택하면 확대 차트가 열리며, 모바일에서는 시장 요약과 메뉴를 가로로 넘겨 봅니다.
헤더에서 국내 종목명·코드를 검색하면 해당 종목의 상세 가치평가로 이동합니다.
가치평가 표에서 종목을 선택하면 종목명과 현재가 아래에 증권사 리포트와 상세 가치 계산이
별도 카드로 보입니다. 네이버 증권에서 수집한 최근 90일 리포트는 종목별 최대 10건으로,
두 건씩 보면서 스크롤하거나 이전·다음 버튼으로 넘길 수 있습니다. 각 행은 원문 PDF로,
첨부 링크가 없을 때는 네이버 상세 페이지로 연결됩니다. PDF 파일은 저장하지 않습니다.
리포트 접기 상태는 이 브라우저에서 다른 종목이나 다음 방문에도 유지됩니다.

가치평가 표에서 종목을 선택하면 `현재가에 필요한 경쟁력`에서 보수·기준·낙관 시나리오를 비교할 수 있습니다.
각 행을 누르고 예상 ROE와 지속기간 N을 바꾸면 현재가에 필요한 기간과 ROE, 연 기대수익률이 갱신됩니다.
비교값은 상세 화면에서만 쓰며 다른 종목을 열거나 새로고침하면 자동값으로 돌아갑니다.
요약 아래의 바로가기로 실적·현금흐름, 10년 재무, 고ROE 지속기간, 적정가 범위, 수익률·투자 비중을 확인합니다.
버핏·퀄리티와 가치평가 표에서 `상세 지표 보기`를 누르면 전체 열을 확인할 수 있습니다.
주시 종목 목록은 가치평가의 ROE·ROA 필터와 관계없이 표시되며, 종목명을 누르면 상세 가치평가로 이동합니다.
매출 CAGR은 확보한 장기 재무 기간의 연평균 매출 성장률이며 계산 기간을 함께 표시합니다.
ROIC는 최근 확보한 연간 재무 기준이며 해당 연도를 함께 표시하고, PER·PBR은 최근 수집 시세 기준입니다.
데이터가 없는 지표는 `N/A`, 입력하지 않은 해석은 `—`로 표시합니다.
모바일의 전체 가치평가 표는 가로로 넘겨 읽으며, 기본 화면에서는 종목별 카드로 표시합니다.
평가 방법과 후보 선정 기준은 펼쳐서 읽을 수 있습니다.

화면 맨 아래에는 KoAct·TIMEFOLIO ETF의 종목명·현재가·등락률이 한 줄로 흐르는
고정 시세 바가 있습니다. 페이지 스크롤이나 작업공간 전환 후에도 계속 표시됩니다.
시세에 마우스를 올리거나 키보드로 링크를 선택하면 흐름이 멈추며, 오른쪽 버튼으로
일시정지·재생할 수 있습니다. 운영체제의 동작 줄이기를 사용하는 경우 정지 상태로 시작합니다.
종목을 누르면 네이버 금융 원문이 열리고, 데스크톱에서는 데이터 수집 기준 시각도 표시합니다.

`뉴스·브리핑`의 오늘의 뉴스는 분야별 5건을 표시하고, `전체 뉴스 보기`로 전체 목록을
확인합니다. `반도체`가 기본 선택이며 `IT`, `미국`, `코스피`, `코스닥`으로 전환할 수 있습니다.
원문 페이지의 Open Graph 이미지를 찾을 수 있는 경우 기사 썸네일도 함께 표시합니다.

국내 수급·공시·미국 시장 등 작업공간은 처음 선택할 때 필요한 JSON만 읽으며, 파일이 아직 생성되지 않은 경우에는
다른 화면을 막지 않고 대기 상태를 표시합니다.

화면 파일(`index.html`, `style.css`, `script.js`, `assets/`)을 수정해 `main`에
푸시하면 `Deploy dashboard page`가 크롤링 없이 기존 JSON으로 GitHub Pages만
배포합니다. 즉시 다시 배포하려면 Actions에서 이 워크플로의 `Run workflow`를
실행합니다. 데이터 갱신은 별도의 `Update market data` 워크플로가 담당합니다.

## 준비

### Python 확인

이 프로젝트는 Python 3.13을 사용합니다. 현재 PC에서는 아래 실행 파일을 사용합니다.

```powershell
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" --version
```

### 의존성 설치

```powershell
cd C:\stock
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" -m pip install -r requirements.txt
```

### API 키 설정

전체 수집을 사용할 때 아래 Repository secrets를 사용합니다.

| 이름 | 용도 | 필수 시점 |
| --- | --- | --- |
| `ECOS_API_KEY` | 한국은행 국내 국채 금리 | 금리 수집 |
| `DART_API_KEY` | OpenDART 지분·주요사항·배당·수주·임원 공시 | 장 마감/전체 수집 |
| `KRX_API_KEY` | KRX 공식 주식·ETF·지수·채권 일별 데이터 | 전체 수집 |
| `KRX_ID`, `KRX_PW` | KRX 로그인 기반 국내 투자자 수급·공매도 | 장 마감/전체 수집 |
| `FINNHUB_API_KEY` | 미국 기업 지표·애널리스트 추천·EPS 서프라이즈 | 전체 수집 |
| `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET` | 국내외 시장 뉴스 검색 | 전체 수집 |
| `GEMINI_API_KEY` | 수집 데이터 기반 AI 브리핑 | 전체 수집 |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | 자동 실행 결과 알림 | 알림 사용 시 |

네이버 금융 시세, FnGuide, FRED CSV, Yahoo Chart, FINRA 공개 데이터에는
별도 API 키가 필요하지 않습니다.

1. [한국은행 ECOS](https://ecos.bok.or.kr/api/)에서 인증키를 발급합니다.
2. [OpenDART](https://opendart.fss.or.kr/)의 `인증키 신청/관리`에서 인증키를 발급합니다.
3. 아래 스크립트를 실행해 로컬 `.env` 파일에 입력합니다.

```powershell
cd C:\stock
.\scripts\setup_api_keys.ps1
```

`run_all.py`, 국채 크롤러, DART 크롤러는 `.env`를 자동으로 읽습니다.
`.env`는 Git에서 제외되며 키 값은 소스와 JSON에 저장하지 않습니다.

## 데이터 한 번에 수집

`run_all.py`가 다음 작업을 순서대로 실행합니다.

1. 한국은행 ECOS·FRED 국채 금리
2. 네이버 금융 KoAct·TIME ETF 현재가/등락률
3. 다우·나스닥·S&P 500·러셀 2000·코스피·코스닥·비트코인·이더리움 2년 차트
4. FINRA 미국 일일 공매도 거래량
5. Nasdaq 전체 미국 종목과 Yahoo 상위 200종목 1년 차트·기술지표
6. Finnhub 상위 100종목 기업지표·추천·EPS 서프라이즈
7. KRX Open API 주식·ETF·지수·국채 일별 데이터
8. KRX 로그인 기반 코스피·코스닥 투자자 수급·공매도
9. 네이버 코스피·코스닥 전 종목 시세·상장주식수와 DART 재무 기반 가치평가 재계산
10. OpenDART 지분, 최근 전체 공시와 자사주·배당·수주·CB·임원매수 상세
11. 네이버 증권 종목 리포트, NAVER 검색 뉴스와 Gemini 시장 브리핑

전체 실행:

```powershell
cd C:\stock
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" run_all.py
```

OpenDART 공시·지분 API를 제외하고 실행 (저장된 DART 재무로 가치평가는 재계산):

```powershell
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" run_all.py --skip-dart
```

중간 작업 하나가 실패해도 해당 데이터의 기존 JSON을 보존하고 이후 수집기와 manifest
생성을 계속 실행합니다. 마지막 `[PIPELINE SUMMARY]`에서 성공·실패·건너뜀 단계를
한 번에 확인할 수 있습니다. GitHub Actions도 부분 실패가 발생하면 성공적으로 갱신된
JSON을 먼저 커밋·배포하고 텔레그램에는 실패 알림을 보냅니다.
각 단계가 30초 이상 실행되면 `[RUNNING]` 생존 로그가 표시됩니다. 특히 네이버 국내
시세 수집은 코스피·코스닥, 필드 묶음, 페이지 진행률과 누적 경과 시간을 5페이지마다
출력하므로 GitHub Actions에서 진행 여부를 바로 확인할 수 있습니다. 네이버 시세 다음에도
저장된 DART 재무 기반 가치평가, OpenDART 공시, 뉴스·AI 브리핑, manifest 작업이 이어지므로 전체 실행의 마지막 단계는
아닙니다.
OpenDART 상세 단계도 배당·수주 원문, 자사주·CB 구조화 API, 임원·주요주주 지분변동의
3단계로 나누어 처리 건수·결과 건수·오류 수·경과 시간을 출력합니다.

### 통합 실행 옵션

```powershell
# 보조 FnGuide 이력이 별도로 필요한 경우에만 수집
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" run_all.py --include-fnguide-history --fnguide-min-roe 15

# 테스트를 위해 FnGuide와 OpenDART 대상을 각각 10개로 제한
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" run_all.py --include-fnguide-history --fnguide-limit 10 --dart-limit 10

# OpenDART 우선 검토 후보만 수집
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" run_all.py --dart-scope priority
```

전체 옵션 확인:

```powershell
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" run_all.py --help
```

주요 옵션:

- `--skip-dart`: OpenDART 수집 생략
- `--skip-rates`: ECOS·FRED 국채 금리 수집 생략
- `--skip-etf-tickers`: 네이버 금융 ETF 브랜드 수집 생략
- `--skip-market-indices`: 주요 지수·가상자산 차트 수집 생략
- `--skip-market-heatmap`: 한·미 종목 섹터 히트맵 수집 생략
- `--skip-finra`: FINRA 미국 공매도 거래량 수집 생략
- `--skip-krx`: KRX Open API와 로그인 기반 수급·공매도 수집 생략
- `--skip-us-market`: Nasdaq·Yahoo 미국시장 수집 생략
- `--skip-sec`: SEC 내부자·13D/G·8-K·IPO 공시 수집 생략
- `--skip-finnhub`: Finnhub 보강 수집 생략
- `--skip-news`: 네이버 증권 종목 리포트와 NAVER 검색 뉴스 수집 생략
- `--skip-ai-briefing`: Gemini 브리핑 생성 생략
- `--us-history-limit`: Yahoo 1년 차트를 받을 미국 상위 종목 수, 기본 200
- `--finnhub-limit`: Finnhub로 보강할 미국 상위 종목 수, 기본 100
- `--sec-limit`: SEC 공시를 확인할 미국 상위 종목 수, 기본 200
- `--etf-brands`: ETF 티커로 수집할 브랜드 목록, 기본 `KoAct TIME`
- `--rates-lookback-days`: 금리의 최근 유효값을 찾을 조회 기간, 기본 21일
- `--include-fnguide-history`: 보조 FnGuide 이력 수집을 명시적으로 실행. 기본 일일 수집과 가치평가는 DART 재무를 사용
- `--fnguide-min-roe`: 보조 FnGuide 수집을 실행할 때 대상의 최소 현재 ROE, 음수이면 필터 해제
- `--min-roa`: FnGuide/OpenDART 대상의 최소 현재 ROA, 기본 7, 음수이면 필터 해제
- `--no-financial-roa-exempt`: 은행·증권·보험 등 금융업 이름 키워드도 ROA 필터 적용
- `--fnguide-limit`: FnGuide 대상 수 제한, `0`이면 제한 없음
- `--dart-scope`: OpenDART 대상 범위 (`roe`, `priority`, `all`)
- `--dart-limit`: OpenDART 대상 수 제한, `0`이면 제한 없음
- `--naver-delay`, `--fnguide-delay`, `--dart-delay`: 각 요청 사이의 대기 시간(초)

## 생성 파일

- `data/market_sum.json`: 네이버 전체 시가총액 데이터
- `data/market_sum_by_roe.json`: ROE 기준 정렬 데이터
- `data/fnguide_roe_history.json`: FnGuide 과거 ROE 데이터
- `data/dart_major_holders.json`: OpenDART 5% 이상 보유 공시 데이터
- `data/treasury_yields.json`: ECOS 한국 국고채 및 FRED 미국 국채 만기별 금리
- `data/naver_etf_brands.json`: 네이버 금융 ETF 브랜드별 현재가와 등락률
- `data/market_indices.json`: 한·미 주요 지수와 비트코인·이더리움 2년 일봉
- `data/market_heatmap.json`: 네이버 국내 업종과 Nasdaq·Yahoo 미국 섹터를 결합한 종목 히트맵
- `data/us_finra_short_volume.json`: FINRA 최신 미국 종목별 장외 공매도 거래량
- `data/us_finra_short_interest.json`: FINRA 최신 격주 종목별 공매도 잔고
- `data/us_market_snapshot.json`: Nasdaq 전체 미국 종목과 Yahoo 상위 종목 차트·기술지표
- `data/us_finnhub.json`: Finnhub 기업지표·추천 추이·EPS 서프라이즈
- `data/krx_openapi.json`: KRX 공식 일별 주식·ETF·지수·국채 데이터
- `data/korea_investor_flow.json`: 코스피·코스닥 개인·외국인·기관 종목별 수급과 일별 추이
- `data/korea_short_selling.json`: 코스피·코스닥 종목별 공매도 거래, 거래비중·잔고 상위 50
- `data/dart_disclosures.json`: 최근 코스피·코스닥 DART 공시와 이벤트 분류
- `data/dart_event_details.json`: 자사주·배당·수주·CB 공시의 금액·수량·비율 상세
- `data/dart_insider_trades.json`: 임원·주요주주 보유증감과 원문에서 확인한 매수 구분
- `data/naver_news.json`: 카테고리별 NAVER 검색 뉴스
- `data/naver_research.json`: 종목별 최신 증권사 리포트, 목표주가·투자의견, 원문 PDF 주소
- `data/ai_market_briefing.json`: 수집 데이터 기반 Gemini 브리핑
- `data/us_sec_filings.json`: SEC 내부자·13D/G·8-K·IPO 공시 메타데이터
- `data/data_manifest.json`: 생성된 JSON의 출처·건수·기준일·파일 크기 목록

FnGuide 파싱 실패 시 아래 디버그 파일이 추가로 생성됩니다.

- `data/fnguide_debug/<code>.html`
- `data/fnguide_debug/<code>.txt`

## 대시보드 실행

브라우저의 `fetch()`로 JSON을 읽기 때문에 `index.html`을 직접 열지 말고 로컬 서버를 실행해야 합니다.

```powershell
cd C:\stock
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" -m http.server 8000
```

브라우저에서 다음 주소로 접속합니다.

```text
http://localhost:8000
```

## 개별 수집

문제 진단이나 특정 단계만 다시 실행할 때 사용합니다.

```powershell
# 한국·미국 국채 금리
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" crawler_treasury_yields.py

# KoAct·TIME ETF (브랜드 인수를 바꾸면 다른 브랜드도 수집)
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" crawler_naver_etf_brands.py KoAct TIME

# 한국·미국 시장 섹터 히트맵
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" crawler_market_heatmap.py

# FINRA 미국 일일 공매도 거래량
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" crawler_finra_short_volume.py

# 미국 전체 종목 + 상위 200종목 1년 차트
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" crawler_us_market.py

# FINRA 격주 공매도 잔고 + SEC 주요 공시
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" crawler_finra_short_interest.py
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" crawler_sec_filings.py

# Finnhub 미국 기업·애널리스트 지표
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" crawler_finnhub_us.py

# KRX 공식 Open API
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" crawler_krx_openapi.py

# KRX 로그인 기반 국내 투자자 수급·공매도
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" crawler_krx_flow_short.py

# 네이버 금융
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" crawler_naver_market_sum.py

# FnGuide
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" crawler_fnguide_roe_history.py

# OpenDART
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" crawler_dart_major_holders.py
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" crawler_dart_disclosures.py
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" crawler_dart_event_details.py

# 종목 리포트(별도 키 불필요)·뉴스·AI 브리핑·텔레그램 시험 알림
python crawler_naver_research.py
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" crawler_naver_news.py
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" crawler_gemini_briefing.py
& "C:\Users\rende\AppData\Local\Programs\Python\Python313\python.exe" telegram_notify.py --status success
```

네이버 시세는 ROE·ROA 제한 없이 코스피·코스닥 전 종목을 수집합니다. 가치평가의 ROE·ROA·EPS·BPS 및 보조 재무값은 저장된 DART 공시로 계산하고, 주가·시가총액·상장주식수는 네이버 전 종목 시세로 매일 갱신합니다. ROE 10% 기준선은 화면 표시 필터입니다.

FnGuide 과거 ROE는 보조 자료가 필요할 때 `--include-fnguide-history`로만 수집하며 가치평가 입력에는 사용하지 않습니다.

OpenDART 지분 보조 API의 기본 대상은 네이버 ROE가 10% 이상인 종목이며, 전 종목 재무제표 수집·가치평가 범위와는 별도입니다. `data/dart_major_holders.json`이 없어도 대시보드는 해당 공시 항목을 비운 상태로 동작합니다.

공시 상세는 미르의 방식처럼 최근 7일 코스피·코스닥 전체 공시를 먼저 수집한 뒤
필요한 보고서만 추가 조회합니다. 배당·수주는 공시 원문 표준 양식을 파싱하고,
자사주·CB는 OpenDART 주요사항보고서 API의 금액·수량·전환가·희석률을 사용합니다.
임원 보유수량 증가는 곧바로 매수로 단정하지 않습니다. 원문에 장내매수·장외매수·
시간외매수가 확인된 경우만 `confirmed_purchase=true`, 나머지는
`purchase_candidate=true`로 저장합니다. `estimated_change_value_krw`는
공시 수량 변화에 현재가를 곱한 참고값이며 실제 거래금액이 아닙니다.

## 현재 대시보드 동작

- 가치평가 표는 `data/market_sum.json`의 코스피·코스닥 전 종목(ETF·ETN 포함)을 시가총액 순으로 100개씩 보여줍니다. 종목명·코드 검색과 정렬은 전체 결과에 적용됩니다.
- `data/valuation_metrics.json`의 재무 검증 결과는 필터와 주의 표시에 사용합니다. 손실·중단영업이익·최근 자본잠식 이력이 있어도 유효한 최신 ROE와 양수인 BPS가 있으면 동일하게 계산합니다. 자료 부족이나 현재 자본 검증 실패 등으로 계산하지 못하는 경우 사유를 표시합니다.
- 기준 ROE에는 실적 ROE를 그대로 사용합니다. 적정가 = BPS × [(1 + ROE) / (1 + 요구수익률)]^N입니다. 필요 N은 같은 식에서 적정가를 현재가로 놓고 역산합니다. PBR 1배 미만에도 동일한 식을 사용하며, 양의 해가 없거나 기간을 하나로 정할 수 없으면 이유를 표시합니다. ROE가 −100% 이하면 양의 자본을 전제로 하는 복리 계산이 불가능합니다.
- 주시 종목 위에서 한국·미국 국채 금리, KoAct ETF, TIME ETF가 각각 한 줄 티커로 흐릅니다.
- 국채 금리는 같은 만기에서 한국과 미국이 연이어 보이도록 배치되며, ETF는 상승 빨강·하락 파랑으로 표시됩니다.
- 거래정지 추정 종목은 흐리게 표시하고 `거래정지` 배지를 붙입니다.
- 테이블 헤더를 클릭해 정렬할 수 있습니다.
- OpenDART 기준 5% 공시, 주요 보유자, 보유비율, 최근 보고일을 표시합니다.
- 보수적·기준·낙관적 ROE와 자체 N으로 적정가 및 장기 추정 연환산 수익률을 보여줍니다.
- 종목표는 자동 추정값을 사용합니다. 예상 N이 필요 N보다 긴 종목이나 기준·보수 시나리오에서 요구수익률을 충족하는 종목을 필터링할 수 있습니다.
- 가치·괴리율 범위는 세 시나리오 계산값의 실제 최솟값·최댓값입니다. 주가 예측 범위·통계적 신뢰구간·보장된 하단이 아니며, 시나리오 이름과 가치 순서가 다르면 확인 문구를 표시합니다. 시장 내재 N은 비교값이고 시나리오 N에 대입하지 않습니다.
- 상세 화면의 비교용 요구수익률은 해당 종목의 세 시나리오와 3년 실적·현금흐름 역산에 사용합니다. 비교값은 저장하지 않으며 `자동값으로 초기화`를 누르면 종목표의 가정으로 돌아갑니다. 예전에 이 브라우저에 저장한 가정과 메모는 B 카드에서 읽을 수 있습니다.
- 포트폴리오는 보유 종목, 비중, 포지션과 메모를 관리하며 가치평가 수익률을 계산하지 않습니다.
- 종목별 실패손실률·계좌 손실예산·검토 비중을 입력해 비중 상한과 계좌 손실을 확인합니다. 입력은 브라우저에 종목별로 저장됩니다.
- 켈리는 동일 평가기간의 상승·하락 폭과 승률을 직접 입력했을 때만 참고값으로 계산하며, 승률 50%나 N 신뢰도 점수를 자동 적용하지 않습니다.

## 자동 수집

DART 10년 재무 패널은 기업별 전체 재무 API 대신 연도별 일괄 ZIP을 우선
사용합니다. ZIP 안의 CFS/OFS 원본 계정 행은 분할 압축 보존하고 계산용 패널은
별도로 생성하며, 벌크에서 빠진 기업·연도만 API로 보완합니다. 최초 구축·최신
연도 갱신·API 보완 실행 방법은
[`docs/dart_bulk_pipeline.md`](docs/dart_bulk_pipeline.md)를 참고하세요.

전 종목 분기 재무는 기존 `crawler_dart_financial_interim.py`에서 ZIP 4종을 먼저
반영한 뒤 부족한 기업만 API로 보완합니다. 기본 한도는 실행당 API 기업 500개,
전체 요청 1,000회, 15분이며 같은 명령으로 이어받습니다. ZIP만 먼저 반영하려면
`python crawler_dart_financial_interim.py --bulk-only`를 실행하세요.
자세한 명령과 체크포인트 구조는
[`docs/dart_quarterly_pipeline.md`](docs/dart_quarterly_pipeline.md)를 참고하세요.

[`.github/workflows/update-market-data.yml`](.github/workflows/update-market-data.yml)이
GitHub Actions에서 다음 일정으로 실행됩니다.

- 평일 08:30 KST: ECOS·FRED 한국/미국 국채 금리
- 화~토요일 08:30 KST: 미국 종목·SEC·Finnhub·FINRA 및 미국 지수·가상자산
- 평일 16:30 KST: 국내 종목·ETF·KRX 수급/공매도·FnGuide·DART·뉴스·AI 브리핑
- 수동 실행: GitHub의 `Actions` → `Update market data` → `Run workflow`

장 마감의 `market-close` 프로필은 미국 수집을 거치지 않습니다. 미국 수집은
`us-open`, 미국 수집과 금리를 함께 실행할 때는 `morning` 프로필을 사용합니다.
월요일 아침은 `rates`, 화~금요일 아침은 `morning`, 토요일 아침은 `us-open`으로
실행해 미국 금요일 장 마감까지 반영합니다. 공통 지수·히트맵 JSON은 해당 지역만
갱신하고 다른 지역의 기존 데이터를 보존합니다. 전체를 한 번에 수집하려면 `all`을
선택합니다. 같은 저장소의 데이터 쓰기는 충돌을 방지하기 위해 순서대로 실행됩니다.

`Update dashboard news`는 전체 크롤링과 분리되어 2시간마다 반도체·IT·미국·코스피·
코스닥 뉴스와 국내 종목 리포트를 갱신합니다. 리포트는 직전 최신 발행일의 전날부터
목록을 다시 조회하고, 기존 원문 주소를 재사용합니다. 수집이 실패하면 직전 파일을 유지합니다.
갱신 후 `Deploy dashboard page`가 기존 시장 데이터와 함께 페이지를 다시 배포합니다.

Gemini 브리핑은 신규 키에서 지원되는 `gemini-3.5-flash-lite`를 기본 모델로 사용하며,
429·일시적인 5xx 응답은 최대 4회까지 지수적으로 재시도합니다.

자동 실행 전에 GitHub 저장소의 `Settings` → `Secrets and variables` →
`Actions` → `New repository secret`에서 다음 이름을 등록합니다.

- `ECOS_API_KEY`
- `DART_API_KEY`
- `KRX_API_KEY`
- `KRX_ID`
- `KRX_PW`
- `FINNHUB_API_KEY`
- `NAVER_CLIENT_ID`
- `NAVER_CLIENT_SECRET`
- `GEMINI_API_KEY`
- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_CHAT_ID`

그리고 `Settings` → `Pages` → `Build and deployment`의 `Source`를
`GitHub Actions`로 한 번 설정합니다.

워크플로는 갱신된 `data/*.json`을 `github-actions[bot]` 이름으로 자동 커밋하고
현재 브랜치에 푸시한 다음, 같은 실행 안에서 갱신된 대시보드를 GitHub Pages에
직접 배포합니다. 위 시각은 수집 시작 예약이며, 수집이 완료된 후 배포합니다.
GitHub 예약 실행 자체는 서버 상황에 따라 수 시간 늦어질 수도 있으므로
국내·미국 수집을 분리해도 정시 시작을 보장하지는 않습니다.
수집 성공·실패 요약은 등록한 Telegram 채팅으로 전송됩니다.

KRX Open API 인증키만 발급받는 것과 각 API 사용 승인은 별개입니다. `krx_openapi.json`에서
특정 데이터셋이 `not_authorized`로 나오면 KRX Open API 사이트에서 해당 서비스의
`API 이용신청`을 추가로 승인받아야 합니다. 종목별 투자자 수급과 공매도는
`KRX_ID`/`KRX_PW` 로그인 세션으로 별도 수집됩니다. 공매도 잔고는 거래소 공개
시차 때문에 거래 데이터보다 기준일이 늦을 수 있으므로 `korea_short_selling.json`의
`transaction_date`와 `balance_date`를 따로 확인해야 합니다.

로컬에서 예약 실행 구성을 실제 네트워크 요청 없이 확인할 수도 있습니다.

```powershell
python scheduled_update.py rates --dry-run
python scheduled_update.py market-close --dry-run
python scheduled_update.py us-open --dry-run
python scheduled_update.py morning --dry-run
python scheduled_update.py all --dry-run
```

## GitHub Pages 배포

GitHub Pages 자체에서는 Python이 실행되지 않지만, 위 GitHub Actions가 Python
크롤러를 실행하고 결과 JSON을 저장소에 커밋한 후 Pages까지 직접 배포합니다.
Pages 배포 소스는 `GitHub Actions`로 설정해야 합니다. `.nojekyll`이 포함되어
있어 정적 파일 그대로 배포됩니다.
