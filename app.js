/* ==========================================================================
   AI 자격증 상담소 — app.js
   Reads data/week-latest.json (GenRank.com API v2 weekly snapshot) and renders
   an editorial comparison report. No server, no login, no analytics.
   ========================================================================== */
(() => {
  'use strict';

  const DATA_URL = 'data/week-latest.json';
  const BOOKMARK_KEY = 'ai-cert-counselor:bookmarks:v1';
  const FETCH_TIMEOUT_MS = 15000;

  const TYPE_LABELS = {
    portal: '포털·블로그',
    social: '소셜',
    community: '커뮤니티',
    directory: '디렉터리',
    shopping: '쇼핑',
    media: '언론',
    reference: '참고자료',
    public: '공공기관',
    other: '기타',
  };
  const GROUPS = [
    { id: 'official', label: '공공·공식', types: ['public', 'reference'], color: '#1f6b4f' },
    { id: 'portal', label: '포털·블로그·언론', types: ['portal', 'media'], color: '#d07a2c' },
    { id: 'community', label: '커뮤니티·소셜', types: ['community', 'social'], color: '#8a5ea8' },
    { id: 'other', label: '기타', types: ['directory', 'shopping', 'other'], color: '#b9b1a2' },
  ];
  const SERIES_COLORS = ['#2a6f97', '#c9643b', '#2e9e4f', '#5b5fbf', '#c79a1e', '#8e6bb0'];
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const state = {
    data: null,
    scenarioId: null,
    cert: null, // { id, name }
    trendMode: 'all',
    bookmarks: loadBookmarks(),
  };

  /* ------------------------------------------------------------------ utils */
  function h(tag, props, ...kids) {
    const node = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'dataset') Object.assign(node.dataset, v);
        else if (k === 'style') { for (const [sk, sv] of Object.entries(v)) node.style.setProperty(sk, sv); }
        else if (k === 'text') node.textContent = v;
        else if (k === 'html') node.innerHTML = v;
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
        else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, String(v));
      }
    }
    append(node, kids);
    return node;
  }
  function append(node, kids) {
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      node.appendChild(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
  }
  function svgEl(tag, attrs = {}, ...kids) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v != null) node.setAttribute(k, String(v));
    }
    append(node, kids);
    return node;
  }
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function formatAnswer(text) {
    return escapeHtml(text).replace(/\*\*([^*\n]{1,120})\*\*/g, '<strong>$1</strong>');
  }
  function fmtDate(iso) {
    if (!iso) return '';
    const d = iso.slice(0, 10);
    return d;
  }
  function shortDate(weekStart) {
    if (!weekStart) return '';
    const [, m, d] = weekStart.split('-');
    return `${Number(m)}/${Number(d)}`;
  }
  function pct(n, d) {
    if (!d) return 0;
    return Math.round((n / d) * 100);
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function josa(word, kind) {
    const s = String(word || '').trim();
    const last = s.slice(-1);
    const code = last.charCodeAt(0);
    let hasBatchim = false;
    if (code >= 0xac00 && code <= 0xd7a3) hasBatchim = ((code - 0xac00) % 28) !== 0;
    else if (/[0-9]/.test(last)) hasBatchim = { '0': true, '1': true, '2': false, '3': true, '4': false, '5': false, '6': true, '7': true, '8': true, '9': true }[last];
    else if (/[a-z]/i.test(last)) hasBatchim = !'aeiouwy'.includes(last.toLowerCase());
    else if (code >= 0x3131 && code <= 0x318e) hasBatchim = true;
    if (kind === 'eul') return hasBatchim ? '을' : '를';
    if (kind === 'i') return hasBatchim ? '이' : '가';
    if (kind === 'eun') return hasBatchim ? '은' : '는';
    if (kind === 'wa') return hasBatchim ? '과' : '와';
    return '';
  }

  /* --------------------------------------------------------------- bookmarks */
  function loadBookmarks() {
    try {
      const raw = localStorage.getItem(BOOKMARK_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter((b) => b && typeof b.name === 'string') : [];
    } catch (_) {
      return [];
    }
  }
  function saveBookmarks() {
    try { localStorage.setItem(BOOKMARK_KEY, JSON.stringify(state.bookmarks)); } catch (_) { /* private mode */ }
  }
  function bookmarkIndex(scenarioId, item) {
    return state.bookmarks.findIndex(
      (b) => b.s === scenarioId && ((item.id && b.id && b.id === item.id) || b.name === item.name)
    );
  }
  function isBookmarked(scenarioId, item) { return bookmarkIndex(scenarioId, item) >= 0; }
  function toggleBookmark(scenarioId, item) {
    const idx = bookmarkIndex(scenarioId, item);
    if (idx >= 0) state.bookmarks.splice(idx, 1);
    else state.bookmarks.push({ s: scenarioId, id: item.id || '', name: item.name });
    saveBookmarks();
    syncStars();
    renderBookmarkPanel();
  }
  function syncStars() {
    document.querySelectorAll('button.star[data-star-scenario]').forEach((btn) => {
      const item = { id: btn.dataset.starId || '', name: btn.dataset.starName || '' };
      const on = isBookmarked(btn.dataset.starScenario, item);
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.textContent = on ? '★' : '☆';
      btn.setAttribute('aria-label', `${on ? '찜 해제' : '찜하기'}: ${item.name}`);
      btn.title = on ? '찜 해제' : '찜하기 (이 브라우저에만 저장)';
    });
  }
  function makeStar(scenarioId, item, extraClass = '') {
    const on = isBookmarked(scenarioId, item);
    const btn = h('button', {
      type: 'button',
      class: `star ${extraClass} ${on ? 'is-on' : ''}`.trim(),
      'aria-pressed': on ? 'true' : 'false',
      'aria-label': `${on ? '찜 해제' : '찜하기'}: ${item.name}`,
      title: on ? '찜 해제' : '찜하기 (이 브라우저에만 저장)',
      dataset: { starScenario: scenarioId, starId: item.id || '', starName: item.name },
      text: on ? '★' : '☆',
    });
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleBookmark(scenarioId, item);
    });
    return btn;
  }

  /* ------------------------------------------------------------ model labels */
  function modelInfo(modelId, apiName) {
    const id = String(modelId || '');
    let label = null;
    let color = '#57534e';
    if (/bing|copilot/i.test(id)) { label = 'Copilot'; color = '#6b7280'; }
    else if (/google-ai-mode/i.test(id)) { label = 'Google AI Mode'; color = '#6b7280'; }
    else if (/naver-ai-overview/i.test(id)) { label = '네이버 AI 브리핑'; color = '#2e9e4f'; }
    else if (/naver-ai-mode/i.test(id)) { label = '네이버 AI탭'; color = '#8e6bb0'; }
    else if (/claude|anthropic/i.test(id)) { label = 'Claude'; color = '#c9643b'; }
    else if (/gemini/i.test(id)) { label = 'Gemini'; color = '#5b5fbf'; }
    else if (/google-ai-overview/i.test(id)) { label = '구글 AI 개요'; color = '#c79a1e'; }
    else if (/openai|gpt/i.test(id)) { label = 'ChatGPT'; color = '#2a6f97'; }
    return {
      modelId: id,
      label: label || apiName || id,
      apiName: apiName || '',
      color,
    };
  }
  function masterModels() {
    return (state.data && state.data.models) || [];
  }
  function modelMeta(modelId) {
    const m = masterModels().find((x) => x.model_id === modelId);
    const info = modelInfo(modelId, m && m.name);
    return { ...info, weight: m ? m.weight : null, provider: m ? m.provider : '' };
  }
  function activeModelsFor(scenario) {
    const ids = new Set((scenario.models || []).map((m) => m.model_id));
    const list = masterModels().filter((m) => ids.has(m.model_id)).map((m) => ({ ...modelMeta(m.model_id), name: m.name }));
    for (const m of scenario.models || []) {
      if (!list.some((x) => x.modelId === m.model_id)) list.push({ ...modelInfo(m.model_id, m.name), name: m.name, weight: m.weight });
    }
    return list;
  }

  /* ----------------------------------------------------------- scenario data */
  function activeScenario() {
    return state.data.scenarios.find((s) => s.id === state.scenarioId) || state.data.scenarios[0];
  }
  function buildContext(sc) {
    const models = activeModelsFor(sc);
    const activeIds = models.map((m) => m.modelId);
    const entityById = new Map((sc.entities || []).map((e) => [e.id, e]));
    const histEntById = new Map(((sc.history && sc.history.entities) || []).map((e) => [e.id, e]));

    // consensus from encoded cells_4w: [entityIdx, modelIdx, mentions, trials, meanRank]
    const cells = (sc.cells_4w && sc.cells_4w.cells) || [];
    const cellModels = (sc.cells_4w && sc.cells_4w.models) || [];
    const per = new Map();
    for (const [ei, mi, mentions, trials, meanRank] of cells) {
      const modelId = cellModels[mi];
      if (!activeIds.includes(modelId)) continue;
      const e = (sc.entities || [])[ei];
      if (!e) continue;
      let row = per.get(ei);
      if (!row) { row = { id: e.id, name: e.name, byModel: {}, total: 0, mentioning: 0 }; per.set(ei, row); }
      row.byModel[modelId] = { mentions, trials, meanRank };
      row.total += mentions;
      if (mentions > 0) row.mentioning += 1;
    }
    const consensus = [...per.values()].sort(
      (a, b) => b.mentioning - a.mentioning || b.total - a.total || a.name.localeCompare(b.name, 'ko')
    );
    const responsesByModel = new Map((sc.responses || []).map((r) => [r.model_id, r]));
    const category = (state.data.categories || {})[sc.category_key] || null;

    const hist = sc.history || { entities: [], models: [], weeks: [], points: [], derived: { weekly: [], week_change: [], period_change: [], panel: {} } };
    const weekly = (hist.derived && hist.derived.weekly) || [];
    const currentWeek = weekly.length ? weekly[weekly.length - 1] : null;
    const prevWeek = weekly.length > 1 ? weekly[weekly.length - 2] : null;
    const weeklyRankById = new Map();
    const weeklyRankByName = new Map();
    if (currentWeek) currentWeek.ranking.forEach((r) => { weeklyRankById.set(r.entity_id, r); weeklyRankByName.set(r.name, r); });
    const prevRankById = new Map();
    const prevRankByName = new Map();
    if (prevWeek) prevWeek.ranking.forEach((r) => { prevRankById.set(r.entity_id, r); prevRankByName.set(r.name, r); });

    return {
      sc, models, activeIds, entityById, histEntById, consensus, responsesByModel, category,
      hist, weekly, currentWeek, prevWeek, weeklyRankById, weeklyRankByName, prevRankById, prevRankByName,
    };
  }
  function ctx() { return buildContext(activeScenario()); }

  function certMatches(item, cert) {
    if (!cert) return false;
    return (item.id && cert.id && item.id === cert.id) || item.name === cert.name;
  }
  function selectCert(item) {
    if (!item || !item.name) return;
    state.cert = { id: item.id || '', name: item.name };
    updateHash();
    renderCertBar();
    updateCertSelection();
  }
  function defaultCertFor(ctxObj) {
    const top = ctxObj.consensus.find((r) => r.mentioning > 0) || ctxObj.consensus[0];
    if (top) return { id: top.id, name: top.name };
    const pick = ctxObj.sc.responses && ctxObj.sc.responses.find((r) => r.entities && r.entities.length);
    if (pick) return { id: pick.entities[0].id || '', name: pick.entities[0].name };
    return null;
  }

  /* ------------------------------------------------------------ static frame */
  function hydrateStatic(data) {
    const week = data.week_start || '';
    const label = data.week_label || '';
    const issue = `측정 주 ${label} (${week}) · 출처: GenRank.com`;
    setText('issue-top', `제 ${label}호 · 측정 주 ${label} (${week}) · 출처: GenRank.com`);
    setText('issue-week', issue);
    setText('footer-attrib', `${issue} · 방법론 v${(data.methodology && data.methodology.current && data.methodology.current.version) || '—'}`);
    setText('fact-week', `${label} (${week})`);
    const models = masterModels();
    setText('fact-models', 'ChatGPT · 네이버 AI(2) · Claude · Gemini · 구글 AI');
    const mv = (data.methodology && data.methodology.current && data.methodology.current.version) || '—';
    setText('fact-source', `GenRank.com API v2 · 방법론 v${mv}`);
    document.title = `AI 자격증 상담소 — 측정 주 ${label} (${week}) · 출처: GenRank.com`;
    setText('footer-fine',
      `측정 주 ${label} (${week}) 측정 · 방법론 v${mv} · 서버·로그인·개인정보 수집 없음. 모든 데이터는 브라우저가 정적 JSON 파일 하나를 읽어 표시합니다. 질문 하나의 응답 수는 적을 수 있어 흐름 참고용이며, 판단은 카테고리 순위표와 함께 보세요.`
    );
  }
  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  /* ------------------------------------------------------------ scenario cards */
  function renderScenarioCards() {
    const grid = document.getElementById('scenario-grid');
    const extGrid = document.getElementById('extended-grid');
    grid.textContent = '';
    extGrid.textContent = '';
    for (const sc of state.data.scenarios) {
      const preview = [];
      const picks = (sc.derived && sc.derived.first_picks) || [];
      for (const p of picks.slice(0, 3)) {
        if (p.first && p.first.name) {
          preview.push(h('span', { class: 'sc-pick' },
            h('b', { text: '1순위' }),
            h('span', { class: 'sc-ai', text: modelMeta(p.model_id).label }),
            h('span', { text: p.first.name })
          ));
        }
      }
      const active = sc.id === state.scenarioId;
      const card = h('button', {
        type: 'button',
        class: `scenario-card ${sc.group === 'extended' ? 'is-extended' : ''} ${active ? 'is-active' : ''}`.trim(),
        dataset: { scenario: sc.id },
        'aria-pressed': active ? 'true' : 'false',
        onclick: () => setScenario(sc.id),
      },
        h('span', { class: 'sc-num', text: sc.number || '' }),
        h('span', { class: 'sc-body' },
          h('span', { class: 'sc-eyebrow', text: sc.eyebrow || '' }),
          h('span', { class: 'sc-label', text: sc.label || sc.headline }),
          h('span', { class: 'sc-q', text: `“${(sc.question && sc.question.text) || sc.headline}”` }),
          h('span', { class: 'sc-preview' }, preview.length ? preview : h('span', { class: 'sc-pick', text: '첫 추천 데이터 준비 중' })),
          h('span', { class: 'sc-cta', text: active ? '보고 있는 중 ●' : '리포트 보기 →' })
        )
      );
      (sc.group === 'extended' ? extGrid : grid).appendChild(card);
    }
  }
  function setScenario(id) {
    if (!state.data.scenarios.some((s) => s.id === id)) return;
    state.scenarioId = id;
    state.trendMode = 'all';
    const c = ctx();
    state.cert = defaultCertFor(c);
    updateHash();
    renderScenarioCards();
    renderReport();
    const reportEl = document.getElementById('report');
    const y = reportEl.getBoundingClientRect().top + window.scrollY - 56;
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  }

  /* ------------------------------------------------------------------ report */
  function renderReport() {
    const reportEl = document.getElementById('report');
    reportEl.setAttribute('aria-busy', 'false');
    reportEl.textContent = '';
    const c = ctx();
    const sc = c.sc;
    const data = state.data;
    const weekLine = `측정 주 ${data.week_label} (${data.week_start})`;

    if (!sc.question || !sc.question.text) {
      reportEl.appendChild(h('div', { class: 'state state-empty' },
        h('p', { class: 'state-title', text: '이번 주는 표시할 리포트가 없어요.' }),
        h('p', { class: 'state-desc', text: '다음 주간 갱신을 기다려 주세요.' })
      ));
      return;
    }

    /* --- head --- */
    const head = h('header', { class: 'report-head' },
      h('p', { class: 'report-kicker', text: `${sc.number || ''} · ${sc.eyebrow || sc.label}` }),
      h('h2', { class: 'report-q', text: `“${sc.question.text}”` }),
      h('p', { class: 'report-meta' },
        h('strong', { text: weekLine }), ' · 출처: GenRank.com · ',
        `방법론 v${sc.methodology_version || '—'} · 4주 집계 창 ${(sc.cells_4w && sc.cells_4w.from_week) || '—'}~${(sc.cells_4w && sc.cells_4w.to_week) || '—'} · AI ${c.models.length}곳`
      )
    );
    reportEl.appendChild(head);

    /* --- insight line --- */
    const insight = buildInsight(c);
    if (insight.length) {
      reportEl.appendChild(h('p', { class: 'report-insight' }, insight.join(' ')));
    }

    /* --- cert bar --- */
    reportEl.appendChild(h('div', { class: 'cert-bar', id: 'cert-bar' }));

    /* --- toc --- */
    reportEl.appendChild(h('nav', { class: 'toc', 'aria-label': '리포트 목차' },
      h('a', { href: '#s1', text: '① 첫 추천' }),
      h('a', { href: '#s2', text: '② 만장일치 vs 엇갈림' }),
      h('a', { href: '#s3', text: '③ 답변 원문' }),
      h('a', { href: '#s4', text: '④ 9주 추이' }),
      h('a', { href: '#s5', text: '⑤ 함께 나온 조합' }),
      h('a', { href: '#s6', text: '⑥ 근거 출처' })
    ));

    reportEl.appendChild(renderSectionPicks(c));
    reportEl.appendChild(renderSectionConsensus(c));
    reportEl.appendChild(renderSectionAnswers(c));
    reportEl.appendChild(renderSectionTrend(c));
    reportEl.appendChild(renderSectionPairs(c));
    reportEl.appendChild(renderSectionCitations(c));

    renderCertBar();
    renderPairs();
    renderTrendVisual();
    syncStars();
    renderBookmarkPanel();
  }

  function buildInsight(c) {
    const sc = c.sc;
    const out = [];
    const picks = (sc.derived && sc.derived.first_picks) || [];
    const firstCounts = new Map();
    for (const p of picks) if (p.first && p.first.name) firstCounts.set(p.first.name, (firstCounts.get(p.first.name) || 0) + 1);
    const topFirst = [...firstCounts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (topFirst) {
      if (topFirst[1] === picks.length && picks.length > 1) out.push(`${picks.length}곳 모두 ‘${topFirst[0]}’${josa(topFirst[0], 'eul')} 1순위로 꼽았습니다.`);
      else if (topFirst[1] >= 2) out.push(`${picks.length}곳 중 ${topFirst[1]}곳이 ‘${topFirst[0]}’${josa(topFirst[0], 'eul')} 1순위로 꼽았습니다.`);
      else out.push(`1순위가 ${firstCounts.size}갈래로 갈렸습니다 — AI마다 첫 추천이 다릅니다.`);
    }
    const changes = ((sc.history && sc.history.derived && sc.history.derived.week_change) || []).filter((m) => m.delta !== 0 && m.mentioned_by > 0);
    const up = changes.filter((m) => m.delta > 0).sort((a, b) => b.delta - a.delta)[0];
    const down = changes.filter((m) => m.delta < 0).sort((a, b) => a.delta - b.delta)[0];
    if (up) out.push(`지난주보다 오른 자격증은 ‘${up.name}’(${up.delta}계단↑).`);
    if (down) out.push(`내린 자격증은 ‘${down.name}’(${Math.abs(down.delta)}계단↓).`);
    return out;
  }

  function renderCertBar() {
    const root = document.getElementById('cert-bar');
    if (!root) return;
    root.textContent = '';
    const c = ctx();
    const top = c.consensus.filter((r) => r.mentioning > 0).slice(0, 8);
    if (!top.length) return;
    root.appendChild(h('span', { class: 'cert-bar-label', text: '자격증별로 보기 — 이름을 누르면 리포트 전체가 그 자격증을 짚어 줍니다' }));
    const chips = h('div', { class: 'cert-chips' });
    for (const row of top) {
      const selected = certMatches(row, state.cert);
      chips.appendChild(h('span', { class: `cert-chip-wrap ${selected ? 'is-selected' : ''}`.trim() },
        h('button', {
          type: 'button', class: 'cert-chip', 'aria-pressed': selected ? 'true' : 'false',
          title: row.name, text: row.name, onclick: () => selectCert({ id: row.id, name: row.name }),
        }),
        makeStar(c.sc.id, { id: row.id, name: row.name })
      ));
    }
    root.appendChild(chips);
  }

  function updateCertSelection() {
    const c = ctx();
    document.querySelectorAll('#report .cons-row, #report .rank-row').forEach((row) => {
      row.classList.toggle('is-selected', certMatches({ id: row.dataset.entityId || '', name: row.dataset.entityName || '' }, state.cert));
    });
    document.querySelectorAll('#report .entity-order li').forEach((li) => {
      li.classList.toggle('is-picked', certMatches({ id: '', name: li.dataset.entityName || '' }, state.cert));
    });
    document.querySelectorAll('#report .legend-item[data-entity-name]').forEach((btn) => {
      btn.classList.toggle('is-picked', btn.dataset.entityName === (state.cert && state.cert.name));
    });
    renderPairs();
    renderTrendVisual();
    syncStars();
  }

  /* ---------------------------------------------------------- ① first picks */
  function renderSectionPicks(c) {
    const sec = h('section', { class: 'block', id: 's1', 'aria-labelledby': 's1-title' });
    sec.appendChild(h('div', { class: 'block-head' },
      h('span', { class: 'block-num', text: '①', 'aria-hidden': 'true' }),
      h('h3', { class: 'block-title', id: 's1-title', text: '6곳이 첫 손으로 꼽은 것' })
    ));
    sec.appendChild(h('p', { class: 'block-dek', text: '같은 질문에 AI 6곳이 각각 무엇을 1순위로 답했는지, 실제 답변에 나온 순서 그대로 비교했습니다.' }));
    const grid = h('div', { class: 'picks-grid' });
    const picks = (c.sc.derived && c.sc.derived.first_picks) || [];
    for (const m of c.models) {
      const p = picks.find((x) => x.model_id === m.modelId);
      const resp = c.responsesByModel.get(m.modelId);
      const card = h('article', { class: 'pick-card', dataset: { model: m.modelId } });
      card.appendChild(h('header', { class: 'pick-head' },
        h('span', { class: 'ai-dot', style: { '--mc': m.color } }),
        h('span', { class: 'ai-name', text: m.label }),
        h('span', { class: 'ai-sub', text: `${m.name || m.apiName}${m.weight != null ? ` · 가중치 ${Math.round(m.weight * 100)}%` : ''}` })
      ));
      if (!p || !p.first || p.status !== 'ok') {
        card.classList.add('is-empty');
        card.appendChild(h('p', { class: 'pick-empty', text: p && p.status === 'empty' ? '이 질문에 답하지 않음' : '이번 주 답변을 받지 못함' }));
        card.appendChild(h('p', { class: 'pick-src', text: p && p.status ? `상태: ${p.status}` : '상태: missing' }));
        grid.appendChild(card);
        continue;
      }
      card.appendChild(h('p', { class: 'pick-first' },
        h('span', { class: 'pick-rank', text: '1순위' }),
        h('strong', { text: p.first.name })
      ));
      const rest = (p.top || []).slice(1, 6);
      if (rest.length) {
        card.appendChild(h('ol', { class: 'pick-rest' },
          rest.map((e) => h('li', {}, h('span', { text: `${e.rank}.` }), e.name))
        ));
      }
      const domains = (p.citation_domains || []).slice(0, 3);
      card.appendChild(h('p', { class: 'pick-src', text: domains.length ? `인용: ${domains.join(' · ')}` : (resp && resp.citations && resp.citations.length ? '' : '인용 출처 없음') }));
      grid.appendChild(card);
    }
    sec.appendChild(grid);
    sec.appendChild(h('p', { class: 'note', text: '1순위는 GenRank가 정리한 각 AI의 이번 주 답변에서 자격증·언어 이름이 처음 나온 순서(entities[].rank=1)입니다. 같은 이름이라도 AI마다 표기가 조금씩 다를 수 있습니다(예: 컴퓨터활용능력 1급 vs 컴퓨터활용능력 자격증).' }));
    return sec;
  }

  /* ---------------------------------------------------- ② consensus / split */
  function renderSectionConsensus(c) {
    const sec = h('section', { class: 'block', id: 's2', 'aria-labelledby': 's2-title' });
    sec.appendChild(h('div', { class: 'block-head' },
      h('span', { class: 'block-num', text: '②', 'aria-hidden': 'true' }),
      h('h3', { class: 'block-title', id: 's2-title', text: '만장일치 vs 엇갈림' })
    ));
    sec.appendChild(h('p', { class: 'block-dek', text: `최근 4주(${(c.sc.cells_4w && c.sc.cells_4w.from_week) || ''}~${(c.sc.cells_4w && c.sc.cells_4w.to_week) || ''}) 이 질문에 대한 AI 6곳의 답변에서, 몇 곳의 AI가 그 자격증을 꺼냈는지 비교합니다. 칸 하나가 AI 한 곳이고, 진한 칸일수록 여러 번 꺼냈습니다.` }));

    const rows = c.consensus.slice(0, 14);
    if (!rows.length) {
      sec.appendChild(h('p', { class: 'state-desc', text: '이 질문은 집계된 자격증이 없어요.' }));
      return sec;
    }
    const list = h('div', { class: 'consensus-list' });
    for (const row of rows) {
      const badge = badgeFor(row.mentioning, c.models.length);
      const rowEl = h('div', {
        class: `cons-row ${certMatches(row, state.cert) ? 'is-selected' : ''}`.trim(),
        dataset: { entityId: row.id, entityName: row.name },
      },
        h('div', { class: 'cons-name' },
          h('button', { type: 'button', class: 'entity-link', text: row.name, title: `${row.name} 자세히 보기`, onclick: () => selectCert({ id: row.id, name: row.name }) }),
          makeStar(c.sc.id, { id: row.id, name: row.name })
        ),
        h('div', { class: 'cons-cells', 'aria-hidden': 'true' },
          c.models.map((m) => {
            const cell = row.byModel[m.modelId] || { mentions: 0, trials: 0 };
            const on = cell.mentions > 0;
            const alpha = cell.trials ? clamp(cell.mentions / cell.trials, 0.25, 1) : 0.5;
            return h('span', {
              class: `cell ${on ? 'is-on' : ''}`.trim(),
              style: { '--mc': m.color, '--a': alpha.toFixed(2) },
              title: `${m.label}: ${cell.mentions}회 / ${cell.trials}회`,
            });
          })
        ),
        h('span', { class: `cons-badge ${badge.cls}`, text: badge.text })
      );
      list.appendChild(rowEl);
    }
    sec.appendChild(list);

    const legendRow = h('p', { class: 'note' },
      h('span', { text: '칸 순서: ' }),
      c.models.map((m, i) => h('span', {}, h('span', { class: 'ai-dot', style: { '--mc': m.color, display: 'inline-block', width: '8px', height: '8px', margin: '0 3px 0 0' } }), `${m.label}${i < c.models.length - 1 ? ' · ' : ''}`))
    );
    sec.appendChild(legendRow);

    // Category-wide matrix (4-week, all questions in the category)
    if (c.category && c.category.matrix && c.category.matrix.rows && c.category.matrix.rows.length) {
      const mx = c.category.matrix;
      const surfaces = mx.surfaces || [];
      const details = h('details', { class: 'more' },
        h('summary', {}, h('span', {}, '카테고리 전체 4주 매트릭스 보기 ', h('small', { text: `‘${c.category.name_ko}’ 질문 전체 합산 · ${mx.window ? mx.window.from_week + '~' + mx.window.to_week : ''}` })))
      );
      const body = h('div', { class: 'more-body' });
      body.appendChild(h('div', { class: 'mx-models' },
        h('span', { text: '' }),
        surfaces.map((s) => h('span', { text: modelInfo(s.model_id, s.name).label, title: s.name }))
      ));
      for (const r of mx.rows.slice(0, 10)) {
        const rowEl = h('div', { class: 'mx-row' }, h('span', { class: 'mx-name', text: r.name, title: r.name }));
        surfaces.forEach((s, i) => {
          const cell = (r.cells || [])[i] || { mentions: 0, trials: 0 };
          const cls = cell.mentions === 0 ? 'is-zero' : cell.mentions >= 8 ? 'is-hi' : cell.mentions >= 4 ? 'is-mid' : '';
          rowEl.appendChild(h('span', { class: `mx-val ${cls}`.trim(), title: `${modelInfo(s.model_id, s.name).label}: ${cell.mentions}회 / ${cell.trials}회`, text: String(cell.mentions) }));
        });
        body.appendChild(rowEl);
      }
      body.appendChild(h('p', { class: 'note', text: '숫자는 4주 동안 그 AI의 답변에 이름이 나온 횟수입니다. 한 AI의 시도 횟수(trials)는 모든 행이 같습니다.' }));
      details.appendChild(body);
      sec.appendChild(details);
    }
    return sec;
  }
  function badgeFor(mentioning, total) {
    if (mentioning >= total) return { cls: 'is-all', text: `${total}곳 모두` };
    if (mentioning >= Math.ceil(total * 2 / 3)) return { cls: 'is-most', text: `${mentioning}곳` };
    if (mentioning >= 2) return { cls: 'is-some', text: `${mentioning}곳` };
    if (mentioning === 1) return { cls: 'is-one', text: '1곳만' };
    return { cls: '', text: '0곳' };
  }

  /* ------------------------------------------------------- ③ answer texts */
  function renderSectionAnswers(c) {
    const sec = h('section', { class: 'block', id: 's3', 'aria-labelledby': 's3-title' });
    sec.appendChild(h('div', { class: 'block-head' },
      h('span', { class: 'block-num', text: '③', 'aria-hidden': 'true' }),
      h('h3', { class: 'block-title', id: 's3-title', text: 'AI별 실제 답변 원문 펼쳐보기' })
    ));
    sec.appendChild(h('p', { class: 'block-dek', text: 'GenRank가 측정한 그 주의 실제 AI 답변입니다. 답변에 나온 이름 순서, 인용한 사이트, 원문을 그대로 펼쳐 볼 수 있습니다.' }));
    const wrap = h('div', { class: 'answers' });
    for (const m of c.models) {
      const resp = c.responsesByModel.get(m.modelId);
      if (!resp) {
        wrap.appendChild(h('div', { class: 'pick-card is-empty' }, h('p', { class: 'pick-empty', text: `${m.label}: 이번 주 답변 없음` })));
        continue;
      }
      const ok = resp.status === 'ok';
      const ents = (resp.entities || []).slice().sort((a, b) => (a.rank || 99) - (b.rank || 99));
      const first = ents[0];
      const det = h('details', { class: 'answer-card', dataset: { model: m.modelId } });
      det.appendChild(h('summary', { class: 'answer-summary' },
        h('span', { class: 'ai-dot', style: { '--mc': m.color } }),
        h('span', { class: 'answer-ai' }, `${m.label}`, h('small', { text: `${m.name || m.apiName}${m.weight != null ? ` · ${Math.round(m.weight * 100)}%` : ''}` })),
        h('span', { class: 'answer-top' }, first ? [h('b', { text: '1순위' }), first.name] : '답변 없음'),
        h('span', { class: 'chev', text: '+' })
      ));
      if (!ok) {
        det.appendChild(h('p', { class: 'answer-empty', text: resp.status === 'empty' ? '이 AI는 이 질문에 답하지 않았습니다(empty).' : `답변 상태: ${resp.status || 'unknown'}` }));
        wrap.appendChild(det);
        continue;
      }
      const body = h('div', { class: 'answer-body' });
      body.appendChild(h('div', { class: 'answer-block' },
        h('h4', { text: `답변에 나온 순서 (${ents.length}개)` }),
        h('ol', { class: 'entity-order' }, ents.map((e) => h('li', { class: certMatches({ id: e.id, name: e.name }, state.cert) ? 'is-picked' : '', dataset: { entityName: e.name } }, h('b', { text: String(e.rank) }), e.name)))
      ));
      const cites = resp.citations || [];
      if (cites.length) {
        body.appendChild(h('div', { class: 'answer-block' },
          h('h4', { text: `이 AI가 인용한 곳 (${cites.length}개)` }),
          h('ul', { class: 'cite-list' }, cites.map((ct) => h('li', {},
            h('span', { class: 'type-chip', text: TYPE_LABELS[ct.type] || ct.type || '유형 없음' }),
            h('a', { href: ct.url, target: '_blank', rel: 'noopener noreferrer', text: ct.domain || ct.url }),
            ct.title ? h('span', { style: { color: 'var(--muted)', fontSize: '11.5px' }, text: `— ${ct.title}` }) : null
          )))
        ));
      } else {
        body.appendChild(h('div', { class: 'answer-block' }, h('h4', { text: '인용한 곳' }), h('p', { class: 'note', style: { marginTop: '0' }, text: '이 답변에는 인용 링크가 기록되지 않았습니다.' })));
      }
      body.appendChild(h('pre', { class: 'answer-text', html: formatAnswer(resp.response_text || '(원문 없음)') }));
      body.appendChild(h('p', { class: 'answer-foot', text: `측정 ${resp.measured_at ? resp.measured_at.replace('T', ' ').slice(0, 16) + ' UTC' : '—'} · 경로 ${resp.route || '—'} · 상태 ${resp.status}` }));
      det.appendChild(body);
      wrap.appendChild(det);
    }
    sec.appendChild(wrap);
    sec.appendChild(h('p', { class: 'note', text: '답변 원문은 GenRank API가 저장한 측정 시점의 텍스트를 그대로 옮겼습니다. 한 질문의 응답 수가 적을 수 있어 흐름 참고용으로 보시고, 중요한 결정은 각 자격증 기관의 공식 안내로 확인하세요.' }));
    return sec;
  }

  /* ------------------------------------------------------------ ④ 9-week trend */
  function renderSectionTrend(c) {
    const sec = h('section', { class: 'block', id: 's4', 'aria-labelledby': 's4-title' });
    sec.appendChild(h('div', { class: 'block-head' },
      h('span', { class: 'block-num', text: '④', 'aria-hidden': 'true' }),
      h('h3', { class: 'block-title', id: 's4-title', text: '9주 순위 추이' })
    ));
    sec.appendChild(h('p', { class: 'block-dek', text: '최근 9주 동안 이 질문의 답변에서 자격증이 얼마나 자주, 몇 번째로 나왔는지 봅니다. AI별로 따로 볼 수도 있습니다.' }));

    const controls = h('div', { class: 'trend-controls', id: 'trend-controls' });
    const rowAll = h('div', { class: 'seg-row', role: 'tablist', 'aria-label': 'AI별 추이 선택' },
      h('span', { class: 'seg-label', text: '종합' }),
      h('button', { type: 'button', class: 'seg-btn', role: 'tab', dataset: { mode: 'all' }, 'aria-selected': 'true', text: '패널 중 몇 %가 꼽았나', onclick: () => setTrendMode('all') }),
      h('span', { class: 'seg-label', text: 'AI별' }),
      c.models.map((m) => h('button', {
        type: 'button', class: 'seg-btn', role: 'tab', dataset: { mode: m.modelId }, 'aria-selected': 'false',
        onclick: () => setTrendMode(m.modelId),
      }, h('span', { class: 'ai-dot', style: { '--mc': m.color } }), m.label))
    );
    controls.appendChild(rowAll);
    sec.appendChild(controls);

    sec.appendChild(h('div', { class: 'chart-card' },
      h('div', { id: 'trend-visual' })
    ));

    // movers
    const changes = ((c.sc.history && c.sc.history.derived && c.sc.history.derived.week_change) || []);
    const up = changes.filter((m) => m.delta > 0 && m.mentioned_by > 0).sort((a, b) => b.delta - a.delta || a.rank - b.rank).slice(0, 6);
    const down = changes.filter((m) => m.delta < 0 && m.mentioned_by > 0).sort((a, b) => a.delta - b.delta || a.rank - b.rank).slice(0, 6);
    const movers = h('div', { class: 'movers-grid' });
    movers.appendChild(moverCard('이번 주 올랐어요', up, 'is-up', c));
    movers.appendChild(moverCard('이번 주 내렸어요', down, 'is-down', c));
    sec.appendChild(movers);

    // 9-week change sentence
    const pc = ((c.sc.history && c.sc.history.derived && c.sc.history.derived.period_change) || []).filter((m) => m.delta !== 0 && m.mentioned_by > 0);
    if (pc.length && c.hist.weeks && c.hist.weeks.length > 1) {
      const pUp = pc.filter((m) => m.delta > 0).sort((a, b) => b.delta - a.delta)[0];
      const pDown = pc.filter((m) => m.delta < 0).sort((a, b) => a.delta - b.delta)[0];
      const parts = [];
      if (pUp) parts.push(`9주 전(${shortDate(c.hist.weeks[0])})보다 가장 많이 오른 자격증은 ‘${pUp.name}’(${pUp.base_rank}위→${pUp.rank}위).`);
      if (pDown) parts.push(`가장 많이 내린 자격증은 ‘${pDown.name}’(${pDown.base_rank}위→${pDown.rank}위).`);
      sec.appendChild(h('p', { class: 'note', text: parts.join(' ') + ' 순위는 그 주 그 질문의 상위 10개 자격증 안에서, 몇 곳의 AI가 답변에 넣었는지를 먼저, 평균 순위를 다음으로 매긴 화면 자체 참고 순위입니다.' }));
    }

    // Category-wide ranking (previous_rank from GenRank)
    if (c.category && c.category.rankings && c.category.rankings.rankings && c.category.rankings.rankings.length) {
      const rk = c.category.rankings;
      const details = h('details', { class: 'more' },
        h('summary', {}, h('span', {}, `카테고리 전체 순위 상위 15 보기 `, h('small', { text: `‘${c.category.name_ko}’ 전체 ${rk.total}개 · 측정 주 ${rk.week_start || ''}` })))
      );
      const body = h('div', { class: 'more-body' });
      const list = h('div', { class: 'rank-list' });
      for (const r of rk.rankings.slice(0, 15)) {
        let deltaEl;
        if (r.previous_rank == null) deltaEl = h('span', { class: 'rank-delta is-new', text: '신규' });
        else {
          const d = r.previous_rank - r.rank;
          deltaEl = h('span', { class: `rank-delta ${d > 0 ? 'is-up' : d < 0 ? 'is-down' : ''}`.trim(), text: d === 0 ? '—' : `${d > 0 ? '▲' : '▼'}${Math.abs(d)}` });
        }
        list.appendChild(h('div', { class: `rank-row ${certMatches({ id: r.id, name: r.name }, state.cert) ? 'is-selected' : ''}`.trim(), dataset: { entityId: r.id, entityName: r.name } },
          h('span', { class: 'rank-no', text: String(r.rank) }),
          h('span', { class: 'cons-name' },
            h('button', { type: 'button', class: 'entity-link', text: r.name, onclick: () => selectCert({ id: r.id, name: r.name }) }),
            makeStar(c.sc.id, { id: r.id, name: r.name })
          ),
          deltaEl,
          h('span', { class: 'rank-score', text: `점수 ${Math.round(r.score)}` })
        ));
      }
      body.appendChild(list);
      body.appendChild(h('p', { class: 'note', text: `GenRank 카테고리 순위(${rk.methodology_version ? '방법론 v' + rk.methodology_version : ''})는 여러 질문의 4주 점수를 합산한 공식 순위이고, ▲▼는 직전 판(${rk.previous_week || '—'}) 대비 순위 변동입니다.` }));
      details.appendChild(body);
      sec.appendChild(details);
    }
    return sec;
  }
  function moverCard(title, items, cls, c) {
    const card = h('div', { class: `mover-card ${cls}` }, h('h4', { text: `${cls === 'is-up' ? '▲' : '▼'} ${title}` }));
    if (!items.length) {
      card.appendChild(h('p', { class: 'mover-empty', text: '지난주와 순위가 바뀐 자격증이 없습니다.' }));
      return card;
    }
    const list = h('div', { class: 'mover-list' });
    for (const m of items) {
      list.appendChild(h('span', { class: 'mover-item' },
        h('button', { type: 'button', class: 'entity-link', text: m.name, onclick: () => selectCert({ id: m.entity_id, name: m.name }) }),
        h('span', { class: 'mover-delta', text: `${m.delta > 0 ? '▲' : '▼'}${Math.abs(m.delta)}` }),
        h('span', { class: 'mover-ranks', text: `${m.base_rank}→${m.rank}위` })
      ));
    }
    card.appendChild(list);
    return card;
  }
  function setTrendMode(mode) {
    state.trendMode = mode;
    document.querySelectorAll('#trend-controls .seg-btn').forEach((b) => b.setAttribute('aria-selected', b.dataset.mode === mode ? 'true' : 'false'));
    renderTrendVisual();
  }
  function renderTrendVisual() {
    const root = document.getElementById('trend-visual');
    if (!root) return;
    root.textContent = '';
    const c = ctx();
    const width = Math.max(280, Math.min(1000, Math.floor(root.clientWidth || 320) - 28));
    const isAgg = state.trendMode === 'all';
    if (!c.hist.weeks || !c.hist.weeks.length) {
      root.appendChild(h('p', { class: 'chart-empty', text: '이 질문의 9주 이력이 아직 없어요.' }));
      return;
    }
    let series = [];
    let chartTitle = '';
    let subtitle = '';
    const selectedName = state.cert && state.cert.name;

    if (isAgg) {
      const last = c.weekly[c.weekly.length - 1];
      const top = (last ? last.ranking : []).filter((r) => r.mentioned_by > 0).slice(0, 5);
      series = top.map((row, i) => ({
        id: row.entity_id,
        name: row.name,
        color: SERIES_COLORS[i % SERIES_COLORS.length],
        values: c.weekly.map((w) => {
          const r = w.ranking.find((x) => x.entity_id === row.entity_id);
          return r ? Math.round((r.mentioned_by / (w.panel_size || 6)) * 100) : 0;
        }),
        meta: (() => {
          const r = last.ranking.find((x) => x.entity_id === row.entity_id);
          return r ? `${r.mentioned_by}/${last.panel_size}곳 · ${Math.round(r.share * 100)}%` : '';
        })(),
        raw: c.weekly.map((w) => {
          const r = w.ranking.find((x) => x.entity_id === row.entity_id);
          return r ? `${Math.round(r.share * 100)}%` : '—';
        }),
      }));
      chartTitle = '9주 동안 몇 %의 AI가 답변에 넣었나';
      subtitle = 'AI 패널이 12/6부터 6곳(이전 8곳)으로 바뀌어 비율(%)로 비교합니다';
    } else {
      const modelId = state.trendMode;
      const meta = modelMeta(modelId);
      const mIdx = (c.hist.models || []).indexOf(modelId);
      const byEnt = new Map();
      if (mIdx >= 0) {
        for (const [wi, ei, mi, mentioned, rank] of c.hist.points) {
          if (mi !== mIdx || !mentioned || rank == null) continue;
          if (!byEnt.has(ei)) byEnt.set(ei, new Map());
          byEnt.get(ei).set(wi, rank);
        }
      }
      const lastWi = c.hist.weeks.length - 1;
      const ranked = [...byEnt.entries()].filter(([, map]) => map.size > 0).map(([ei, map]) => {
        const latest = map.has(lastWi) ? map.get(lastWi) : 99;
        return { ei, map, latest, weeks: map.size };
      }).sort((a, b) => a.latest - b.latest || b.weeks - a.weeks).slice(0, 5);
      const maxRank = Math.max(10, ...ranked.flatMap((r) => [...r.map.values()]));
      series = ranked.map((r, i) => {
        const ent = c.hist.entities[r.ei] || (c.histEntById.get(c.hist.entities[r.ei] && c.hist.entities[r.ei].id)) || { name: `#${r.ei}` };
        return {
          id: ent.id,
          name: ent.name,
          color: SERIES_COLORS[i % SERIES_COLORS.length],
          values: c.hist.weeks.map((_, wi) => (r.map.has(wi) ? r.map.get(wi) : null)),
          meta: r.map.has(lastWi) ? `이번 주 ${r.map.get(lastWi)}위` : '이번 주 답변에 없음',
          raw: c.hist.weeks.map((_, wi) => (r.map.has(wi) ? `${r.map.get(wi)}위` : '—')),
          yMax: maxRank,
        };
      });
      chartTitle = `${meta.label}의 9주 순위`;
      subtitle = '그 주 답변에 나온 순서(1위가 맨 위) · 꺾인 곳은 그 주에 꼽지 않은 주';
    }

    root.appendChild(h('p', { class: 'chart-title' }, chartTitle, h('small', { text: subtitle })));
    if (!series.length) {
      root.appendChild(h('p', { class: 'chart-empty', text: isAgg ? '표시할 추이 데이터가 없어요.' : '이 AI는 최근 9주 사이에 이 질문의 답변에서 이 자격증을 꼽지 않았습니다.' }));
      return;
    }
    const box = h('div', { class: 'chart-box', id: 'chart-box' });
    root.appendChild(box);
    drawChart(box, {
      width,
      height: width < 520 ? 250 : 300,
      labels: c.hist.weeks.map((w) => shortDate(w)),
      fullLabels: c.hist.weeks,
      series,
      invert: !isAgg,
      yMax: isAgg ? 100 : Math.max(10, ...series.map((s) => s.yMax || 10)),
      yTicks: isAgg ? [0, 25, 50, 75, 100] : [1, 3, 5, 8, 10],
      yFormat: isAgg ? (v) => `${v}%` : (v) => `${v}위`,
      selectedName,
    });
    const legend = h('div', { class: 'chart-legend' });
    for (const s of series) {
      legend.appendChild(h('button', {
        type: 'button', class: `legend-item ${s.name === selectedName ? 'is-picked' : ''}`.trim(),
        dataset: { entityName: s.name, entityId: s.id || '' },
        onclick: () => selectCert({ id: s.id || '', name: s.name }),
      },
        h('span', { class: 'legend-swatch', style: { '--sc': s.color } }),
        s.name,
        h('span', { class: 'legend-val', text: s.meta })
      ));
    }
    root.appendChild(legend);
  }

  function drawChart(container, opts) {
    const { width, height, labels, fullLabels, series, invert, yMax, yTicks, yFormat, selectedName } = opts;
    const pad = { l: width < 420 ? 34 : 42, r: 14, t: 14, b: 26 };
    const W = width;
    const H = height;
    const plotW = W - pad.l - pad.r;
    const plotH = H - pad.t - pad.b;
    const n = labels.length;
    const x = (i) => pad.l + (n <= 1 ? plotW / 2 : (plotW * i) / (n - 1));
    const yMin = invert ? 0 : 0;
    const y = (v) => {
      const t = clamp((v - yMin) / ((yMax - yMin) || 1), 0, 1);
      return pad.t + (invert ? (1 - t) : (1 - t)) * plotH;
    };
    // y axis: non-inverted maps 0 at bottom, max at top. invert (rank): rank 1 should be top.
    const yRank = (v) => {
      // rank 1 at top, yMax at bottom
      const t = clamp((v - 1) / ((yMax - 1) || 1), 0, 1);
      return pad.t + t * plotH;
    };

    const svg = svgEl('svg', {
      viewBox: `0 0 ${W} ${H}`, width: '100%', height: H, role: 'img',
      'aria-label': `${opts.ariaLabel || '9주 추이 선 그래프'}`,
      preserveAspectRatio: 'xMidYMid meet',
    });

    // grid + y labels
    for (const tick of yTicks) {
      const yy = invert ? yRank(tick) : y(tick);
      if (yy < pad.t - 1 || yy > pad.t + plotH + 1) continue;
      svg.appendChild(svgEl('line', { x1: pad.l, x2: W - pad.r, y1: yy, y2: yy, stroke: tick === (invert ? 1 : yTicks[0]) ? '#c9c0ae' : '#e7e1d4', 'stroke-width': 1 }));
      svg.appendChild(svgEl('text', { x: pad.l - 6, y: yy + 3.5, 'text-anchor': 'end', 'font-size': width < 420 ? 9.5 : 10.5, fill: '#6f685c' }, yFormat(tick)));
    }
    // x labels
    labels.forEach((lab, i) => {
      const xx = x(i);
      svg.appendChild(svgEl('text', {
        x: xx, y: H - 8, 'text-anchor': 'middle', 'font-size': n > 7 && width < 460 ? 9 : 10.5,
        fill: '#6f685c',
      }, lab));
    });

    // series
    series.forEach((s) => {
      const picked = selectedName && s.name === selectedName;
      const strokeW = picked ? 3.4 : 2.1;
      let d = '';
      let started = false;
      s.values.forEach((v, i) => {
        if (v == null) { started = false; return; }
        const px = x(i);
        const py = invert ? yRank(v) : y(v);
        if (!started) { d += `M${px.toFixed(1)},${py.toFixed(1)}`; started = true; }
        else d += `L${px.toFixed(1)},${py.toFixed(1)}`;
      });
      if (d) {
        svg.appendChild(svgEl('path', { d, fill: 'none', stroke: s.color, 'stroke-width': strokeW, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: picked ? 1 : 0.92 }));
      }
      s.values.forEach((v, i) => {
        if (v == null) return;
        const px = x(i);
        const py = invert ? yRank(v) : y(v);
        const circ = svgEl('circle', { cx: px.toFixed(1), cy: py.toFixed(1), r: picked ? 4.2 : 3, fill: picked ? s.color : '#fffdf8', stroke: s.color, 'stroke-width': 2 });
        circ.appendChild(svgEl('title', {}, `${s.name} · ${fullLabels[i]}: ${(s.raw && s.raw[i]) || v}`));
        svg.appendChild(circ);
        if (picked) {
          svg.appendChild(svgEl('text', { x: px.toFixed(1), y: (py - 8).toFixed(1), 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: s.color }, (s.raw && s.raw[i]) || String(v)));
        }
      });
    });

    if (invert) {
      // visual hint that lower number is better is on the title; nothing more needed
    }
    container.appendChild(svg);
  }

  /* ------------------------------------------------------------- ⑤ pairs */
  function renderSectionPairs(c) {
    const sec = h('section', { class: 'block', id: 's5', 'aria-labelledby': 's5-title' });
    sec.appendChild(h('div', { class: 'block-head' },
      h('span', { class: 'block-num', text: '⑤', 'aria-hidden': 'true' }),
      h('h3', { class: 'block-title', id: 's5-title', text: '함께 나온 조합' })
    ));
    sec.appendChild(h('p', { class: 'block-dek', text: 'AI 답변에서 자주 같이 언급된 자격증·언어 조합입니다. “같이 따면 좋다”는 보장이 아니라, AI들이 같은 답변 안에서 함께 꺼낸 횟수입니다.' }));
    sec.appendChild(h('div', { id: 'pairs-root' }));
    return sec;
  }
  function renderPairs() {
    const root = document.getElementById('pairs-root');
    if (!root) return;
    root.textContent = '';
    const c = ctx();
    const graph = c.category && c.category.graph;
    if (!graph || !graph.edges || !graph.edges.length) {
      root.appendChild(h('p', { class: 'chart-empty', text: '이 카테고리의 동반 언급 데이터가 아직 없어요.' }));
      return;
    }
    const nodeName = new Map((graph.nodes || []).map((n) => [n.id, n]));
    const edges = graph.edges.slice().sort((a, b) => b.answers - a.answers);
    const maxAns = edges[0].answers || 1;
    const certName = state.cert && state.cert.name;
    const selectedNode = (graph.nodes || []).find((n) => n.name === certName);
    const related = selectedNode ? edges.filter((e) => e.a === selectedNode.id || e.b === selectedNode.id).slice(0, 5) : [];
    const whole = edges.slice(0, 6);

    const renderList = (title, list) => {
      const block = h('div', { style: { marginBottom: '14px' } });
      block.appendChild(h('p', { class: 'cert-bar-label', style: { marginBottom: '6px' }, text: title }));
      const wrap = h('div', { class: 'pair-list' });
      for (const e of list) {
        const na = nodeName.get(e.a);
        const nb = nodeName.get(e.b);
        if (!na || !nb) continue;
        const isSel = selectedNode && (e.a === selectedNode.id || e.b === selectedNode.id);
        const row = h('div', { class: `pair-row ${isSel ? 'is-selected' : ''}`.trim() },
          h('div', { class: 'pair-names' },
            h('button', { type: 'button', class: 'entity-link', text: na.name, onclick: () => selectCert({ id: na.id, name: na.name }) }),
            h('span', { class: 'pair-x', text: '↔' }),
            h('button', { type: 'button', class: 'entity-link', text: nb.name, onclick: () => selectCert({ id: nb.id, name: nb.name }) })
          ),
          h('div', { class: 'pair-bar' }, h('span', { style: { width: `${Math.max(6, Math.round((e.answers / maxAns) * 100))}%` } })),
          h('span', { class: 'pair-meta', text: `같은 답변 ${e.answers}개 · ${e.surfaces}개 서비스` })
        );
        wrap.appendChild(row);
      }
      block.appendChild(wrap);
      return block;
    };

    if (related.length && certName) root.appendChild(renderList(`‘${certName}’${josa(certName, 'wa')} 함께 나온 조합`, related));
    root.appendChild(renderList(related.length ? '카테고리 전체 인기 조합' : '같은 답변에 가장 자주 함께 나온 조합', whole));
    const win = graph.window || {};
    root.appendChild(h('p', { class: 'note', text: `최근 4주(${win.from_week || '—'}~${win.to_week || '—'}) ‘${(c.category && c.category.name_ko) || ''}’ 카테고리 답변에서 두 이름이 같은 답변에 함께 나온 횟수입니다.` }));
  }

  /* --------------------------------------------------------- ⑥ citations */
  function renderSectionCitations(c) {
    const sec = h('section', { class: 'block', id: 's6', 'aria-labelledby': 's6-title' });
    sec.appendChild(h('div', { class: 'block-head' },
      h('span', { class: 'block-num', text: '⑥', 'aria-hidden': 'true' }),
      h('h3', { class: 'block-title', id: 's6-title', text: '근거는 어디서 왔나' })
    ));
    sec.appendChild(h('p', { class: 'block-dek', text: 'AI가 추천한 자격증, AI는 어디를 보고 그랬을까요. 이번 주 카테고리 답변들이 인용한 출처를 유형별로 묶어, 각 AI의 답변이 공공기관·자격증 기관을 봤는지 블로그·커뮤니티를 봤는지 비교했습니다.' }));
    const cit = c.category && c.category.citations;
    if (!cit || !cit.types || !cit.types.length) {
      sec.appendChild(h('p', { class: 'chart-empty', text: '이번 주 출처 집계가 아직 없어요.' }));
      return sec;
    }
    // legend
    const legend = h('div', { class: 'cit-legend' }, GROUPS.map((g) => h('span', {}, h('span', { class: 'cit-swatch', style: { background: g.color } }), g.label)));
    sec.appendChild(legend);

    const typeByModel = new Map(); // type -> model_id -> responses
    for (const t of cit.types) {
      const map = new Map();
      for (const b of t.by_model || []) map.set(b.model_id, b);
      typeByModel.set(t.type, map);
    }
    const answersByModel = new Map((cit.answers || []).map((a) => [a.model_id, a]));

    const wrap = h('div', { class: 'cit-card' });
    for (const m of c.models) {
      const ans = answersByModel.get(m.modelId) || { answers: 0, asked: 0, cited_answers: 0 };
      const denom = ans.answers || 0;
      const groupRows = GROUPS.map((g) => {
        let total = 0;
        for (const type of g.types) {
          const map = typeByModel.get(type);
          if (map && map.get(m.modelId)) total += map.get(m.modelId).responses || 0;
        }
        return { ...g, rawTotal: total };
      });
      const grandTotal = groupRows.reduce((a, g) => a + g.rawTotal, 0);
      const row = h('div', { class: 'cit-row' },
        h('div', { class: 'cit-ai' }, h('span', { class: 'ai-dot', style: { '--mc': m.color } }), h('span', { text: m.label }))
      );
      const bar = h('div', { class: 'cit-bar' });
      for (const g of groupRows) {
        if (!grandTotal || g.rawTotal <= 0) continue;
        const share = g.rawTotal / grandTotal;
        bar.appendChild(h('span', {
          style: { width: `${(share * 100).toFixed(1)}%`, background: g.color },
          title: `${g.label}: 유형 응답 ${g.rawTotal}건 (이 AI 답변 ${denom}건)`,
        }));
      }
      row.appendChild(bar);
      const txt = grandTotal
        ? groupRows.filter((g) => g.rawTotal > 0).map((g) => `${g.label} ${Math.round((g.rawTotal / grandTotal) * 100)}%`).join(' · ')
        : '인용한 출처 없음';
      row.appendChild(h('p', { class: 'cit-pct', text: denom ? `답변 ${denom}건 중 ${ans.cited_answers ?? '—'}건이 출처 인용 — ${txt}` : '이번 주 이 AI의 답변 없음' }));
      wrap.appendChild(row);
    }
    sec.appendChild(wrap);
    sec.appendChild(h('p', { class: 'note', text: '막대는 그 AI의 답변들이 인용한 출처 유형의 구성 비율입니다. 한 답변은 여러 유형을 동시에 인용할 수 있어 “답변 N건 중 M건이 출처를 인용”과 함께 봐 주세요. 한 답변이 같은 유형의 사이트를 여러 개 인용해도 유형당 1회로 셉니다. 공공·공식 = 공공기관(public)+참고자료(reference), 포털·블로그·언론 = 포털(portal)+언론(media), 커뮤니티·소셜 = 커뮤니티(community)+소셜(social), 기타 = 디렉터리+쇼핑+기타. GenRank의 portal 유형에는 blog.naver.com·티스토리·브런치 같은 블로그도 포함됩니다.' }));

    // top domains
    if (cit.domains && cit.domains.length) {
      const details = h('details', { class: 'more', open: true },
        h('summary', {}, h('span', {}, '많이 인용된 사이트 보기 ', h('small', { text: `이번 주 ${cit.week_start || ''} · 상위 ${Math.min(8, cit.domains.length)}곳` })))
      );
      const body = h('div', { class: 'more-body' });
      const maxResp = cit.domains[0].responses || 1;
      const list = h('div', { class: 'domain-list' });
      for (const d of cit.domains.slice(0, 8)) {
        const g = GROUPS.find((x) => x.types.includes(d.type));
        list.appendChild(h('div', { class: 'domain-row' },
          h('span', { class: 'domain-name', text: d.domain }),
          h('span', { class: 'type-chip', style: g ? { borderColor: g.color, color: g.color } : {}, text: TYPE_LABELS[d.type] || d.type || '기타' }),
          h('span', { class: 'domain-count', text: `답변 ${d.responses}개 · ${d.models}곳 AI` }),
          h('div', { class: 'domain-bar' }, h('span', { style: { width: `${Math.max(5, Math.round((d.responses / maxResp) * 100))}%`, background: g ? g.color : 'var(--accent)' } }))
        ));
      }
      body.appendChild(list);
      details.appendChild(body);
      sec.appendChild(details);
    }
    return sec;
  }

  /* -------------------------------------------------------- bookmark panel */
  function renderBookmarkPanel() {
    const shell = document.getElementById('bookmark-shell');
    if (!shell) return;
    shell.textContent = '';
    if (!state.data) return;
    const sc = activeScenario();
    const c = ctx();
    const mine = state.bookmarks.filter((b) => b.s === sc.id);
    const others = state.bookmarks.filter((b) => b.s !== sc.id);
    const panel = h('div', { class: 'bookmark-panel' });
    panel.appendChild(h('p', { class: 'bookmark-title' }, '★ 내 찜', h('small', { text: '이 브라우저에만 저장' })));
    const items = h('div', { class: 'bookmark-items' });
    if (!mine.length) {
      items.appendChild(h('p', { class: 'bm-empty', text: '자격증 옆 ☆을 누르면 여기에 담기고, 다음 주에 다시 열 때 지난주 대비 순위 변동이 표시됩니다.' }));
    } else {
      for (const b of mine) {
        const cur = (b.id && c.weeklyRankById.get(b.id)) || c.weeklyRankByName.get(b.name);
        const prev = (b.id && c.prevRankById.get(b.id)) || c.prevRankByName.get(b.name);
        let deltaEl;
        if (cur && prev) {
          const d = prev.rank - cur.rank;
          deltaEl = h('span', { class: `bm-delta ${d > 0 ? 'is-up' : d < 0 ? 'is-down' : ''}`.trim(), text: d === 0 ? '지난주와 같은 순위' : `${d > 0 ? '▲' : '▼'}${Math.abs(d)} 지난주 ${prev.rank}위→${cur.rank}위` });
        } else if (cur) {
          deltaEl = h('span', { class: 'bm-delta', text: `이번 주 ${cur.rank}위 (${cur.mentioned_by}/${c.currentWeek.panel_size}곳)` });
        } else {
          deltaEl = h('span', { class: 'bm-delta', text: '이번 주 9주 추적 상위 10 밖' });
        }
        const rm = h('button', { type: 'button', class: 'bm-remove', 'aria-label': `${b.name} 찜 해제`, text: '×', onclick: () => toggleBookmark(b.s, { id: b.id, name: b.name }) });
        items.appendChild(h('span', { class: 'bm-item' },
          h('span', { class: 'bm-name', text: b.name }),
          deltaEl, rm
        ));
      }
    }
    if (others.length) {
      items.appendChild(h('span', { class: 'bm-empty', text: `다른 상황에 찜한 자격증 ${others.length}개` }));
    }
    panel.appendChild(items);
    shell.appendChild(panel);
  }

  /* ------------------------------------------------------- loading / errors */
  function showLoading() {
    const reportEl = document.getElementById('report');
    reportEl.setAttribute('aria-busy', 'true');
    reportEl.textContent = '';
    reportEl.appendChild(h('div', { class: 'state state-loading' },
      h('span', { class: 'spinner', 'aria-hidden': 'true' }),
      h('p', { class: 'state-title', text: '이번 주 GenRank 집계를 불러오는 중…' }),
      h('p', { class: 'state-desc', text: 'AI 6곳의 답변 원문과 순위표를 준비하고 있습니다.' })
    ));
  }
  function showError(err) {
    const reportEl = document.getElementById('report');
    reportEl.setAttribute('aria-busy', 'false');
    reportEl.textContent = '';
    reportEl.appendChild(h('div', { class: 'state state-error', role: 'alert' },
      h('p', { class: 'state-title', text: '이번 주 데이터를 받지 못했어요.' }),
      h('p', { class: 'state-desc', text: '네트워크가 끊겼거나 GitHub Pages에 이번 주 스냅샷이 아직 올라오지 않았을 수 있습니다. 이전 주 데이터가 있으면 잠시 후 다시 열어 주세요.' }),
      h('p', { class: 'state-stale', text: `오류: ${err && err.message ? err.message : '알 수 없음'} · 데이터 경로: ${DATA_URL}` }),
      h('button', { type: 'button', class: 'btn-retry', text: '다시 불러오기', onclick: () => init() })
    ));
  }
  function showEmpty(data) {
    const reportEl = document.getElementById('report');
    reportEl.setAttribute('aria-busy', 'false');
    reportEl.textContent = '';
    reportEl.appendChild(h('div', { class: 'state state-empty' },
      h('p', { class: 'state-title', text: '이번 주는 아직 리포트가 비어 있어요.' }),
      h('p', { class: 'state-desc', text: `측정 주 ${data && data.week_start ? data.week_start : '—'} 스냅샷에 표시할 질문이 없습니다. 다음 주간 갱신을 기다려 주세요.` }),
      h('p', { class: 'state-stale', text: '출처: GenRank.com' })
    ));
  }

  /* --------------------------------------------------------------- hash state */
  function readHash() {
    const raw = (location.hash || '').replace(/^#\/?/, '');
    if (!raw) return null;
    const [sid, ...rest] = raw.split('/');
    return { scenarioId: decodeURIComponent(sid || ''), certName: rest.length ? decodeURIComponent(rest.join('/')) : null };
  }
  function updateHash() {
    if (!state.data || !state.scenarioId) return;
    const hash = `#/${encodeURIComponent(state.scenarioId)}${state.cert ? '/' + encodeURIComponent(state.cert.name) : ''}`;
    try { history.replaceState(null, '', hash); } catch (_) { /* file:// */ }
  }

  /* --------------------------------------------------------------------- init */
  async function fetchData() {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(DATA_URL, { cache: 'no-store', signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (err && err.name === 'AbortError') throw new Error('응답이 15초 안에 오지 않았습니다');
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function init() {
    showLoading();
    try {
      const data = await fetchData();
      if (!data || !Array.isArray(data.scenarios) || !data.scenarios.length) {
        state.data = data || null;
        showEmpty(data);
        return;
      }
      state.data = data;
      const hash = readHash();
      const initial = (hash && data.scenarios.find((s) => s.id === hash.scenarioId)) || data.scenarios[0];
      state.scenarioId = initial.id;
      state.trendMode = 'all';
      const c0 = buildContext(initial);
      const hashCert = hash && hash.certName ? { id: '', name: hash.certName } : null;
      const hashRow = hashCert ? c0.consensus.find((r) => r.name === hashCert.name) : null;
      state.cert = hashRow ? { id: hashRow.id, name: hashRow.name } : (hashCert && hashCert.name) ? hashCert : defaultCertFor(c0);
      hydrateStatic(data);
      renderScenarioCards();
      renderReport();
      updateHash();
    } catch (err) {
      showError(err);
    }
  }

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (state.data && document.getElementById('trend-visual')) renderTrendVisual(); }, 180);
  });
  window.addEventListener('hashchange', () => {
    if (!state.data) return;
    const hash = readHash();
    if (hash && hash.scenarioId && hash.scenarioId !== state.scenarioId && state.data.scenarios.some((s) => s.id === hash.scenarioId)) {
      state.scenarioId = hash.scenarioId;
      const c = buildContext(activeScenario());
      state.cert = (hash.certName && { id: '', name: hash.certName }) || defaultCertFor(c);
      renderScenarioCards();
      renderReport();
    }
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
