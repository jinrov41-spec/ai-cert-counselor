# AI 자격증 상담소 — 학원비 내기 전에, AI 6곳에 먼저 물어봤다

**이직·중장년 재취업을 앞두고 학원비를 결제하기 전에 “이 자격증이 진짜 쓸모 있나”를 검색하는 직장인·재취업 준비자가, 광고성 블로그 대신 AI 6곳의 실제 답변 원문과 근거 출처를 나란히 보고, 목표·예산·기간 3탭으로 ‘학원비 결제 판정서’(저장용 PNG 카드 포함)를 받아 결정하기 위해 여는 도구입니다.**

> **학원비를 결제하기 전에 예산과 준비 기간 두 가지만 누르면, AI 6곳의 답으로 지금 결제해도 되는지 판정서와 저장용 카드를 만들어 주는 도구입니다.**

> **배포 주소: https://jinrov41-spec.github.io/ai-cert-counselor/** · **측정 주 2026-52 (2026-12-20) · 출처: GenRank.com** · 추천/취업 보장 아님 · 매주 변동되는 AI 응답 통계
>
> GenRank.com 개발·영상 공모전 2027 · 개발 트랙 출품작 (참가 번호 0045)

![모바일 390px 첫 화면](docs/screenshots/mobile-390-top.png)

---

## 1. 한 문장 요약

같은 자격증 질문을 받은 **AI 6곳(ChatGPT · 네이버 AI 브리핑 · Claude · Gemini · 구글 AI 개요 · 네이버 AI탭)**이 각각 무엇을 1순위로 꼽았고, 서로 얼마나 갈렸고, 그 근거가 공공기관·자격증 기관 사이트인지 블로그·커뮤니티인지, 최근 9주 동안 어떻게 올랐는지를 **상황 카드 하나만 누르면 한 장으로** 보여줍니다. 로그인·입력·서버·개인정보 수집은 0건입니다.

## 2. 지금은 vs 이 서비스로

| | 지금은 | 이 서비스로 |
|---|---|---|
| **검색** | 유튜브·블로그 “유망 자격증 TOP 7” — 대부분 학원 홍보 글을 인용 | GenRank.com API v2로 실제 측정된 **AI 6곳의 답변 원문**과 인용 사이트 |
| **비교** | ChatGPT 한 곳에 물어보거나, 답이 없어 2~3곳에 같은 질문을 반복 | 6곳의 1순위·답변 순서·만장일치/엇갈림을 **나란히 한 화면**에서 비교 |
| **근거** | 어디서 나온 말인지 모름 | ② 근거 신호는 **이번 주 이 질문 답변 6곳의 인용**(`responses[].citations[]`)으로 계산 — 예: 학원·인강 23건 중 공공·공식 0건(0%) · 직장인 23건 중 3건(13%) — ⑥에서는 카테고리 4주 출처 유형 9종을 비교 |
| **판정** | 결제 전엔 비교표만 보고 “내 형편엔 어떤가”를 스스로 판단 | 목표(상황 카드) → **예산 1탭 → 기간 1탭** → `지금 결제 OK / 무료·국비부터 / 한 주 더 지켜보기 / 재확인 필요` **판정 + 1080×1350 PNG 카드 저장** (`<dialog>` 바텀시트) |
| **검증** | 화면 숫자가 어느 API 응답에서 왔는지 확인할 자료가 없음 | **데이터 검증 4층**: `data/raw/2026-12-20/` 25개 API 응답 원문(키 제외, ETag·SHA-256) · `scripts/verify_snapshot.py` **136/136 자동 검사** · `data/verification.txt` · 리포트 하단 「데이터 검증」 접힘(화면 숫자 ↔ API 원본 대조표 8행 + 링크) |
| **변화** | 지난달 기사와 이번 달 기사가 섞임 | **측정 주**(매주 일요일 KST 시작)와 **9주 순위 추이**, 직전 주 대비 ▲▼ |
| **시간** | 학원 상담·블로그 5~6개를 읽는 30분 | 카드 한 번 누르고 **5분 점검** |
| **다시 열 이유** | 없음 | 순위는 **매주 바뀝니다**. ★ **찜**한 자격증의 지난주 대비 변동이 맨 위에 뜨고, “이번 주 오른/내린 자격증”이 갱신됩니다 |

**데이터 없이는 성립하지 않는 서비스:** “6개 AI가 각각 무엇을 몇 번째로 꼽았고, 몇 곳이 동의했고, 어디를 인용했는지”는 GenRank의 질문 단위·서비스 단위 집계에서만 나옵니다. 이 리포트의 모든 숫자는 사람이 손으로 적지 않고 **GitHub Actions가 매주 GenRank API v2에서 받아 저장한 스냅샷**에서만 나옵니다.

## 3. 화면 구성 (11가지)

| # | 화면 | 내용 |
|---|---|---|
| 0 | **상황 카드 3장 + 확장 1장** | ① 직장인(승진·이직) ② 코딩 입문(첫 언어) ③ 중장년 재취업 ④ 확장·학원/인강. 모바일에서는 2×2 그리드로 압축된 2줄 카드마다 **다수 1순위 자격증 + 실제 동의한 AI 수(N/6곳 1픽)**만 표시합니다(예: “컴퓨터활용능력 1급 · 4/6곳 1픽 · 합쳐 6곳”, “2/6곳 1픽 · 공동 2개”). 카드를 누르면 아래 리포트 전체가 바뀌고, 기본 선택 자격증은 헤드라인의 1순위(최빈값)와 같은 자격증으로 자동 선택됩니다 |
| 결론 | **결제 전 3신호 카드** | 리포트 머리 상단에 **각 행 1줄** 결론 — 행마다 **큰 상태 칩**(●/◐/○ + ①/②/③ + 상태어)과 **핵심 숫자 1줄**: ① `4주 언급 만장일치`/`4주 언급 5/6곳` (숫자는 `1순위 4/6곳 · 합쳐 6곳`처럼 1순위 합의를 앞세움) ② `근거 공공·공식 위주`/`블로그·포털 위주` + **`이번 주 답변 인용 23건 중 3건(13%)`**(이번 주 이 질문 답변 6곳의 `responses[].citations[]` 기준) ③ `유지·상승`/`단기 조정` + `67% · 2→4위 ▼2 · 9주 중 9주`. 바로 아래 **“그래서” 한 문장**으로 세 신호를 엮어 “공식 기관에서 확인”까지 안내합니다. 카드 맨 아래 **44px 전폭 버튼 `학원비 결제 판정서 받기 — 예산·기간 2탭 →`**. 저장된 스냅샷 데이터만으로 계산하며 새 API 호출은 0회입니다. 표기만 다른 자격증(예: 컴퓨터활용능력 1급 vs 컴퓨터활용능력 자격증)도 함께 안내합니다 |
| ① | **6곳이 가장 먼저 꼽은 자격증** | **6행 리스트**(기본 닫힘): AI 이름 + 1순위 자격증 1줄. 행을 누르면 그 AI의 모델명·비중, 2~6위, 인용 도메인, “이 AI 답변 원문 보기 ↓”(③의 해당 답변으로 이동)가 열립니다 |
| ② | **4주 만장일치 vs 엇갈림** | 4주 집계(`cells_4w`)에서 몇 곳의 AI가 그 자격증을 꺼냈는지 6칸으로 표시하고 배지는 `6/6`·`5/6`·`1/6` 형식. 색 범례는 리스트 위(모바일 3×2 약칭), 상위 **5행**을 먼저 보여 주고 “전체 14개 · 카테고리 4주 표 보기 10행×6곳” `<details>`(기본 접힘) 안에 나머지 자격증과 카테고리 전체 4주 표(`/matrix`)를 합쳐 넣었습니다 |
| ③ | **AI별 실제 답변 원문** | **1행 접힘**(`<details>` 기본 접힘) “AI 6곳 답변 원문·인용 23건 보기”. 열면 AI별 답변 카드가 나오고 **한 번에 1곳씩만 열리는 아코디언**입니다. 답변에 나온 엔티티 순서 전체·인용 사이트(유형 칩·제목·링크)·`response_text` 원문(마크다운 제목·목록·표·링크를 정리해 표시하고 `utm_*` 추적 파라미터 제거, 링크 텍스트 안의 대괄호도 처리)·측정 시각(KST)이 들어 있습니다 |
| ④ | **9주 순위 추이** | SVG 선 그래프(기본 펼침). `6곳 중 %`(종합) / AI별(그 주 답변 순위, 1위가 위) 칩 토글. 범례는 1줄 가로 스크롤(선택한 자격증이 먼저), 이번 주 ▲▼는 **두 줄 텍스트**(▲ 올랐어요 / ▼ 내렸어요), **카테고리 전체 순위 상위 15**(`previous_rank`, `<details>` 기본 접힘) |
| ⑤ | **함께 나온 조합** | `graph`의 4주 동반 언급 — 상위 3조합 칩을 1줄로 먼저 보이고, 선택한 자격증과 같이 나온 조합 + 카테고리 인기 조합 전체는 “함께 나온 조합 전체 보기”(`<details>` 기본 접힘) |
| ⑥ | **근거는 어디서 왔나** | `citations`의 출처 유형·서비스별 `by_model`(카테고리 4주 집계) — **AI별 1줄 행**(AI 이름 · 구성 막대 · 상위 2그룹 비율. 전체 비율과 “답변 N건 중 M건 인용”은 title). 많이 인용된 사이트 상위 8곳 접힘 안 첫 줄에 **이번 주 이 질문 답변 기준: 인용 23건 중 공공·공식 3건(13%) · 공공·공식 인용 AI: ChatGPT 3건 · 나머지 5곳 0건**을 따로 적어 카테고리 4주 집계와 구분합니다 |
| ⑦ | **찜하기** | `localStorage`에만 저장. 찜한 자격증이 있을 때만 결론 카드 아래에 패널이 나타나고, 다음 주에 다시 열면 “지난주 N위→이번 주 M위 ▲▼”가 표시 |
| ⑧ | **학원비 결제 판정서** | 결론 카드의 `학원비 결제 판정서 받기 — 예산·기간 2탭 →` 버튼을 누르면 `<dialog>` 바텀시트(문서 높이 +0, 최대 90vh 내부 스크롤)가 열립니다. **목표 칩 4개**(상황 전환·기본 자격증 자동 선택) · **예산 3칩**(`0원 · 무료/국비` / `10~30만원` / `40만원 이상`) · **기간 3칩**(`이번 달 안에` / `3개월 이내` / `6개월 이상`)을 고르면 **판정 스탬프 + 해설 1줄 + 3신호 근거 3줄 + 다음 할 일 + 대안 조건 힌트**가 나옵니다. `PNG 카드 저장`은 **1080×1350 Canvas 카드를 직접 그려**(외부 라이브러리·폰트·이미지 0) 파일명 `결제판정서_2026-52_{자격증}.png`로 내려받고 미리보기를 띄웁니다. `공유`는 Web Share API(파일 공유가 되면 카드 파일, 안 되면 링크 복사). Esc·닫기 버튼·바깥 누르기로 닫히고 포커스는 버튼으로 돌아옵니다 |
| ⑨ | **데이터 검증** | 리포트 ⑥ 아래 접힘(`details.verify`) — 요약줄 `데이터 검증 — 자동 검사 136/136 통과`. 펼치면 스냅샷 신원(`sha256`·바이트) + **같은 주 체인 5줄**(`/runs`·`measured_at`·`derived.weekly`·화면 띠) + **화면 숫자 ↔ API 원본 대조표 8행**(측정 주·ChatGPT 1순위·1순위 합의·4주 언급·9주 추이·이번 주 답변 인용·카테고리 4주 인용·원본 25개 SHA-256·ETag) + 직접 열기 링크 5개(`week-latest.json`·`verification.txt`·`data/raw/2026-12-20/`·`verify_snapshot.py`·Actions) |

**텍스트 다이어트 · 접힘(3차 업그레이드)**: 2차 리뷰(`research/2026-12-21-cert-counselor-ux-review-v2.md`) 지적을 반영해 중복 문구를 덜어내고, ①을 6행 리스트로, ②를 5행+병합 접힘, ④ ▲▼를 두 줄 텍스트, ⑥을 1줄 행으로 다시 썼습니다. 3차 업그레이드에서는 판정서를 `<dialog>` 오버레이(+0px), 데이터 검증을 `<details>` 접힘(+48px)으로 넣고 모바일 `.report-meta`(고정 띠와 같은 내용)를 숨겨(−31px) 상쇄했습니다. 모바일 390px 문서 높이 **12,108px → 7,523px(2차) → 2,998px(3차) → 3,111px(3차 업그레이드, +3.8%)**, 노출 텍스트(`body.innerText`) **4,761자 → 1,922자 → 1,947자(+1.3%)**, 360px은 3,147px으로 동일 수준이며, 데스크톱 1280px은 3,531px / 2,074자입니다. 「데이터 검증」을 펼치면 4,506px이고, 14px 미만 글자는 노출 텍스트의 **0.67%**, 44px 미만 터치 타깃은 **0개**(판정서 모달 내부 포함), 가로 오버플로·콘솔 오류 **0**입니다. 최상위 탭 없이 단일 스크롤을 유지하며 데이터 축(1순위·만장일치·답변 원문·9주 추이·동반 언급·출처 유형·찜·판정서·검증)은 접힌 안쪽까지 그대로 남아 있습니다.

**결제 전 3신호 계산 규칙** (전부 스냅샷 값만 사용): ① 합의도 = `cells_4w`의 4주 mentioning(6곳 모두 = `4주 언급 만장일치` ●, 5곳 = `4주 언급 5/6곳` ●, 3~4곳 = `4주 언급 엇갈림` ◐, 1~2곳 = `4주 언급 소수` ○) · ② 근거 출처 = **이번 주 이 질문에 대한 6곳 답변의 `responses[].citations[].type` 중 공공·공식(public+reference) 비중**(≥50% = ●, ≥25% = ◐, 그 아래 = ○; 인용 0건 = `이번 주 답변에 인용 없음`) · ③ 9주 추이 = `history.derived.weekly` 비율·`week_change` 순위 변동·9주 전 대비(유지·상승 = ●, 정체·혼조/단기 조정 = ◐, 내림 = ○). ①의 숫자는 ‘1순위로 꼽은 AI 수’를 앞세워 4주 언급 기준과 섞이지 않게 했고, 세 신호는 “그래서” 한 문장으로 묶어 안내합니다. 카테고리 4주 `citations`(37건/73건)는 ⑥ 막대·접힘과 데이터 검증 대조표에 그대로 남습니다.

**학원비 결제 판정서 규칙** (스냅샷 값만 사용 · 새 API 호출 0 · 페이지·README·PNG 카드에 공개):

| 기호 | 입력 | 값 |
|---|---|---|
| **A 합의** | `cells_4w` 4주 언급(AI 수) + `derived.first_picks` 1순위 합의(표기 이형 포함 합) | **2** = 4주 언급 ≥5/6 **그리고** 1순위 합의 ≥4/6 · **1** = 둘 중 하나만(4주 언급 ≥5/6 또는 1순위 합의 ≥3/6) · **0** = 그 외 |
| **B 근거** | 이번 주 이 질문 답변 6곳의 인용(`responses[].citations[].type`) 중 공공·공식(public+reference) 비중 | **good** ≥50% · **mid** ≥25% · **weak** <25% · 인용 0건 none |
| **T 추이** | 3신호 ③ 상태 | **2** = ● 유지·상승/상승 · **1** = ◐ 단기 조정/정체·혼조 · **0** = ○ 내림 |

- 예산 `0원 · 무료/국비` → **무료·국비부터** — 이 질문 4주 언급에서 이름에 무료·국비 키워드가 있는 후보 상위 3곳(곳수·횟수), 후보 0개면 “공식 기관에서 국비 지원 확인”.
- `A + T ≥ 4` 이고 (`예산 40만원 이상` → `B = good`) → **지금 결제 OK**.
- `A + T ≥ 3` → `예산 40만원 이상` & `B ≠ good` → **재확인 필요** · `기간 6개월 이상` → **한 주 더 지켜보기** · 그 외 → **재확인 필요**.
- 그 외 → **재확인 필요** (“AI 답도 흔들려요 — 다른 후보와 비교”).
- **무료·국비 후보 규칙**(편집 규칙): 자격증·기관 이름이 `/(내일배움카드|국민내일배움|평생학습|K-MOOC|EBS|HRD|고용24|내일센터|일자리\s*지원센터|GSEEK|경기도\s*지식|무료|국비|장학)/` 에 맞고 4주 언급 > 0인 것(이름 기준 자동 추출 · 실제 수강료를 주장하지 않음).

| 상황 · 기본 자격증 (2026-52주 실값) | A · B · T | `0원 · 무료/국비` | `10~30만원` · 6개월 이상 | `10~30만원` · 이번 달 안에 | `40만원 이상` · 6개월 이상 |
|---|---|---|---|---|---|
| 01 직장인 · 컴퓨터활용능력 1급 | 2 · weak(13%) · 1 | 무료·국비부터 (내일배움카드 2곳·2회) | 한 주 더 지켜보기 | 재확인 필요 | 재확인 필요 |
| 02 코딩 입문 · Python | 2 · weak(6%) · 2 | 무료·국비부터 (후보 0 → 공식 기관 확인) | 지금 결제 OK | 지금 결제 OK | 재확인 필요 (고액 + 근거 6%) |
| 03 중장년 재취업 · 지게차운전기능사 | 1 · weak(17%) · 2 | 무료·국비부터 (내일배움카드 6곳·16회 외 2곳) | 한 주 더 지켜보기 | 재확인 필요 | 재확인 필요 |
| 04 학원·인강 · 에듀윌 | 1 · weak(0%) · 2 | 무료·국비부터 (내일배움카드 5곳·10회 외 2곳) | 한 주 더 지켜보기 | 재확인 필요 | 재확인 필요 |

**고정 표기**(실제로 스크롤해도 상단에 붙는 띠 + 리포트 머리): `측정 주 {week_label} ({week_start}) · 출처: GenRank.com` / `추천/취업 보장 아님 · 매주 변동되는 AI 응답 통계`. `.issue-bar`는 `<header>` 밖 `body` 직계의 `position: sticky`라 문서 끝까지 상단에 붙고, 모바일(≤640px)에서는 측정 주·출처 한 줄(약 32px)만 남깁니다. 높이는 JS가 `--bar-h`에 반영해 앵커 이동(`scroll-margin-top`)과 상황 전환 스크롤 오프셋에 씁니다. 푸터는 주차 중복을 덜어내 1문장 면책 + 방법론·개인정보 1줄 + 링크 1줄로 압축했습니다.

**정적 HTML에도 측정 주를 박아 둡니다**: JavaScript를 실행하지 않는 크롤러는 `index.html` 원문만 읽기 때문에, `#issue-week`(`측정 주 2026-52 (2026-12-20) · 출처: GenRank.com`), `#issue-top`(`제 2026-52호 · 출처: GenRank.com`), `#footer-fine`(`방법론 v7.2 · …`), `<title>`, meta description·og·twitter, `<noscript>`에 실제 측정 주가 들어 있습니다(`측정 주 —` 같은 자리표시자 없음). `scripts/fetch_genrank.py`가 매주 스냅샷을 쓸 때 `update_index_static()`으로 이 정적 텍스트들도 새 주차로 함께 갱신하고, GitHub Actions 실행 중에는 바뀐 `index.html`을 스스로 `git add`해 `refresh.yml`의 주간 커밋에 `data/`와 같이 들어갑니다.

**오류·빈 상태**: 임베드 스냅샷(`data/week-latest.js`)이 없을 때만 로딩(스피너+문구)을 보여 주고, 네트워크/HTTP 오류(안내+“다시 불러오기”, 15초 타임아웃), 빈 스냅샷, 이번 주 응답이 없는 AI(“이 질문에 답하지 않음”), 9주 이력 없음, 인용 없음 상태를 각각 문구로 처리합니다. 평소에는 `data/week-latest.js`를 `<script>`로 동기 로드해 `fetch()`를 기다리지 않고 **0 ms에 첫 리포트**(3신호·①·차트)를 그린 뒤, 백그라운드 `fetch(data/week-latest.json)`으로 최신 스냅샷만 확인합니다(같으면 아무 일도 하지 않음). 이 오류·빈 결과 폴백과 36조합 판정 4종은 Playwright로 실제 재현해 **`data/ui-verification.txt`**(`scripts/verify_ui.py`, 64/64 통과)에 기록했습니다.

### 스크린샷

| 모바일 390px 첫 화면 | 모바일 390px 결론 카드 + 판정서 버튼 | 모바일 390px 판정서 모달 |
|---|---|---|
| ![모바일 첫 화면](docs/screenshots/mobile-390-top.png) | ![모바일 결론 카드](docs/screenshots/mobile-390-report.png) | ![모바일 판정서 모달](docs/screenshots/mobile-390-verdict.png) |

| 모바일 390px 저장용 PNG 카드 (1080×1350) | 모바일 390px 데이터 검증 펼침 | 데스크톱 1280px 9주 추이 |
|---|---|---|
| ![판정서 PNG 카드](docs/screenshots/mobile-390-verdict-card.png) | ![데이터 검증 펼침](docs/screenshots/mobile-390-verify.png) | ![데스크톱](docs/screenshots/desktop-1280-trend.png) |

## 4. 쓰는 순서 (4줄)

1. 첫 화면에서 **내 상황 카드**(직장인 / 코딩 입문 / 중장년 재취업, 또는 확장 학원·인강)를 누릅니다.
2. 리포트 맨 위 **결제 전 3신호**(① AI 합의도 · ② 근거 출처 · ③ 9주 추이)를 1줄 상태 칩과 “그래서” 한 문장으로 먼저 보고, **① 첫 추천 → ② 4주 만장일치 vs 엇갈림 → ③ 답변 원문 → ④ 9주 추이** 순서로 확인합니다. 궁금한 자격증 이름을 누르면 리포트 전체와 3신호가 그 자격증을 짚어 줍니다.
3. **결제 전 3신호 카드 아래 `학원비 결제 판정서 받기 — 예산·기간 2탭 →`** 를 누르고 목표를 확인한 뒤 **예산 1탭 → 기간 1탭**을 고르면 판정 스탬프·근거 3줄·다음 할 일이 나옵니다. `PNG 카드 저장`으로 1080×1350 판정서 카드를 내려받습니다(미리보기 이미지는 길게 눌러 저장도 가능).
4. ④에서 9주 추이와 이번 주 변동을 확인하고, ★을 눌러 **찜**해 두면 다음 주에 다시 열었을 때 지난주 대비 순위 변동이 결론 카드 아래에 뜹니다. 리포트 맨 아래 **「데이터 검증」** 을 펼치면 화면 숫자 ↔ API 원본 대조표와 원본 응답·검증 보고서 링크가 열립니다.

## 5. GenRank API v2 활용 (3축 + 측정 주·출처)

모든 호출은 `GET https://www.genrank.com/api/v2/...` + `Authorization: Bearer <GENRANK_API_KEY>` + `language=ko`. **사이트 화면 스크래핑 없음, 공식 API v2만 사용.**

| 배점 축 | 엔드포인트 | 쓰는 필드 | 화면에서 보이는 곳 |
|---|---|---|---|
| **AI 서비스별 차이** | `GET /questions/{slug}/results?language=ko` | `responses[].entities[]`(나온 순서 `rank`), `response_text`, `citations[]`, `status`, `cells_4w.cells[]`(`mentions`·`trials`), `models[]`(가중치) | ① 첫 추천, ② 만장일치/엇갈림, ③ 답변 원문, **② 근거 신호(이번 주 답변 인용)**, 결제 판정서 |
| **AI 서비스별 차이** | `GET /categories/{key}/matrix?language=ko&limit=15` | `surfaces[]`, `rows[].cells[].mentions/trials`, `window` | ② “카테고리 전체 4주 표” |
| **순위·변화** | `GET /questions/{slug}/history?language=ko&weeks=9` | `entities[]`, `points[]`(`week_start`, `model_id`, `mentioned`, `rank`) | ④ 9주 추이(종합/AI별), 이번 주 ▲▼, 9주 전 대비 |
| **순위·변화** | `GET /categories/{key}/rankings?language=ko&limit=30` | `rank`, `score`, **`previous_rank`**, `week_start`, `previous_week`, `methodology_version` | ④ 카테고리 전체 순위 상위 15 |
| **출처** | `GET /categories/{key}/citations?language=ko&limit=15&urls=2` | `types[].by_model`(`responses`·`answers`), `domains[].by_model`, `answers[]`(`asked`·`answers`·`cited_answers`) | ⑥ 근거 출처 구성 막대, 많이 인용된 사이트, 데이터 검증 대조표 |
| **동반 언급** | `GET /categories/{key}/graph?language=ko` | `nodes[]`, `edges[]`(`answers`, `surfaces`), `sources.domains[]`, `window` | ⑤ 함께 나온 조합 |
| **측정 주·방법론** | `GET /runs?language=ko&weeks=4`, `GET /methodology?language=ko`, `GET /categories/{key}` | `runs[].week_start/status/completed_at/questions_completed`, `current.version`·`next`, `rollup.weeks_measured/latest_week/methodology_version` | 상단 고정 띠, 리포트 머리, 푸터, 스냅샷 `week_start` 선택 |
| **패널·가중치** | `GET /models?language=ko` | `models[]`(`model_id`, `name`, `provider`, `weight`) | ① 행 상세의 AI 이름·비중, ②⑥ 막대 기준 |
| **질문·카테고리 발견** | `GET /categories?language=ko&q=학습`, `q=자격증`, `GET /categories/{key}/questions?language=ko&limit=200` | `categories[].key`, `questions[].slug/text/status/replaced_by` | 상황 카드 ↔ 질문 자동 매칭(질문이 `retired`되면 `replaced_by`를 따라감) |

**수집 대상(질문 4개 · 카테고리 2개만)** — 지수 전체를 다시 배포하지 않는 부분 집합입니다.

| 상황 | 질문 | 카테고리 |
|---|---|---|
| 01 직장인 | `learning-best-general` — “직장인이 따 두면 좋은 자격증 추천해 줘” | `activities-learning` (학습 및 스킬 개발) |
| 02 코딩 입문 | `learning-choose-general` — “코딩 처음 배울 때 어떤 언어가 좋아?” | `activities-learning` |
| 03 중장년 재취업 | `learning-best-general-2` — “중장년 재취업에 도움 되는 자격증 뭐 있어?” | `activities-learning` |
| 04 확장 · 학원/인강 | `education-best-general-3` — “자격증 공부하기 좋은 학원이나 인강 추천해 줘” | `services-education-certification` (공무원 및 자격증 학원) |

**호출 예산**: 1회 갱신 = **25건**(`/models` 1, `/methodology` 1, `/runs` 1, 카테고리 검색 2, 질문 목록 2, 카테고리별 5 × 2 = 10, 질문별 results+history 2 × 4 = 8). 매주 월요일 1회 → **월 약 100~125건**으로 개발 트랙 한도(분당 30 · 하루 1,000 · 월 10,000)의 1% 남짓입니다. **일요일(KST) 실행은 피합니다**(개발 트랙 키도 일요일엔 하루 100건으로 돌아감 → 스케줄은 월요일 09:00 KST).

**스냅샷 저장 구조** (`scripts/fetch_genrank.py` → `data/`):

- `data/week-{week_start}.json` 과 `data/week-latest.json`(같은 내용) — `week_start`, `week_label`, `methodology`, `runs`, `models`, `categories{rankings, matrix, graph, citations}`, `scenarios[{question, responses, cells_4w, history, derived}]`, `api_usage`, `provenance{raw_dir, captured_at, response_count, requests[]}`
- `data/week-{week_start}.js` 와 `data/week-latest.js` — 같은 스냅샷을 `window.__GENRANK_SNAPSHOT__ = {...};`로 심은 파일입니다. `index.html`이 `app.js` 직전에 `<script src="data/week-latest.js"></script>`로 동기 로드해 첫 화면이 네트워크 `fetch()`를 기다리지 않고 즉시(0 ms) 그려지고, `app.js`는 그 뒤 백그라운드 `fetch('data/week-latest.json')`으로 최신 주간 스냅샷인지만 확인합니다(내용이 같으면 다시 그리지 않음). `fetch_genrank.py`가 JSON과 JS 4개 파일을 함께 씁니다.
- **`data/raw/{week_start}/`** — 같은 주 API 응답 **원문 25개 파일**(`01_models.json` … `25_questions__education-best-general-3__history__weeks-9.json`). 응답 본문 바이트를 그대로 저장하고, Authorization 헤더(API 키)는 저장하지 않습니다. 각 파일의 `path`·`query`·`status`·`ETag`·`bytes`·`sha256`·`fetched_at`은 스냅샷의 `provenance.requests[]`에 기록됩니다.
- `data/verification.txt` · `data/verification.js` — `scripts/verify_snapshot.py`가 원본 25개 ↔ 스냅샷 ↔ 화면 숫자를 대조해 **136/136 통과**로 생성하는 보고서와 요약(사이트의 「데이터 검증」 접힘 요약줄이 이 요약을 읽음). 매주 GitHub Actions(`refresh.yml`)가 fetch → verify → `git add data/` 순서로 함께 커밋합니다(`fetch_genrank.py`가 바뀐 `index.html`도 스테이징).
- `data/ui-verification.txt` — `scripts/verify_ui.py`가 실제 Chromium(Playwright)으로 배포본을 조작해 남긴 **UI 검증 보고서(64/64)**: ① JavaScript 미실행 크롤러가 읽는 정적 HTML의 측정 주 ② 4상황 × 예산 3 × 기간 3 = **36조합 판정 4종**(규칙 재계산 대조, 지금 결제 OK 3 · 무료·국비부터 12 · 한 주 더 지켜보기 3 · 재확인 필요 18) ③ 판정 4종 PNG 카드 1080×1350 ④ 빈 결과·API 503 폴백(오류 안내+다시 불러오기 → 복구, 빈 스냅샷 안내, 백그라운드 오류 시 임베드 유지) ⑤ 모바일 390px 가드레일(높이·글자·로딩 0회). `python3 scripts/verify_ui.py https://jinrov41-spec.github.io/ai-cert-counselor/ --out data/ui-verification.txt`로 언제든 다시 만들 수 있습니다(API 키 불필요).
- AI 답변 원문(`response_text`)·엔티티 순서·인용은 **가공하지 않고 그대로** 저장합니다. 화면에서 원문은 마크다운(제목·목록·표·링크)만 HTML로 정리해 읽기 쉽게 보여 주고, 링크에서는 `utm_*`·`#page` 추적 파라미터만 제거합니다. 4주 셀과 9주 이력은 파일 크기를 줄이려고 인덱스 배열(`[entityIdx, modelIdx, mentions, trials, mean_rank]`, `[weekIdx, entityIdx, modelIdx, mentioned, rank]`)로만 압축했고 값은 원본 그대로입니다.
- `week_change` / `period_change`(화면 자체 참고 순위: 그 주 답변에 꼽은 AI 수 → 평균 순위)는 `derived`에 계산 과정을 남겨 두었고, 화면에 **“화면 자체 참고 순위”**라고 명시합니다. GenRank 공식 카테고리 순위(`rankings`)와 섞지 않습니다.
- 실패 시: 핵심 호출이 재시도 끝에 실패하면 스크립트가 **non-zero로 종료하고 파일을 쓰지 않아** 이전 스냅샷이 그대로 유지됩니다.

### 5-1. 데이터 검증 — 화면 숫자 ↔ API 원본 (5분 대조)

화면의 모든 숫자는 `data/week-latest.json` 한 파일에서만 계산합니다. 이 파일은 GitHub Actions가 GenRank API v2에서 받은 **이번 주 응답 원문**(`data/raw/2026-12-20/`, 25개 호출, 키 제외)을 저장하고 값은 그대로 둔 채 배열 인덱스로만 압축한 것이며, `scripts/verify_snapshot.py`가 원본 응답 ↔ 스냅샷 ↔ 화면 숫자를 대조해 `data/verification.txt`에 기록합니다.

```bash
python3 scripts/verify_snapshot.py data/week-latest.json --report data/verification.txt
# → snapshot ok: week 2026-52 (2026-12-20), 4 scenarios, 2 categories, 6 AI surfaces — 136/136 checks passed (report: data/verification.txt, raw: data/raw/2026-12-20)
```

| 화면 숫자 | 엔드포인트 | 필드 | 원본 값 |
|---|---|---|---|
| 측정 주 2026-52 (2026-12-20) · 방법론 v7.2 | GET /runs?weeks=4 · GET /methodology | runs[0].week_start · current.version | 2026-12-20 · 7.2 |
| ① ChatGPT 1순위 컴퓨터활용능력 1급 | GET /questions/learning-best-general/results | responses[openai/gpt-6-luna].entities[rank=1].name | 컴퓨터활용능력 1급 |
| ① 1순위 합의 컴활 1급 4/6곳 (표기 합쳐 6곳) | ↑ | responses[].entities[rank=1].name 집계 | 컴활 1급 4 · 컴활 자격증 2 |
| ② 컴퓨터활용능력 1급 4주 5/6곳·14회 | ↑ | cells_4w.cells (활성 6모델 합) | 14/24 |
| ③ 9주 추이 67% · 4위 | GET /questions/learning-best-general/history?weeks=9 | derived.weekly[8].ranking[bb0a1007…] | 4/6 · rank 4 |
| ② 이번 주 답변 인용 23건 중 공공·공식 3건(13%) | GET /questions/learning-best-general/results | responses[].citations[].type | 3/23 (ChatGPT 3건) |
| ⑥ 카테고리 4주 인용 37건 중 공공·공식 6건(16%) | GET /categories/activities-learning/citations?limit=15&urls=2 | types[].by_model[].responses | 6/37 |
| 원본 응답 25개 SHA-256·ETag | GET 25 endpoints | provenance.requests[] | 25/25 일치 |

네 상황 모두의 대조 행(24행)과 그룹별 검사 수(A 파일·신원 15 · B 원본↔스냅샷 42 · C 스냅샷 내부 39 · D 화면 숫자↔원본 24 · E 무료후보·판정입력 16 = **136**)는 `data/verification.txt`에 있습니다. 같은 표를 배포 화면 하단 **「데이터 검증」** 접힘에서도 열 수 있고, 원본 응답 폴더·스냅샷 JSON·검증 보고서·검증 스크립트·Actions 실행 기록으로 바로 링크됩니다. 미리보기로 스냅샷을 보는 방법: `python3 -m http.server` 후 `/data/week-latest.json` 또는 `/data/verification.txt`.

UI 검증(Playwright 실제 조작)은 `data/ui-verification.txt`에 있습니다:

```bash
python3 scripts/verify_ui.py https://jinrov41-spec.github.io/ai-cert-counselor/ --out data/ui-verification.txt
# → RESULT: 64/64 checks passed — PASS
#   [0] 정적 HTML 측정 주  [1] 36조합 판정 4종  [2] PNG 카드 4종  [3] 빈 결과·API 오류 폴백  [4] 모바일 390px 가드레일
```

- **같은 주라는 체인**: ① Actions `refresh.yml`이 25회 GET → `data/raw/2026-12-20/` ② `/runs`: `week_start 2026-12-20` · `status completed` · run `28667522-4104-43ce-851a-42b1b7158589` · completed `2026-12-19T16:32:51Z` ③ 원본 응답 `week_start 2026-12-20` · `measured_at` 2026-12-20 01:19 KST ④ 스냅샷 `week_start` · `derived.weekly` 마지막 주 == 2026-12-20 ⑤ 화면 상단 띠 “측정 주 2026-52 (2026-12-20)” · 방법론 v7.2 ⑥ `verification.txt` 136/136.
- **인덱스 배열 기준**: `cells_4w.cells`는 8개 모델(구 패널 2곳 포함)을 담고 화면·검증은 `sc.models`의 **활성 6곳만 필터**합니다(예: 컴활 1급 — 8모델 합이 아니라 활성 6모델 합 **14/24**).
- **파생값 숨김 없음**: `first_picks`·`weekly`·`week_change`·`period_change`는 `fetch_genrank.py`가 만든 파생값이며, 검증 스크립트가 원본 응답에서 다시 계산해 일치를 확인합니다.

## 6. 데이터 규칙 · 한계 · 면책

- **측정 주**: GenRank 주는 일요일 00:00 KST 시작이며 `week_start`는 그 일요일 날짜입니다. 화면은 `/runs`에서 `status: completed`인 가장 최근 전국(ko) 실행의 `week_start`를 측정 주로 씁니다. 현재 스냅샷: **2026-52주 (2026-12-20 측정)**, 방법론 **v7.2**.
- **면책**: 이 리포트는 AI 6곳이 자격증·학원 이름을 얼마나 자주·앞서 언급했는지 집계한 **응답 통계**입니다. **추천·취업·합격을 보장하지 않으며**, 자격증의 가치나 학원의 품질 순위가 아닙니다. GenRank.com이 어떤 자격증·학원을 보증한다는 의미도 아닙니다. AI 추천은 **매주 바뀝니다**.
- **질문 하나의 응답 수 한계**: GenRank는 “질문 하나의 수치는 흐름 참고용, 판단은 카테고리 순위로”라고 안내합니다. 화면에도 같은 한계를 적었습니다.
- **4주 셀(`cells_4w`)**: 각 셀의 `trials`는 주별 4회 시도(4주 창)입니다. 질문에 대한 AI마다 시도 횟수가 같습니다.
- **9주 이력의 주별 비교**: 2026-12-06 측정 주부터 한국어 패널이 8곳(구글 AI Mode·Microsoft Copilot 제외)에서 6곳으로 바뀌었습니다. 그래서 종합 추이 그래프는 **꼽은 AI 수가 아니라 패널 대비 비율(%)**로 그리며, AI별 그래프는 해당 AI가 실제로 답한 주(모델별 `points`)만 선으로 잇고 꼽지 않은 주는 끊어서 표시합니다.
- **3신호 판정**: `결제 전 3신호`는 저장된 스냅샷 값만으로 계산합니다(합의도 = 4주 `cells_4w` mentioning, 근거 = **이번 주 답변 6곳의 `responses[].citations[]` 중 공공·공식 비중**, 흐름 = 9주 `weekly` 비율·`week_change` 순위). 별도의 AI 호출·점수 추정이 아니며, 기준이 되는 숫자를 카드 안에 함께 적습니다. 카테고리 4주 `citations` 비중은 ⑥ 막대·접힘과 데이터 검증에 그대로 남습니다.
- **학원비 결제 판정서**: 목표(상황)·예산·기간 3탭으로 계산하는 **규칙 기반 참고 판정**입니다. “지금 결제 OK”는 AI 6곳 답이 흔들리지 않는다는 뜻이지 자격증·학원의 품질이나 합격·취업을 보장하지 않습니다. 예산 구간(`0원 / 10~30만원 / 40만원 이상`)은 **사용자가 고른 예산 밴드**이며 실제 수강료 데이터가 아닙니다(GenRank API에 수강료 없음). 무료·국비 후보는 **이름 키워드 기준 자동 추출**이라는 사실만 표시하고 실제 무료 여부·수강료를 주장하지 않습니다. 규칙표는 위 §3에 그대로 공개했고, `A`·`B`·`T` 입력값을 판정서·PNG 카드에 함께 적습니다. 특정 학원·자격증을 비하하는 표현(“거품”“사기” 등)은 쓰지 않고 공공·공식 인용 건수와 비율만 말합니다.
- **응답 인용의 한계**: `responses[].citations[]`는 **답변 전체**의 인용이지 엔티티별 인용이 아닙니다. 한 답변이 같은 유형의 사이트를 여러 개 인용하면 유형별 합이 답변 수보다 클 수 있습니다. 그래서 ② 근거 신호(이번 주 이 질문 답변 기준)와 ⑥ 막대(카테고리 4주 집계)는 기준이 다르며, ⑥ 접힘 첫 줄과 데이터 검증 표에서 두 숫자를 구분해 표기합니다.
- **이름 표기**: 같은 자격증이라도 AI마다 표기가 다를 수 있습니다(예: `컴퓨터활용능력 1급` vs `컴퓨터활용능력 자격증`). GenRank의 엔티티 해소 결과를 그대로 씁니다. ‘표기 다름’ 태그와 “표기만 다른 이름까지 합치면 N곳” 문구로만 묶어 안내합니다.
- **출처 유형**: GenRank의 9개 유형(public, reference, portal, media, community, social, directory, shopping, other)을 화면에서 4묶음으로 묶었습니다. `portal`에 blog.naver.com·티스토리·브런치 같은 블로그가 포함됩니다. 한 답변이 같은 유형의 사이트를 여러 개 인용해도 유형당 1회로 세기 때문에, 유형별 건수의 합이 답변 수보다 클 수 있습니다(⑥ 막대는 유형 응답의 **구성 비율**로, 행에는 상위 2그룹 비율을 짧은 이름(`포털·블로그` 등)으로 표시하고 전체 비율·“답변 N건 중 M건이 출처 인용”은 title과 접힘 안내에 있습니다).
- **동반 언급**: “함께 나온 조합”은 같은 답변에 같이 나온 횟수이며, “같이 따면 좋다”는 인과·추천이 아닙니다.
- **1위 표시 마크·로고 미사용**: GenRank의 `/mark` 1위 마크나 로고를 쓰지 않았고, “GenRank가 추천·보증한다”는 표현도 쓰지 않습니다.

## 7. 직접 내려받아 실행하기

필요한 것: 저장소와 **정적 파일 서버 하나**(Node·npm 설치·빌드 과정 없음). 키가 없어도 화면은 그대로 열립니다(이미 저장된 `data/week-latest.js`를 동기 로드해 바로 그리고 `data/week-latest.json`을 백그라운드로 확인하기 때문).

```bash
git clone https://github.com/jinrov41-spec/ai-cert-counselor.git
cd ai-cert-counselor
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000 열기 — 끝. (file://로 열면 fetch가 막히므로 http.server 사용)
```

주간 스냅샷을 새로 받으려면(키가 있을 때만):

```bash
export GENRANK_API_KEY=...        # 평문 파일에 저장하지 마세요. .env는 .gitignore 처리됨
python3 scripts/fetch_genrank.py --out-dir data --weeks 9 --min-interval 2.1
python3 scripts/verify_snapshot.py data/week-latest.json --report data/verification.txt
```

`fetch_genrank.py`는 스냅샷 4개 파일과 함께 `data/raw/{week_start}/`에 API 응답 원문 25개를 저장하고 `provenance`를 기록합니다. `verify_snapshot.py`는 원본 25개 ↔ 스냅샷 ↔ 화면 숫자를 대조해 `data/verification.txt`와 `data/verification.js`를 다시 씁니다(API 키·네트워크 불필요).

`.env.example`에는 빈 키 이름만 있습니다. 스크립트는 표준 라이브러리만 쓰고, 호출 간 2.1초 간격 + `Retry-After` 대기 + 4회 재시도로 한도·일시 장애를 견딥니다.

## 8. 키 보안 처리 (키는 코드·저장소·브라우저에 없음)

- API 키는 **GitHub Actions 저장소 Secret `GENRANK_API_KEY`**에만 있습니다. 워크플로(`.github/workflows/refresh.yml`)가 실행 중에만 환경변수로 주입합니다.
- 수집 스크립트는 키를 출력·파일 기록·해시 저장하지 않습니다. 스냅샷 검증 스크립트는 저장소·데이터에 `grk_…` 패턴이 있으면 실패합니다.
- **브라우저는 API를 직접 부르지 않습니다**(GenRank API는 CORS 헤더가 없어 브라우저 호출 자체가 불가). 정적 사이트는 같은 주간 스냅샷인 `data/week-latest.js`(동기 로드)와 `data/week-latest.json`(백그라운드 확인)만 읽습니다 → 네트워크 탭에 키·외부 요청 0건.
- `.gitignore`에 `.env`, `.env.*`를 넣었고, 저장소와 커밋 기록에 키 평문이 없는지 검사했습니다(아래 “만든 과정”).
- 서버·로그인·쿠키·외부 분석 도구·외부 폰트·CDN 없음. 유일한 외부 링크는 ③의 인용 원문 링크(사용자가 누를 때만 열림)와 GenRank API 문서 링크입니다.

## 9. 만든 과정 · AI 코딩 도구 사용 범위

- **공모전 기간 커밋**: 2026-12-21 첫 커밋(README·문제정의) → 수집 스크립트·워크플로 → 정적 웹앱(HTML/CSS/JS) → 데이터 스냅샷(Actions 자동 커밋) → 검증·README 다듬기. `git log`에서 그대로 확인할 수 있습니다.
- **AI 코딩 도구**: **Pickle**(Claude 기반 개인 비서 에이전트, 서효진 님의 지시로 동작)을 코드 작성 보조로 사용했습니다 — `scripts/fetch_genrank.py`, `scripts/verify_snapshot.py`, `.github/workflows/refresh.yml`, `index.html`·`styles.css`·`app.js`, 이 README 초안 작성, GenRank API v2 응답 스키마 확인, Playwright 자동 점검. **주제 선택·요구사항 결정·GenRank 참가 등록·API 키 Secret 등록·검수·최종 제출은 참가자(서효진)가 직접** 했고, 데이터는 AI 도구가 아니라 **GenRank.com API v2**에서만 가져옵니다.
- **외부 코드·에셋**: 없음. 차트는 SVG를 직접 손으로 그리고, 판정서 PNG 카드는 Canvas API로 직접 그리며(외부 라이브러리·폰트·이미지 0), 아이콘은 유니코드 문자(★, ①~⑨, ▲▼)와 헤더·파비콘용 인라인 SVG 배지(체크 표시)만 씁니다. 폰트는 기기 기본 폰트, 사진 이미지는 없습니다(소셜 미리보기용 `docs/screenshots/og-image.png` 1장 제외). 라이브러리·프레임워크·빌드 도구 0개.
- **자동 검증**: `scripts/verify_snapshot.py`(**136/136**: 원본 25개 SHA-256·ETag·바이트 대조, 스냅샷 내부 일관성, 화면 숫자 24행 재계산, 무료 후보·판정 입력 A·B·T), `scripts/verify_ui.py` → **`data/ui-verification.txt` 64/64**(정적 HTML 측정 주, 36조합 판정 4종, PNG 4종, 빈 결과·API 503 폴백·다시 불러오기 복구, 모바일 390px 3,111px/1,947자·로딩 0회), Playwright로 모바일 390px·360px·데스크톱 1280px에서 콘솔/네트워크 오류 0, 가로 스크롤·오버플로 요소 0(접힘을 모두 펼친 상태·판정서 모달 포함), 고정 띠 `position: sticky` 실측, 4개 상황 모두 기본 선택 자격증 = 3신호 헤드라인 = 상황 카드 1순위 자격증 일치, 3신호 각 행 1줄, 모바일 390px 문서 높이 3,111px·노출 텍스트 1,947자(360px 3,147px), 14px 미만 글자 0.67%, 44px 미만 터치 타깃 0개(54개 중), 판정서 모달 열기 전후 문서 높이 동일·`:modal` true·Esc/닫기/배경 클릭 닫힘·포커스 버튼 복귀, **4상황 × 예산 3 × 기간 3 = 36조합 전부 오류 0·판정 4종 모두 출현**(무료·국비 12 · 재확인 18 · 한 주 더 3 · 지금 결제 OK 3), PNG 카드 1080×1350·용량 190KB 이상·파일명에 측정 주·자격증명 포함·미리보기 표시, ② 행 응답 인용 숫자(13%·6%·17%·0%)가 상황마다 다름, 「데이터 검증」 요약 `136/136 통과`·펼침 8행·링크 5개, 첫 프레임 로딩 문구 0회·`.verdict` 즉시 존재, ③ 한 번에 1곳만 열림·①→③ 원문 이동, 중첩 대괄호 마크다운 링크 렌더, 차트 라벨 겹침 보정, 상세 `<details>` 기본 접힘·펼침 동작을 확인했습니다.

## 10. 출처 · 라이선스

- **데이터 출처**: **Source: GenRank.com** (한국어 화면 표기: **출처: GenRank.com**). GenRank.com Data는 GenRank.com 이용약관 제3조에 따라 출처를 표기하면 제품·리포트에 사용할 수 있으며, 이 저장소는 그중 **질문 4개·카테고리 2개**의 주간 스냅샷만 저장·표시합니다(지수 전체 재배포 아님).
- 데이터 문의·정정: `hello@genrank.com` · API 문서: <https://www.genrank.com/api/v2/docs.md>
- 이 저장소의 코드·문서 라이선스: [MIT](LICENSE) © 서효진. 데이터 자체의 권리는 GenRank.com 및 각 원 출처에 있습니다.
- 저장소·배포물은 결과 발표일(2027-01-19)까지 공개로 유지합니다.
