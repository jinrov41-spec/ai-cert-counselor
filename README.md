# AI 자격증 상담소 — 학원비 내기 전에, AI 6곳에 먼저 물어봤다

**이직·중장년 재취업을 앞두고 학원비를 결제하기 전에 “이 자격증이 진짜 쓸모 있나”를 검색하는 직장인·재취업 준비자가, 광고성 블로그 대신 AI 6곳의 실제 답변 원문과 근거 출처를 나란히 보기 위해 여는 자격증 비교 리포트입니다.**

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
| **근거** | 어디서 나온 말인지 모름 | 출처 유형 9종을 **공공·공식 vs 포털·블로그·언론 vs 커뮤니티·소셜 vs 기타**로 비교 |
| **변화** | 지난달 기사와 이번 달 기사가 섞임 | **측정 주**(매주 일요일 KST 시작)와 **9주 순위 추이**, 직전 주 대비 ▲▼ |
| **시간** | 학원 상담·블로그 5~6개를 읽는 30분 | 카드 한 번 누르고 **5분 점검** |
| **다시 열 이유** | 없음 | 순위는 **매주 바뀝니다**. ★ **찜**한 자격증의 지난주 대비 변동이 맨 위에 뜨고, “이번 주 오른/내린 자격증”이 갱신됩니다 |

**데이터 없이는 성립하지 않는 서비스:** “6개 AI가 각각 무엇을 몇 번째로 꼽았고, 몇 곳이 동의했고, 어디를 인용했는지”는 GenRank의 질문 단위·서비스 단위 집계에서만 나옵니다. 이 리포트의 모든 숫자는 사람이 손으로 적지 않고 **GitHub Actions가 매주 GenRank API v2에서 받아 저장한 스냅샷**에서만 나옵니다.

## 3. 화면 구성 (9가지)

| # | 화면 | 내용 |
|---|---|---|
| 0 | **상황 카드 3장 + 확장 1장** | ① 직장인(승진·이직) ② 코딩 입문(첫 언어) ③ 중장년 재취업 ④ 확장·학원/인강. 카드를 누르면 아래 리포트 전체가 바뀌고, 기본 선택 자격증은 헤드라인의 1순위(최빈값)와 같은 자격증으로 자동 선택됩니다 |
| 결론 | **결제 전 3신호 카드** | 리포트 머리 상단에 3줄 결론 — 행마다 **큰 상태 칩**(●/◐/○ + 한 단어)과 **핵심 숫자 1줄**만 표시: ① AI 합의도(최근 4주 몇 곳·1순위 몇 곳) ② 근거 출처(인용 건수 중 공공·공식 비율 + 유형별 비율) ③ 9주 추이(이번 주 비율·화면 자체 순위 변동·9주 중 등장 주·9주 전 대비). 저장된 스냅샷 데이터만으로 계산하며 새 API 호출은 0회입니다. 표기만 다른 자격증(예: 컴퓨터활용능력 1급 vs 컴퓨터활용능력 자격증)도 함께 안내합니다 |
| ① | **6곳이 가장 먼저 꼽은 자격증** | AI 6곳의 1순위(`entities[0]`)와 상위 1~6위, 비중, 인용 도메인 (기본 펼침) |
| ② | **만장일치 vs 엇갈림** | 4주 집계(`cells_4w`)에서 몇 곳의 AI가 그 자격증을 꺼냈는지 칸으로 표시. “6곳 모두 / 5곳 / 1곳만”. 색 범례는 리스트 위에 있고, 상위 8개 자격증을 먼저 보여 준 뒤 “나머지 6개 자격증 더 보기”(`<details>`)와 카테고리 전체 4주 표(`/matrix`, `<details>` 기본 접힘)로 이어집니다 |
| ③ | **AI별 실제 답변 원문** | 먼저 AI 6곳의 **1순위 칩**(누르면 그 AI의 답변 카드가 열림)만 보이고, 답변에 나온 엔티티 순서 전체·인용 사이트(유형 칩·제목·링크)·`response_text` 원문(마크다운 제목·목록·표·링크를 정리해 표시하고 `utm_*` 추적 파라미터 제거)·측정 시각(KST)은 “AI별 답변 원문·인용 사이트 펼치기”(`<details>` 기본 접힘) 안에 있습니다 |
| ④ | **9주 순위 추이** | SVG 선 그래프(기본 펼침). 종합(6곳 중 몇 %가 꼽았나) / AI별(그 주 답변 순위, 1위가 위) 토글. 이번 주 ▲▼, 9주 전 대비, **카테고리 전체 순위 상위 15**(`previous_rank`, `<details>` 기본 접힘) |
| ⑤ | **함께 나온 조합** | `graph`의 4주 동반 언급 — 상위 3조합 칩만 먼저 보이고, 선택한 자격증과 같이 나온 조합 + 카테고리 인기 조합 전체는 “함께 나온 조합 전체 보기”(`<details>` 기본 접힘) |
| ⑥ | **근거는 어디서 왔나** | `citations`의 출처 유형·서비스별 `by_model` — AI별 출처 구성 막대(기본 펼침), 많이 인용된 사이트 상위 8곳과 유형 분류 기준은 `<details>` 기본 접힘 |
| ⑦ | **찜하기** | `localStorage`에만 저장. 찜한 자격증이 있을 때만 결론 카드 아래에 패널이 나타나고, 다음 주에 다시 열면 “지난주 N위→이번 주 M위 ▲▼”가 표시 |

**텍스트 다이어트 · 접힘**: 블록 머리말 부연은 1짧은 줄로 줄이고, 설명 문장은 “이 리포트 읽는 법”(`<details>` 기본 접힘)과 각 상세 `<details>` 안으로 옮겼습니다. 모바일 390px 문서 높이 **12,108px → 7,523px(-38%)**, 데스크톱 1280px **7,879px → 5,582px(-29%)**, 화면에 바로 보이는 설명 문장 **1,909자 → 798자(-58%)**. 데이터 축(1순위·만장일치·답변 원문·9주 추이·동반 언급·출처 유형·찜)은 접힌 안쪽까지 그대로 유지하며, 모바일에서는 자격증 칩·목차·추이 탭·차트 범례를 가로 스크롤/2열로 압축했습니다.

**결제 전 3신호 계산 규칙** (전부 스냅샷 값만 사용): ① 합의도 = `cells_4w`의 4주 mentioning(6곳 모두/5곳 = ●, 3~4곳 = ◐, 1~2곳 = ○) · ② 근거 출처 = 카테고리 `citations` 유형 응답 중 공공·공식(public+reference) 비중(≥50% = ●, ≥25% = ◐, 그 아래 = ○) · ③ 9주 추이 = `history.derived.weekly` 비율·`week_change` 순위 변동·9주 전 대비(유지·상승 = ●, 정체·혼조/단기 조정 = ◐, 내림 = ○).

**고정 표기**(실제로 스크롤해도 상단에 붙는 띠 + 리포트 머리 + 푸터): `측정 주 {week_label} ({week_start}) · 출처: GenRank.com` / `추천/취업 보장 아님 · 매주 변동되는 AI 응답 통계`. `.issue-bar`는 `<header>` 밖 `body` 직계의 `position: sticky`라 문서 끝까지 상단에 붙고, 모바일(≤640px)에서는 측정 주·출처 한 줄(약 34px)만 남깁니다. 높이는 JS가 `--bar-h`에 반영해 목차 이동(`scroll-margin-top`)과 상황 전환 스크롤 오프셋에 씁니다.

**오류·빈 상태**: 로딩(스피너+문구), 네트워크/HTTP 오류(안내+“다시 불러오기”, 15초 타임아웃), 빈 스냅샷, 이번 주 응답이 없는 AI(“이 질문에 답하지 않음”), 9주 이력 없음, 인용 없음 상태를 각각 문구로 처리합니다.

### 스크린샷

| 모바일 390px 첫 화면 | 모바일 390px 결론 카드 | 데스크톱 1280px 9주 추이 |
|---|---|---|
| ![모바일 첫 화면](docs/screenshots/mobile-390-top.png) | ![모바일 결론 카드](docs/screenshots/mobile-390-report.png) | ![데스크톱](docs/screenshots/desktop-1280-trend.png) |

## 4. 쓰는 순서 (3줄)

1. 첫 화면에서 **내 상황 카드**(직장인 / 코딩 입문 / 중장년 재취업, 또는 확장 학원·인강)를 누릅니다.
2. 리포트 맨 위 **결제 전 3신호**(① AI 합의도 · ② 근거 출처 · ③ 9주 추이)를 큰 상태 칩과 핵심 숫자로 먼저 보고, **① 첫 추천 → ② 만장일치 vs 엇갈림 → ③ 답변 원문 → ④ 9주 추이** 순서로 확인합니다. 궁금한 자격증 이름을 누르면 리포트 전체와 3신호가 그 자격증을 짚어 줍니다.
3. ④에서 9주 추이와 이번 주 변동을 확인하고, ★을 눌러 **찜**해 두면 다음 주에 다시 열었을 때 지난주 대비 순위 변동이 결론 카드 아래에 뜹니다.

## 5. GenRank API v2 활용 (3축 + 측정 주·출처)

모든 호출은 `GET https://www.genrank.com/api/v2/...` + `Authorization: Bearer <GENRANK_API_KEY>` + `language=ko`. **사이트 화면 스크래핑 없음, 공식 API v2만 사용.**

| 배점 축 | 엔드포인트 | 쓰는 필드 | 화면에서 보이는 곳 |
|---|---|---|---|
| **AI 서비스별 차이** | `GET /questions/{slug}/results?language=ko` | `responses[].entities[]`(나온 순서 `rank`), `response_text`, `citations[]`, `status`, `cells_4w.cells[]`(`mentions`·`trials`), `models[]`(가중치) | ① 첫 추천, ② 만장일치/엇갈림, ③ 답변 원문 |
| **AI 서비스별 차이** | `GET /categories/{key}/matrix?language=ko&limit=15` | `surfaces[]`, `rows[].cells[].mentions/trials`, `window` | ② “카테고리 전체 4주 표” |
| **순위·변화** | `GET /questions/{slug}/history?language=ko&weeks=9` | `entities[]`, `points[]`(`week_start`, `model_id`, `mentioned`, `rank`) | ④ 9주 추이(종합/AI별), 이번 주 ▲▼, 9주 전 대비 |
| **순위·변화** | `GET /categories/{key}/rankings?language=ko&limit=30` | `rank`, `score`, **`previous_rank`**, `week_start`, `previous_week`, `methodology_version` | ④ 카테고리 전체 순위 상위 15 |
| **출처** | `GET /categories/{key}/citations?language=ko&limit=15&urls=2` | `types[].by_model`(`responses`·`answers`), `domains[].by_model`, `answers[]`(`asked`·`answers`·`cited_answers`) | ⑥ 근거 출처 구성 막대, 많이 인용된 사이트 |
| **동반 언급** | `GET /categories/{key}/graph?language=ko` | `nodes[]`, `edges[]`(`answers`, `surfaces`), `sources.domains[]`, `window` | ⑤ 함께 나온 조합 |
| **측정 주·방법론** | `GET /runs?language=ko&weeks=4`, `GET /methodology?language=ko`, `GET /categories/{key}` | `runs[].week_start/status/completed_at/questions_completed`, `current.version`·`next`, `rollup.weeks_measured/latest_week/methodology_version` | 상단 고정 띠, 리포트 머리, 푸터, 스냅샷 `week_start` 선택 |
| **패널·가중치** | `GET /models?language=ko` | `models[]`(`model_id`, `name`, `provider`, `weight`) | ① 카드의 AI 순서·비중, ②⑥ 막대 기준 |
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

- `data/week-{week_start}.json` 과 `data/week-latest.json`(같은 내용) — `week_start`, `week_label`, `methodology`, `runs`, `models`, `categories{rankings, matrix, graph, citations}`, `scenarios[{question, responses, cells_4w, history, derived}]`, `api_usage`
- AI 답변 원문(`response_text`)·엔티티 순서·인용은 **가공하지 않고 그대로** 저장합니다. 화면에서 원문은 마크다운(제목·목록·표·링크)만 HTML로 정리해 읽기 쉽게 보여 주고, 링크에서는 `utm_*`·`#page` 추적 파라미터만 제거합니다. 4주 셀과 9주 이력은 파일 크기를 줄이려고 인덱스 배열(`[entityIdx, modelIdx, mentions, trials, mean_rank]`, `[weekIdx, entityIdx, modelIdx, mentioned, rank]`)로만 압축했고 값은 원본 그대로입니다.
- `week_change` / `period_change`(화면 자체 참고 순위: 그 주 답변에 꼽은 AI 수 → 평균 순위)는 `derived`에 계산 과정을 남겨 두었고, 화면에 **“화면 자체 참고 순위”**라고 명시합니다. GenRank 공식 카테고리 순위(`rankings`)와 섞지 않습니다.
- 실패 시: 핵심 호출이 재시도 끝에 실패하면 스크립트가 **non-zero로 종료하고 파일을 쓰지 않아** 이전 스냅샷이 그대로 유지됩니다.

## 6. 데이터 규칙 · 한계 · 면책

- **측정 주**: GenRank 주는 일요일 00:00 KST 시작이며 `week_start`는 그 일요일 날짜입니다. 화면은 `/runs`에서 `status: completed`인 가장 최근 전국(ko) 실행의 `week_start`를 측정 주로 씁니다. 현재 스냅샷: **2026-52주 (2026-12-20 측정)**, 방법론 **v7.2**.
- **면책**: 이 리포트는 AI 6곳이 자격증·학원 이름을 얼마나 자주·앞서 언급했는지 집계한 **응답 통계**입니다. **추천·취업·합격을 보장하지 않으며**, 자격증의 가치나 학원의 품질 순위가 아닙니다. GenRank.com이 어떤 자격증·학원을 보증한다는 의미도 아닙니다. AI 추천은 **매주 바뀝니다**.
- **질문 하나의 응답 수 한계**: GenRank는 “질문 하나의 수치는 흐름 참고용, 판단은 카테고리 순위로”라고 안내합니다. 화면에도 같은 한계를 적었습니다.
- **4주 셀(`cells_4w`)**: 각 셀의 `trials`는 주별 4회 시도(4주 창)입니다. 질문에 대한 AI마다 시도 횟수가 같습니다.
- **9주 이력의 주별 비교**: 2026-12-06 측정 주부터 한국어 패널이 8곳(구글 AI Mode·Microsoft Copilot 제외)에서 6곳으로 바뀌었습니다. 그래서 종합 추이 그래프는 **꼽은 AI 수가 아니라 패널 대비 비율(%)**로 그리며, AI별 그래프는 해당 AI가 실제로 답한 주(모델별 `points`)만 선으로 잇고 꼽지 않은 주는 끊어서 표시합니다.
- **3신호 판정**: `결제 전 3신호`는 저장된 스냅샷 값만으로 계산합니다(합의도 = 4주 `cells_4w` mentioning, 근거 = 카테고리 `citations`의 공공·공식 비중, 흐름 = 9주 `weekly` 비율·`week_change` 순위). 별도의 AI 호출·점수 추정이 아니며, 기준이 되는 숫자를 카드 안에 함께 적습니다.
- **이름 표기**: 같은 자격증이라도 AI마다 표기가 다를 수 있습니다(예: `컴퓨터활용능력 1급` vs `컴퓨터활용능력 자격증`). GenRank의 엔티티 해소 결과를 그대로 씁니다. ‘표기 다름’ 태그와 “표기만 다른 이름까지 합치면 N곳” 문구로만 묶어 안내합니다.
- **출처 유형**: GenRank의 9개 유형(public, reference, portal, media, community, social, directory, shopping, other)을 화면에서 4묶음으로 묶었습니다. `portal`에 blog.naver.com·티스토리·브런치 같은 블로그가 포함됩니다. 한 답변이 같은 유형의 사이트를 여러 개 인용해도 유형당 1회로 세기 때문에, 유형별 건수의 합이 답변 수보다 클 수 있습니다(⑥ 막대는 유형 응답의 **구성 비율**로, 옆에 “답변 N건 중 M건이 출처 인용”을 함께 표시).
- **동반 언급**: “함께 나온 조합”은 같은 답변에 같이 나온 횟수이며, “같이 따면 좋다”는 인과·추천이 아닙니다.
- **1위 표시 마크·로고 미사용**: GenRank의 `/mark` 1위 마크나 로고를 쓰지 않았고, “GenRank가 추천·보증한다”는 표현도 쓰지 않습니다.

## 7. 직접 내려받아 실행하기

필요한 것: 저장소와 **정적 파일 서버 하나**(Node·npm 설치·빌드 과정 없음). 키가 없어도 화면은 그대로 열립니다(이미 저장된 `data/week-latest.json`을 읽기 때문).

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
python3 scripts/verify_snapshot.py data/week-latest.json
```

`.env.example`에는 빈 키 이름만 있습니다. 스크립트는 표준 라이브러리만 쓰고, 호출 간 2.1초 간격 + `Retry-After` 대기 + 4회 재시도로 한도·일시 장애를 견딥니다.

## 8. 키 보안 처리 (키는 코드·저장소·브라우저에 없음)

- API 키는 **GitHub Actions 저장소 Secret `GENRANK_API_KEY`**에만 있습니다. 워크플로(`.github/workflows/refresh.yml`)가 실행 중에만 환경변수로 주입합니다.
- 수집 스크립트는 키를 출력·파일 기록·해시 저장하지 않습니다. 스냅샷 검증 스크립트는 저장소·데이터에 `grk_…` 패턴이 있으면 실패합니다.
- **브라우저는 API를 직접 부르지 않습니다**(GenRank API는 CORS 헤더가 없어 브라우저 호출 자체가 불가). 정적 사이트는 `data/week-latest.json` 하나만 읽습니다 → 네트워크 탭에 키·외부 요청 0건.
- `.gitignore`에 `.env`, `.env.*`를 넣었고, 저장소와 커밋 기록에 키 평문이 없는지 검사했습니다(아래 “만든 과정”).
- 서버·로그인·쿠키·외부 분석 도구·외부 폰트·CDN 없음. 유일한 외부 링크는 ③의 인용 원문 링크(사용자가 누를 때만 열림)와 GenRank API 문서 링크입니다.

## 9. 만든 과정 · AI 코딩 도구 사용 범위

- **공모전 기간 커밋**: 2026-12-21 첫 커밋(README·문제정의) → 수집 스크립트·워크플로 → 정적 웹앱(HTML/CSS/JS) → 데이터 스냅샷(Actions 자동 커밋) → 검증·README 다듬기. `git log`에서 그대로 확인할 수 있습니다.
- **AI 코딩 도구**: **Pickle**(Claude 기반 개인 비서 에이전트, 서효진 님의 지시로 동작)을 코드 작성 보조로 사용했습니다 — `scripts/fetch_genrank.py`, `scripts/verify_snapshot.py`, `.github/workflows/refresh.yml`, `index.html`·`styles.css`·`app.js`, 이 README 초안 작성, GenRank API v2 응답 스키마 확인, Playwright 자동 점검. **주제 선택·요구사항 결정·GenRank 참가 등록·API 키 Secret 등록·검수·최종 제출은 참가자(서효진)가 직접** 했고, 데이터는 AI 도구가 아니라 **GenRank.com API v2**에서만 가져옵니다.
- **외부 코드·에셋**: 없음. 차트는 SVG를 직접 손으로 그리고, 아이콘은 유니코드 문자(★, ①~⑥, ▲▼)와 헤더·파비콘용 인라인 SVG 배지(체크 표시)만 씁니다. 폰트는 기기 기본 폰트, 사진 이미지는 없습니다(소셜 미리보기용 `docs/screenshots/og-image.png` 1장 제외). 라이브러리·프레임워크·빌드 도구 0개.
- **자동 검증**: `scripts/verify_snapshot.py`(구조·순위 일관성·1순위↔응답 대조·키 패턴 검사), Playwright로 모바일 390px·360px·데스크톱 1280px에서 콘솔/네트워크 오류 0, 가로 스크롤 0(접힘을 모두 펼친 상태 포함), 고정 띠 `position: sticky` 실측(scrollY 400·2000·5000에서 top=0), 4개 상황 모두 기본 선택 자격증 = 헤드라인 1순위 일치, 모바일 첫 화면(390×844)에 상황 카드 노출, ② 범례 리스트 위 배치, ③ 답변 원문 마크다운·KST 표시, 차트 라벨 겹침 0, 상세 `<details>` 기본 접힘·펼침 동작(③ 1순위 칩 → 해당 답변 열림, ⑤ 자격증 변경 후에도 펼침 유지), 문서 높이·설명 문장 감소 실측을 확인했습니다.

## 10. 출처 · 라이선스

- **데이터 출처**: **Source: GenRank.com** (한국어 화면 표기: **출처: GenRank.com**). GenRank.com Data는 GenRank.com 이용약관 제3조에 따라 출처를 표기하면 제품·리포트에 사용할 수 있으며, 이 저장소는 그중 **질문 4개·카테고리 2개**의 주간 스냅샷만 저장·표시합니다(지수 전체 재배포 아님).
- 데이터 문의·정정: `hello@genrank.com` · API 문서: <https://www.genrank.com/api/v2/docs.md>
- 이 저장소의 코드·문서 라이선스: [MIT](LICENSE) © 서효진. 데이터 자체의 권리는 GenRank.com 및 각 원 출처에 있습니다.
- 저장소·배포물은 결과 발표일(2027-01-19)까지 공개로 유지합니다.
