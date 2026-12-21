/* ==========================================================================
   AI 자격증 상담소 — app.js
   Renders instantly from the embedded snapshot data/week-latest.js
   (window.__GENRANK_SNAPSHOT__, loaded synchronously) and then verifies the
   same weekly snapshot in the background via data/week-latest.json. No server,
   no login, no analytics, no extra network calls — the ‘결제 전 3신호’ verdict
   card is computed from the snapshot.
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
    { id: 'official', label: '공공·공식', short: '공공·공식', types: ['public', 'reference'], color: '#1f6b4f' },
    { id: 'portal', label: '포털·블로그·언론', short: '포털·블로그', types: ['portal', 'media'], color: '#d07a2c' },
    { id: 'community', label: '커뮤니티·소셜', short: '커뮤니티', types: ['community', 'social'], color: '#8a5ea8' },
    { id: 'other', label: '기타', short: '기타', types: ['directory', 'shopping', 'other'], color: '#b9b1a2' },
  ];
  const SERIES_COLORS = ['#2a6f97', '#c9643b', '#2e9e4f', '#5b5fbf', '#c79a1e', '#8e6bb0'];
  const SVG_NS = 'http://www.w3.org/2000/svg';

  /* 학원비 결제 판정서 — 입력 2탭(예산·기간)과 규칙(페이지·README에 공개) */
  const PAYMENT_BUDGETS = [
    { id: 'free', label: '0원 · 무료/국비' },
    { id: 'mid', label: '10~30만원' },
    { id: 'high', label: '40만원 이상' },
  ];
  const PAYMENT_TIMES = [
    { id: 'month', label: '이번 달 안에' },
    { id: 'quarter', label: '3개월 이내' },
    { id: 'half', label: '6개월 이상' },
  ];
  const VERDICT_HEADLINES = { ok: '지금 결제 OK', free: '무료·국비부터', wait: '한 주 더 지켜보기', check: '재확인 필요' };
  const FREE_KEYWORD = /(내일배움카드|국민내일배움|평생학습|K-MOOC|EBS|HRD|고용24|내일센터|일자리\s*지원센터|GSEEK|경기도\s*지식|무료|국비|장학)/;
  const APP_URL = 'https://jinrov41-spec.github.io/ai-cert-counselor/';
  const REPO_URL = 'https://github.com/jinrov41-spec/ai-cert-counselor';

  const state = {
    data: null,
    scenarioId: null,
    cert: null, // { id, name }
    trendMode: 'all',
    bookmarks: loadBookmarks(),
    payment: { budget: null, time: null },
  };
  let sheetOpener = null;
  let currentSheetVerdict = null;
  let lastCardFile = null;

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

  /* ------------------------------------------------- answer markdown render */
  function cleanUrl(raw) {
    try {
      const url = new URL(raw);
      for (const key of [...url.searchParams.keys()]) {
        if (/^utm_/i.test(key) || /^(gclid|fbclid|yclid)$/i.test(key)) url.searchParams.delete(key);
      }
      url.hash = '';
      return url.toString();
    } catch (_) {
      return raw;
    }
  }
  function renderInlineMd(text) {
    let out = escapeHtml(text);
    // link labels may contain one level of nested brackets: [4] [[자격증] 공인중개사 …](url)
    out = out.replace(/\[((?:[^\[\]\n]|\[[^\[\]\n]*\]){1,240})\]\((https?:\/\/[^\s)]+)\)/g, (m, label, href) => {
      const clean = escapeHtml(cleanUrl(href.replace(/&amp;/g, '&')));
      return `<a href="${clean}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    });
    out = out.replace(/\*\*([^*\n]{1,200})\*\*/g, '<strong>$1</strong>');
    return out;
  }
  function formatAnswer(text) {
    const raw = String(text == null ? '' : text).replace(/\r\n?/g, '\n').trim();
    if (!raw) return '';
    try {
      const lines = raw.split('\n');
      const html = [];
      let list = null; // { tag: 'ul' | 'ol', items: [] }
      let para = [];
      let table = null; // rows of cells
      const flushPara = () => { if (para.length) { html.push(`<p>${para.join('<br>')}</p>`); para = []; } };
      const flushList = () => {
        if (list) {
          const cls = list.tag === 'ul' ? 'ans-ul' : 'ans-ol';
          html.push(`<${list.tag} class="${cls}">${list.items.map((it) => `<li>${it}</li>`).join('')}</${list.tag}>`);
          list = null;
        }
      };
      const flushTable = () => {
        if (!table || !table.length) { table = null; return; }
        const rows = table.filter((cells) => !cells.every((c) => /^:?-{2,}:?$/.test(c.trim())));
        if (rows.length) {
          const head = rows[0];
          const body = rows.slice(1);
          const ths = head.map((c) => `<th>${renderInlineMd(c)}</th>`).join('');
          const trs = body.map((r) => `<tr>${r.map((c) => `<td>${renderInlineMd(c)}</td>`).join('')}</tr>`).join('');
          html.push(`<div class="ans-table-wrap"><table class="ans-table"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`);
        }
        table = null;
      };
      const flushAll = () => { flushPara(); flushList(); flushTable(); };

      for (const rawLine of lines) {
        const trimmed = rawLine.trim();
        if (!trimmed) { flushAll(); continue; }

        if (/^\|.*\|$/.test(trimmed)) {
          flushPara(); flushList();
          if (!table) table = [];
          table.push(trimmed.slice(1, -1).split('|').map((c) => c.trim()));
          continue;
        }
        if (table) flushTable();

        const heading = trimmed.match(/^#{1,4}\s+(.+)$/);
        if (heading) { flushAll(); html.push(`<h5 class="ans-h">${renderInlineMd(heading[1])}</h5>`); continue; }

        const bullet = trimmed.match(/^[-*•]\s+(.+)$/);
        if (bullet) {
          flushPara(); flushTable();
          if (!list || list.tag !== 'ul') { flushList(); list = { tag: 'ul', items: [] }; }
          list.items.push(renderInlineMd(bullet[1]));
          continue;
        }
        const ordered = trimmed.match(/^\d+[.)]\s+(.+)$/);
        if (ordered) {
          flushPara(); flushTable();
          if (!list || list.tag !== 'ol') { flushList(); list = { tag: 'ol', items: [] }; }
          list.items.push(renderInlineMd(ordered[1]));
          continue;
        }
        if (/^\[\d+\]\s+/.test(trimmed)) {
          flushAll();
          html.push(`<p class="ans-ref">${renderInlineMd(trimmed)}</p>`);
          continue;
        }
        flushList(); flushTable();
        para.push(renderInlineMd(trimmed));
      }
      flushAll();
      return html.join('');
    } catch (_) {
      return escapeHtml(raw).replace(/\n/g, '<br>');
    }
  }

  function fmtKst(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).replace('T', ' ').slice(0, 16);
    try {
      const parts = new Intl.DateTimeFormat('ko-KR', {
        timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hour12: false,
      }).formatToParts(d);
      const get = (t) => (parts.find((p) => p.type === t) || {}).value || '';
      const hh = get('hour') === '24' ? '00' : get('hour');
      return `${get('year')}-${get('month')}-${get('day')} ${hh}:${get('minute')} KST`;
    } catch (_) {
      return String(iso).replace('T', ' ').slice(0, 16);
    }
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
    let s = String(word || '').trim();
    // judge by the last letter before closing brackets/quotes
    while (s && /[)\]}>'"’”」』】]/.test(s.slice(-1))) s = s.slice(0, -1);
    const last = s.slice(-1);
    const code = last.charCodeAt(0);
    let hasBatchim = false;
    if (code >= 0xac00 && code <= 0xd7a3) hasBatchim = ((code - 0xac00) % 28) !== 0;
    else if (/[0-9]/.test(last)) hasBatchim = { '0': true, '1': true, '2': false, '3': true, '4': false, '5': false, '6': true, '7': true, '8': true, '9': false }[last];
    // Latin letters: only L(엘)·M(엠)·N(엔)·R(아르) end with a final consonant in Korean reading
    else if (/[a-z]/i.test(last)) hasBatchim = 'lmnr'.includes(last.toLowerCase());
    else if (code >= 0x3131 && code <= 0x318e) hasBatchim = true;
    if (kind === 'eul') return hasBatchim ? '을' : '를';
    if (kind === 'i') return hasBatchim ? '이' : '가';
    if (kind === 'eun') return hasBatchim ? '은' : '는';
    if (kind === 'wa') return hasBatchim ? '과' : '와';
    return '';
  }
  /* 같은 자격증을 AI마다 다르게 쓴 표기(예: ‘컴퓨터활용능력 1급’ vs ‘컴퓨터활용능력 자격증’) 묶기 */
  function familyKey(name) {
    const s = String(name || '').trim();
    const m = s.match(/^(.+?)\s+자격증$/);
    if (m) return { base: m[1].trim(), generic: true };
    return { base: s, generic: false };
  }
  function isVariantOf(a, b) {
    const x = String(a || '').trim();
    const y = String(b || '').trim();
    if (!x || !y || x === y) return false;
    const A = familyKey(x);
    const B = familyKey(y);
    if (A.base === B.base) return true;
    if (A.generic && (B.base === A.base || B.base.startsWith(A.base + ' '))) return true;
    if (B.generic && (A.base === B.base || A.base.startsWith(B.base + ' '))) return true;
    return false;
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
    let short = null;
    let color = '#57534e';
    if (/bing|copilot/i.test(id)) { label = 'Copilot'; short = 'Copilot'; color = '#6b7280'; }
    else if (/google-ai-mode/i.test(id)) { label = 'Google AI Mode'; short = 'Google AI'; color = '#6b7280'; }
    else if (/naver-ai-overview/i.test(id)) { label = '네이버 AI 브리핑'; short = '네이버 브리핑'; color = '#2e9e4f'; }
    else if (/naver-ai-mode/i.test(id)) { label = '네이버 AI탭'; short = '네이버 AI탭'; color = '#8e6bb0'; }
    else if (/claude|anthropic/i.test(id)) { label = 'Claude'; short = 'Claude'; color = '#c9643b'; }
    else if (/gemini/i.test(id)) { label = 'Gemini'; short = 'Gemini'; color = '#5b5fbf'; }
    else if (/google-ai-overview/i.test(id)) { label = '구글 AI 개요'; short = '구글 AI'; color = '#c79a1e'; }
    else if (/openai|gpt/i.test(id)) { label = 'ChatGPT'; short = '챗GPT'; color = '#2a6f97'; }
    return {
      modelId: id,
      label: label || apiName || id,
      short: short || label || apiName || id,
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
      if (!row) { row = { id: e.id, name: e.name, byModel: {}, total: 0, trials: 0, mentioning: 0 }; per.set(ei, row); }
      row.byModel[modelId] = { mentions, trials, meanRank };
      row.total += mentions;
      row.trials += trials;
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
    renderVerdict();
  }

  /* --------------------------------------- headline 1순위 (= defaultCertFor) */
  function firstPickCounts(ctxObj) {
    const picks = (ctxObj.sc.derived && ctxObj.sc.derived.first_picks) || [];
    const rows = [];
    const byName = new Map();
    for (const p of picks) {
      const name = p && p.first && p.first.name;
      if (!name) continue;
      let row = byName.get(name);
      if (!row) {
        row = { name, id: (p.first && p.first.id) || '', count: 0, models: [], order: rows.length };
        byName.set(name, row);
        rows.push(row);
      }
      row.count += 1;
      row.models.push(p.model_id);
      if (!row.id && p.first && p.first.id) row.id = p.first.id;
    }
    const consByName = new Map(ctxObj.consensus.map((r) => [r.name, r]));
    const lastWeekly = ctxObj.weekly.length ? ctxObj.weekly[ctxObj.weekly.length - 1] : null;
    const weekByName = new Map();
    if (lastWeekly) for (const r of lastWeekly.ranking || []) weekByName.set(r.name, r);
    for (const row of rows) {
      const cr = consByName.get(row.name);
      const wr = weekByName.get(row.name);
      row.mentioning = cr ? cr.mentioning : 0;
      row.total = cr ? cr.total : 0;
      row.weekRank = wr ? wr.rank : 999;
      if (!row.id && cr) row.id = cr.id;
    }
    rows.sort((a, b) =>
      b.count - a.count || b.mentioning - a.mentioning || b.total - a.total || a.weekRank - b.weekRank || a.order - b.order
    );
    return rows;
  }
  function defaultCertFor(ctxObj) {
    const top = firstPickCounts(ctxObj)[0];
    if (top) return { id: top.id || '', name: top.name };
    const fallback = ctxObj.consensus.find((r) => r.mentioning > 0) || ctxObj.consensus[0];
    if (fallback) return { id: fallback.id, name: fallback.name };
    const pick = ctxObj.sc.responses && ctxObj.sc.responses.find((r) => r.entities && r.entities.length);
    if (pick) return { id: pick.entities[0].id || '', name: pick.entities[0].name };
    return null;
  }

  /* ------------------------------------------------------------ static frame */
  function hydrateStatic(data) {
    const week = data.week_start || '';
    const label = data.week_label || '';
    const issue = `측정 주 ${label} (${week}) · 출처: GenRank.com`;
    setText('issue-top', `제 ${label}호 · 출처: GenRank.com`);
    setText('issue-week', issue);
    const mv = (data.methodology && data.methodology.current && data.methodology.current.version) || '—';
    setText('footer-fine', `방법론 v${mv} · 서버·로그인·개인정보 수집 없음.`);
    document.title = `AI 자격증 상담소 — 학원비 내기 전에 AI 6곳에 먼저 물어봤다 (측정 주 ${label} · 출처: GenRank.com)`;
  }
  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  /* -------------------------------------------------------- sticky bar metric */
  function barHeight() {
    const bar = document.querySelector('.issue-bar');
    return bar ? Math.round(bar.getBoundingClientRect().height) : 40;
  }
  function syncBarHeight() {
    document.documentElement.style.setProperty('--bar-h', `${barHeight()}px`);
  }

  /* ------------------------------------------------------------ scenario cards */
  /* 다수 1순위 자격증 + 실제 동의한 AI 수(N/6곳 1픽).
     ‘1순위 ChatGPT … 외 5곳’처럼 한 AI의 답을 6곳 전체 합의로 오독하지 않게 고친다. */
  function scenarioPreview(sc) {
    const c = buildContext(sc);
    const picks = ((sc.derived && sc.derived.first_picks) || []).filter((p) => p.first && p.first.name);
    const total = picks.length || c.models.length || 6;
    const ranked = firstPickCounts(c);
    const top = ranked[0];
    if (!top) return null;
    const tied = ranked.filter((r) => r !== top && r.count === top.count);
    const variants = ranked.filter((r) => r !== top && r.count < top.count && isVariantOf(r.name, top.name));
    const vCount = variants.reduce((a, r) => a + r.count, 0);
    const combined = top.count + vCount;
    let meta;
    if (top.count >= total) meta = `${total}/${total}곳 1픽 · 만장일치`;
    else if (vCount > 0 && combined >= total) meta = `${top.count}/${total}곳 1픽 · 합쳐 ${total}곳`;
    else if (vCount > 0) meta = `${top.count}/${total}곳 1픽 · 합쳐 ${combined}곳`;
    else if (tied.length) meta = `${top.count}/${total}곳 1픽 · 공동 ${tied.length + 1}개`;
    else meta = `${top.count}/${total}곳 1픽`;
    const detail = ranked.filter((r) => r.count > 0).map((r) => `${r.name} ${r.count}곳`).join(' · ');
    const extra = variants.length ? ` (표기 다른 ‘${variants.map((r) => r.name).join('·')}’ ${vCount}곳을 합치면 ${combined}곳)` : '';
    return { name: top.name, meta, title: `1순위: ${detail}${extra}` };
  }
  function renderScenarioCards() {
    const grid = document.getElementById('scenario-grid');
    grid.textContent = '';
    for (const sc of state.data.scenarios) {
      const preview = scenarioPreview(sc);
      const active = sc.id === state.scenarioId;
      const card = h('button', {
        type: 'button',
        class: `scenario-card ${active ? 'is-active' : ''}`.trim(),
        dataset: { scenario: sc.id },
        'aria-pressed': active ? 'true' : 'false',
        'aria-label': `${sc.label} 상황 — ${preview ? `1순위 ${preview.name}, ${preview.meta}` : '첫 추천 준비 중'}`,
        title: preview ? preview.title : null,
        onclick: () => setScenario(sc.id),
      },
        h('span', { class: 'sc-head' },
          h('span', { class: 'sc-num', text: sc.number || '' }),
          h('span', { class: 'sc-label', text: sc.label || sc.headline })
        ),
        preview ? [
          h('span', { class: 'sc-cert', text: preview.name }),
          h('span', { class: 'sc-meta', text: preview.meta })
        ] : [
          h('span', { class: 'sc-cert is-empty', text: '데이터 준비 중' }),
          h('span', { class: 'sc-meta', text: ' ' })
        ]
      );
      grid.appendChild(card);
    }
  }
  function setScenario(id) {
    if (!state.data.scenarios.some((s) => s.id === id)) return;
    state.scenarioId = id;
    state.trendMode = 'all';
    const c = ctx();
    state.cert = defaultCertFor(c);
    updateHash();
    syncBarHeight();
    renderScenarioCards();
    renderReport();
    const reportEl = document.getElementById('report');
    const y = reportEl.getBoundingClientRect().top + window.scrollY - (barHeight() + 12);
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

    /* --- head: question → meta → 결제 전 3신호 verdict card --- */
    const head = h('header', { class: 'report-head' },
      h('h2', { class: 'report-q', text: `“${sc.question.text}”` }),
      h('p', { class: 'report-meta' },
        h('strong', { text: weekLine }), ' · 출처: GenRank.com'
      ),
      h('div', { id: 'verdict-slot' })
    );
    reportEl.appendChild(head);
    renderVerdict();

    /* --- screen-reader status (the visible insight line was folded into the verdict card) --- */
    const insight = buildInsight(c);
    const statusEl = document.getElementById('report-status');
    if (statusEl) statusEl.textContent = `${sc.label} 리포트 — ${insight.join(' ')}`;

    /* --- bookmark panel slot (stays hidden until something is starred) --- */
    reportEl.appendChild(h('div', { id: 'bookmark-shell' }));

    /* --- cert bar --- */
    reportEl.appendChild(h('div', { class: 'cert-bar', id: 'cert-bar' }));

    reportEl.appendChild(renderSectionPicks(c));
    reportEl.appendChild(renderSectionConsensus(c));
    reportEl.appendChild(renderSectionAnswers(c));
    reportEl.appendChild(renderSectionTrend(c));
    reportEl.appendChild(renderSectionPairs(c));
    reportEl.appendChild(renderSectionCitations(c));
    reportEl.appendChild(renderSectionVerify(c));

    renderCertBar();
    renderPairs();
    renderTrendVisual();
    syncStars();
    renderBookmarkPanel();
  }

  function buildInsight(c) {
    const sc = c.sc;
    const picks = ((sc.derived && sc.derived.first_picks) || []).filter((p) => p.first && p.first.name);
    const ranked = firstPickCounts(c);
    const top = ranked[0];
    if (!top) return ['이번 주 1순위 집계가 없습니다.'];
    const total = picks.length;
    if (top.count === total && total > 1) {
      return [`${total}곳 모두 ‘${top.name}’${josa(top.name, 'eul')} 1순위로 꼽았어요.`];
    }
    if (top.count >= 2) {
      const tied = ranked.filter((r) => r !== top && r.count === top.count).map((r) => `‘${r.name}’`);
      const variants = ranked.filter((r) => r !== top && r.count < top.count && isVariantOf(r.name, top.name));
      let extra = '';
      if (variants.length) {
        const vCount = variants.reduce((a, r) => a + r.count, 0);
        const totalWithVariants = top.count + vCount;
        extra = ` (표기 다른 ${vCount}곳 합치면 ${totalWithVariants === total ? `${total}곳 모두` : `${totalWithVariants}곳`})`;
      } else if (tied.length) {
        extra = ` (공동 1순위 ${tied.join('·')}도 ${top.count}곳)`;
      }
      return [`${total}곳 중 ${top.count}곳이 ‘${top.name}’${josa(top.name, 'eul')} 1순위로 꼽았어요.${extra}`];
    }
    return [`1순위가 ${ranked.length}갈래로 갈렸어요 — AI마다 첫 추천이 다릅니다.`];
  }

  /* ------------------------------------------------- ‘결제 전 3신호’ verdict */
  function sigChar(sig) { return sig === 'good' ? '●' : sig === 'mid' ? '◐' : '○'; }
  function findConsensusRow(c, cert) {
    if (!cert) return null;
    return c.consensus.find((r) => certMatches(r, cert)) || null;
  }
  function citationEvidence(c) {
    const cit = c.category && c.category.citations;
    if (!cit || !Array.isArray(cit.types) || !cit.types.length) return null;
    const groupOf = (type) => GROUPS.find((g) => g.types.includes(type)) || null;
    const perModel = new Map();
    const groupTotals = {};
    let total = 0;
    let official = 0;
    for (const t of cit.types) {
      const g = groupOf(t.type);
      for (const b of t.by_model || []) {
        if (!c.activeIds.includes(b.model_id)) continue;
        const r = b.responses || 0;
        total += r;
        if (g) groupTotals[g.id] = (groupTotals[g.id] || 0) + r;
        if (g && g.id === 'official') official += r;
        let m = perModel.get(b.model_id);
        if (!m) { m = { total: 0, official: 0 }; perModel.set(b.model_id, m); }
        m.total += r;
        if (g && g.id === 'official') m.official += r;
      }
    }
    if (!total) return null;
    const per = c.models.map((m) => {
      const d = perModel.get(m.modelId) || { total: 0, official: 0 };
      return { label: m.label, total: d.total, share: d.total ? Math.round((d.official / d.total) * 100) : 0 };
    }).filter((x) => x.total > 0).sort((a, b) => b.share - a.share);
    return {
      total, official,
      share: Math.round((official / total) * 100),
      groupTotals,
      groupShare: (id) => Math.round(((groupTotals[id] || 0) / total) * 100),
      per,
    };
  }
  /* 이번 주 이 질문에 대한 6곳 답변의 인용(responses[].citations[]) 기준 — ② 근거 신호와 판정서에 사용.
     카테고리 4주 집계(citationEvidence)와 구분한다. */
  function responseCitationEvidence(c) {
    const officialTypes = GROUPS.find((g) => g.id === 'official').types;
    let total = 0;
    let official = 0;
    const officialByModel = new Map();
    const officialDomains = [];
    for (const m of c.models) {
      const r = c.responsesByModel.get(m.modelId);
      if (!r) continue;
      const cites = r.citations || [];
      const off = cites.filter((x) => officialTypes.includes(x.type));
      total += cites.length;
      official += off.length;
      if (off.length) {
        officialByModel.set(m.modelId, off.length);
        for (const x of off) {
          if (x.domain && !officialDomains.includes(x.domain)) officialDomains.push(x.domain);
        }
      }
    }
    const share = total ? Math.round((official / total) * 100) : 0;
    const level = !total ? 'none' : share >= 50 ? 'good' : share >= 25 ? 'mid' : 'weak';
    return { total, official, share, level, officialByModel, officialDomains };
  }
  function freeCandidates(c) {
    return c.consensus
      .filter((r) => FREE_KEYWORD.test(r.name) && r.total > 0)
      .sort((a, b) => b.mentioning - a.mentioning || b.total - a.total || a.name.localeCompare(b.name, 'ko'));
  }
  function weeklySeriesFor(c, cert) {
    const weekly = c.weekly || [];
    return weekly.map((w) => {
      const r = (w.ranking || []).find((x) => x.name === cert.name || (cert.id && x.entity_id === cert.id));
      if (!r || !(r.mentioned_by > 0)) return null;
      return {
        week: w.week_start,
        share: Math.round((r.share || 0) * 100),
        count: r.mentioned_by,
        panel: w.panel_size || c.models.length,
        rank: r.rank,
      };
    });
  }
  function buildVerdictData(c) {
    const cert = state.cert;
    if (!cert || !cert.name) return null;
    const totalModels = c.models.length || 6;
    const row = findConsensusRow(c, cert);
    const fp = firstPickCounts(c);
    const fpTop = fp[0];
    const fpRow = fp.find((r) => r.name === cert.name) || null;
    const fpVariants = fpRow ? fp.filter((r) => r !== fpRow && isVariantOf(r.name, cert.name)) : [];
    const fpTied = fpTop && fpRow && fpTop === fpRow ? fp.filter((r) => r !== fpRow && r.count === fpRow.count) : [];
    const vCount = fpVariants.reduce((a, r) => a + r.count, 0);
    const combined = fpRow ? fpRow.count + vCount : 0;

    /* ① AI 합의도 — 4주 mentioning 기준임을 칩에 명시하고, 숫자는 1순위 합의 N/6곳을 앞세움 */
    let s1 = 'low';
    let word1 = '집계 없음';
    const num1 = [];
    if (row) {
      const m1 = row.mentioning || 0;
      if (m1 >= totalModels) { s1 = 'good'; word1 = '4주 언급 만장일치'; }
      else if (m1 >= totalModels - 1) { s1 = 'good'; word1 = `4주 언급 ${m1}/${totalModels}곳`; }
      else if (m1 >= 3) { s1 = 'mid'; word1 = '4주 언급 엇갈림'; }
      else { s1 = 'low'; word1 = '4주 언급 소수'; }
      if (fpRow) {
        let t = `1순위 ${fpRow.count}/${totalModels}곳`;
        if (vCount > 0) t += ` · 합쳐 ${combined}곳`;
        else if (fpTied.length) t += ` · 공동 ${fpTied.length + 1}개`;
        num1.push(t);
      } else {
        num1.push('1순위 0곳');
      }
    } else {
      num1.push('최근 4주 답변 집계에 없음');
    }

    /* ② 근거 출처 — 이번 주 이 질문에 대한 6곳 답변의 인용 유형 중 공공·공식 비율 */
    let s2 = 'mid';
    let word2 = '집계 없음';
    const num2 = [];
    const rev = responseCitationEvidence(c);
    if (rev.total > 0) {
      if (rev.share >= 50) { s2 = 'good'; word2 = '공공·공식 위주'; }
      else if (rev.share >= 25) { s2 = 'mid'; word2 = '혼합'; }
      else { s2 = 'low'; word2 = '블로그·포털 위주'; }
      num2.push(`이번 주 답변 인용 ${rev.total}건 중 ${rev.official}건(${rev.share}%)`);
    } else {
      s2 = 'low';
      num2.push('이번 주 답변에 인용 없음');
    }

    /* ③ 9주 추이 */
    let s3 = 'mid';
    let word3 = '이력 없음';
    const num3 = [];
    const weeks = c.weekly || [];
    if (!weeks.length) {
      num3.push('9주 이력 없음');
    } else {
      const series = weeklySeriesFor(c, cert);
      const lastIdx = weeks.length - 1;
      const cur = series[lastIdx];
      const present = series.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
      const firstIdx = present[0];
      const first = firstIdx != null ? series[firstIdx] : null;
      const idx3 = Math.max(0, lastIdx - 3);
      const w3 = series[idx3];
      const derived = (c.sc.history && c.sc.history.derived) || {};
      const wc = (derived.week_change || []).find((m) => m.name === cert.name || (cert.id && m.entity_id === cert.id)) || null;
      if (!cur) {
        s3 = 'low'; word3 = '이번 주 밖';
        num3.push(`9주 중 ${present.length}주 등장` + (first ? ` · 9주 전 ${first.share}%` : ''));
      } else {
        const rankDelta = wc ? wc.delta : 0;
        const delta3 = w3 ? cur.share - w3.share : 0;
        const longDelta = first ? cur.share - first.share : 0;
        if (cur.share >= 80 && rankDelta >= 0) { s3 = 'good'; word3 = '유지·상승'; }
        else if (delta3 >= 10 && rankDelta >= -1) { s3 = 'good'; word3 = '유지·상승'; }
        else if ((delta3 <= -10 || rankDelta <= -2) && longDelta < 20) { s3 = 'low'; word3 = '내림'; }
        else if (delta3 <= -10 || rankDelta <= -2) { s3 = 'mid'; word3 = '단기 조정'; }
        else if (longDelta >= 20 && rankDelta >= 0) { s3 = 'good'; word3 = '상승'; }
        else { s3 = 'mid'; word3 = '정체·혼조'; }

        num3.push(`${cur.share}%`);
        if (wc) {
          if (wc.delta === 0) num3.push(` · ${wc.rank}위 유지`);
          else num3.push(` · ${wc.base_rank}→${wc.rank}위 ${wc.delta > 0 ? '▲' : '▼'}${Math.abs(wc.delta)}`);
        }
        num3.push(` · 9주 중 ${present.length}주`);
      }
    }

    /* “그래서” 한 문장 결론 — 세 신호를 한 줄로 꿰어 줌 */
    let agreeTxt;
    if (!fpRow) agreeTxt = '1순위 합의 0곳';
    else if (vCount > 0) agreeTxt = `1순위 ${fpRow.count}/${totalModels}곳(표기 합쳐 ${combined}곳)`;
    else if (fpRow.count >= totalModels) agreeTxt = `${totalModels}곳 모두 1순위`;
    else if (fpTied.length) agreeTxt = `1순위 ${fpRow.count}/${totalModels}곳(공동 ${fpTied.length + 1}개)`;
    else agreeTxt = `1순위 ${fpRow.count}/${totalModels}곳`;
    const evTxt = s2 === 'good' ? '근거도 공공·공식 위주' : s2 === 'mid' ? '근거는 혼합' : (rev.total ? (rev.official === 0 ? '근거는 블로그·포털 위주(공공·공식 0건)' : '근거는 블로그·포털 위주') : '근거 집계 없음');
    const trTxt = word3 === '이력 없음' ? '9주 이력 없음' : word3 === '이번 주 밖' ? '이번 주 밖' : `9주 추이 ${word3}`;
    const soText = `${agreeTxt} · ${evTxt} · ${trTxt} → 공식 기관에서 확인.`;

    return {
      s1, word1, num1,
      s2, word2, num2,
      s3, word3, num3,
      soText,
      respEv: rev,
      fpTitle: fpRow ? `1순위 ${fpRow.count}/${totalModels}곳${vCount ? ` (표기 다른 ${fpVariants.map((r) => r.name).join('·')} ${vCount}곳 합치면 ${totalModels}곳)` : ''}` : '',
    };
  }
  function verdictRow(label, fullName, sig, word, nodes) {
    const tip = label === '①'
      ? '최근 4주 답변에서 몇 곳이 꺼냈는지와 1순위로 꼽은 AI 수'
      : label === '② 근거'
        ? '이번 주 이 질문에 대한 6곳 답변의 인용 유형 중 공공·공식(공공기관+참고자료) 비율'
        : '9주 순위 추이(비율·직전 주 대비 순위 변동)';
    return h('li', { class: 'verdict-row' },
      h('span', { class: `verdict-sig is-${sig}`, title: `${fullName}: ${word}` },
        h('span', { class: 'sig-dot', 'aria-hidden': 'true', text: sigChar(sig) }),
        ` ${label} ${word}`
      ),
      h('span', { class: 'verdict-num', title: tip }, ...nodes)
    );
  }
  function renderVerdict() {
    const slot = document.getElementById('verdict-slot');
    if (!slot) return;
    slot.textContent = '';
    const cert = state.cert;
    if (!cert || !cert.name) return;
    const c = ctx();
    const v = buildVerdictData(c);
    if (!v) return;
    const aside = h('aside', { class: 'verdict', id: 'verdict', 'aria-label': '결제 전 3신호 결론' },
      h('p', { class: 'verdict-title' },
        h('span', { class: 'verdict-kicker', title: '새 API 호출 없이 저장된 스냅샷 데이터만으로 계산합니다', text: '결제 전 3신호' }),
        h('span', { class: 'verdict-cert', text: `‘${cert.name}’` })
      ),
      h('ol', { class: 'verdict-list' },
        verdictRow('①', 'AI 합의도', v.s1, v.word1, v.num1),
        verdictRow('② 근거', '근거 출처', v.s2, v.word2, v.num2),
        verdictRow('③', '9주 추이', v.s3, v.word3, v.num3)
      ),
      h('p', { class: 'verdict-so' }, h('b', { text: '그래서' }), ' ', v.soText),
      h('button', {
        type: 'button', class: 'verdict-cta', id: 'verdict-cta',
        'aria-label': '학원비 결제 판정서 받기 — 예산과 기간을 고르면 판정과 저장용 PNG 카드를 만듭니다',
        onclick: () => openVerdictSheet(),
        text: '학원비 결제 판정서 받기 — 예산·기간 2탭 →',
      })
    );
    slot.appendChild(aside);
  }

  /* ------------------------------------------------- ‘학원비 결제 판정서’ */
  /* 규칙(페이지·README·PNG 카드에 공개 · 스냅샷 값만 사용):
     A 합의 = 4주 언급 ≥5/6 그리고 1순위 합의(표기 이형 포함) ≥4/6 → 2 /
              둘 중 하나만(4주 언급 ≥5/6 또는 1순위 합의 ≥3/6) → 1 / 그 외 → 0
     B 근거 = 이번 주 이 질문 답변 6곳의 인용 중 공공·공식(public+reference) 비중
              ≥50% good · ≥25% mid · <25% weak
     T 추이 = 3신호 ③ 상태(good 2 · mid 1 · low 0)
     판정: 예산 0원 → 무료·국비부터 /
           A+T≥4 이고 (예산 40만원 이상 → B=good) → 지금 결제 OK /
           A+T≥3 → 예산 40만원 이상 & B≠good → 재확인 필요 · 기간 6개월 이상 → 한 주 더 지켜보기 · 그 외 재확인 필요 /
           그 외 → 재확인 필요(AI 답도 흔들려요) */
  function classifyPaymentVerdict(A, B, T, budget, time) {
    if (budget === 'free') return 'free';
    if (A + T >= 4 && !(budget === 'high' && B !== 'good')) return 'ok';
    if (A + T >= 3) {
      if (budget === 'high' && B !== 'good') return 'check';
      if (time === 'half') return 'wait';
      return 'check';
    }
    return 'check';
  }

  function paymentInputs(c) {
    const cert = state.cert;
    if (!cert || !cert.name) return null;
    const v = buildVerdictData(c);
    if (!v) return null;
    const totalModels = c.models.length || 6;
    const row = findConsensusRow(c, cert);
    const fp = firstPickCounts(c);
    const fpRow = fp.find((r) => r.name === cert.name) || null;
    const fpVariants = fpRow ? fp.filter((r) => r !== fpRow && isVariantOf(r.name, cert.name)) : [];
    const vCount = fpVariants.reduce((a, r) => a + r.count, 0);
    const combined = fpRow ? fpRow.count + vCount : 0;
    const mentionHi = !!row && (row.mentioning || 0) >= totalModels - 1;
    let A = 0;
    if (mentionHi && combined >= 4) A = 2;
    else if (mentionHi || combined >= 3) A = 1;
    const T = v.s3 === 'good' ? 2 : v.s3 === 'mid' ? 1 : 0;
    const B = v.respEv ? v.respEv.level : 'none';
    return { cert, totalModels, row, fp, fpRow, fpVariants, vCount, combined, mentionHi, A, B, T, v, respEv: v.respEv, free: freeCandidates(c) };
  }

  function computePaymentVerdict(c, budget, time) {
    const inp = paymentInputs(c);
    if (!inp) return null;
    const { A, B, T, v, respEv, row, fpRow, totalModels, combined } = inp;
    const kind = classifyPaymentVerdict(A, B, T, budget, time);
    const headline = VERDICT_HEADLINES[kind];
    const weakB = B !== 'good';
    let explain;
    let next = '공식 기관에서 응시 자격·수수료를 확인한 뒤 결정하세요.';
    if (kind === 'free') {
      if (inp.free.length) {
        const top = inp.free.slice(0, 3).map((r) => `${r.name} ${r.mentioning}곳(${r.total}회)`).join(' · ');
        explain = `결제 전에 무료·국비 루트를 먼저 보세요: ${top}`;
      } else {
        explain = '무료·국비 자원은 이 질문 답변에 안 나와요 — 공식 기관에서 국비 지원 확인';
      }
      next = '내일배움카드·국민취업지원제도 등 공식 기관에서 지원 대상·한도를 확인하세요.';
    } else if (kind === 'ok') {
      explain = 'AI 6곳 답이 흔들리지 않아요. 결제 전에 공식 기관에서 응시 자격·수수료만 확인하세요.'
        + (weakB ? ' 단, 근거는 블로그·포털 위주 — 공식 기관에서 교차 확인.' : '');
    } else if (kind === 'wait') {
      explain = '지금은 경계선이에요. ★ 찜해 두면 다음 주 월요일 갱신 때 지난주 대비 변동이 맨 위에 뜹니다.';
      next = '★ 찜해 두고 다음 주 갱신 때 변동을 확인하세요.';
    } else if (A + T >= 3 && budget === 'high' && weakB) {
      explain = `고액 결제인데 공공·공식 근거 ${respEv.official}건뿐(이번 주 답변 인용 ${respEv.total}건 중 ${respEv.share}%) — 공식 기관 확인 필수.`;
    } else if (A + T >= 3) {
      const ranked = inp.fp.filter((r) => r.count > 0).slice(0, 4);
      const split = ranked.length > 1 && ranked[0].count < totalModels
        ? `1순위가 갈렸어요(${ranked.map((r) => `${r.name} ${r.count}`).join(' · ')}) 또는 최근 조정. `
        : '최근 조정이 있거나 근거가 약해요. ';
      explain = `${split}공식 기관에서 응시 자격·수수료를 확인한 뒤 결정하세요.`;
    } else {
      explain = 'AI 답도 흔들려요 — 다른 후보와 비교해 보세요.';
    }

    /* 가장 가까운 대안 조건 1개 (한 가지만 바꿨을 때 판정이 달라지는 경우) */
    const rank = { ok: 0, free: 1, wait: 2, check: 3 };
    let alt = null;
    let altRank = 99;
    for (const b of PAYMENT_BUDGETS) {
      if (b.id === budget) continue;
      const k = classifyPaymentVerdict(A, B, T, b.id, time);
      if (k === kind || rank[k] >= altRank) continue;
      altRank = rank[k];
      alt = `다른 조건: 예산 ‘${b.label}’ → ${VERDICT_HEADLINES[k]}`;
    }
    for (const t of PAYMENT_TIMES) {
      if (t.id === time) continue;
      const k = classifyPaymentVerdict(A, B, T, budget, t.id);
      if (k === kind || rank[k] >= altRank) continue;
      altRank = rank[k];
      alt = `다른 조건: 기간 ‘${t.label}’ → ${VERDICT_HEADLINES[k]}`;
    }

    const ev1Text = `${row ? `4주 언급 ${row.mentioning}/${totalModels}곳` : '4주 언급 집계 없음'}${fpRow ? ` · 1순위 ${fpRow.count}/${totalModels}곳${inp.vCount > 0 ? `(합쳐 ${combined}곳)` : ''}` : ' · 1순위 0곳'}`;
    const ev2Text = `이번 주 답변 인용 ${respEv.total}건 중 공공·공식 ${respEv.official}건(${respEv.share}%)`;
    const ev3Text = v.num3.join('').replace(/^ · /, '');
    const evidence = [
      { idx: '①', sig: v.s1, text: ev1Text },
      { idx: '②', sig: v.s2, text: ev2Text },
      { idx: '③', sig: v.s3, text: `${v.word3} · ${ev3Text}` },
    ];
    return { kind, headline, explain, next, alt, evidence, inputs: inp };
  }

  function sheetTargetLine(c) {
    const data = state.data;
    return `‘${state.cert ? state.cert.name : '—'}’ · ${c.sc.label} · ${data.week_label}주 (${data.week_start}) 측정 · 출처: GenRank.com`;
  }
  function makeChip(label, pressed, onclick, dataset) {
    return h('button', {
      type: 'button', class: 'chip', 'aria-pressed': pressed ? 'true' : 'false',
      dataset: dataset || null, onclick,
    }, pressed ? `✓ ${label}` : label);
  }
  function fillSheetControls(c) {
    const goal = document.getElementById('sheet-goal');
    const budget = document.getElementById('sheet-budget');
    const time = document.getElementById('sheet-time');
    const target = document.getElementById('sheet-target');
    if (target) target.textContent = sheetTargetLine(c);
    if (goal) {
      goal.textContent = '';
      goal.appendChild(h('span', { class: 'sheet-q-label', text: '목표' }));
      goal.appendChild(h('div', { class: 'chip-row' }, state.data.scenarios.map((sc) => makeChip(
        sc.label, sc.id === state.scenarioId,
        () => switchScenarioInSheet(sc.id), { goal: sc.id }
      ))));
    }
    if (budget) {
      budget.textContent = '';
      budget.appendChild(h('span', { class: 'sheet-q-label', text: '예산' }));
      budget.appendChild(h('div', { class: 'chip-row' }, PAYMENT_BUDGETS.map((b) => makeChip(
        b.label, state.payment.budget === b.id,
        () => {
          state.payment.budget = b.id;
          renderVerdictSheet();
          const el = document.querySelector(`#sheet-budget .chip[data-val="${b.id}"]`);
          if (el) el.focus();
        }, { val: b.id }
      ))));
    }
    if (time) {
      time.textContent = '';
      time.appendChild(h('span', { class: 'sheet-q-label', text: '기간' }));
      time.appendChild(h('div', { class: 'chip-row' }, PAYMENT_TIMES.map((t) => makeChip(
        t.label, state.payment.time === t.id,
        () => {
          state.payment.time = t.id;
          renderVerdictSheet();
          const el = document.querySelector(`#sheet-time .chip[data-val="${t.id}"]`);
          if (el) el.focus();
        }, { val: t.id }
      ))));
    }
  }

  function renderVerdictSheet() {
    const c = ctx();
    const prev = document.getElementById('sheet-preview');
    if (prev) prev.hidden = true;
    lastCardFile = null;
    fillSheetControls(c);
    const result = document.getElementById('sheet-result');
    if (!result) return;
    result.textContent = '';
    const { budget, time } = state.payment;
    if (!budget || !time) {
      currentSheetVerdict = null;
      result.appendChild(h('p', { class: 'sheet-hint', text: '예산과 기간을 고르면 판정이 나와요.' }));
      return;
    }
    const pv = computePaymentVerdict(c, budget, time);
    if (!pv) return;
    currentSheetVerdict = pv;
    result.appendChild(h('div', { class: `sheet-stamp is-${pv.kind}` },
      h('span', { class: 'sheet-stamp-kicker', text: '판 정' }),
      h('strong', { class: 'sheet-verdict-label', text: pv.headline })
    ));
    result.appendChild(h('p', { class: 'sheet-desc', text: pv.explain }));
    result.appendChild(h('ul', { class: 'sheet-evidence' }, pv.evidence.map((e) => h('li', { class: 'sheet-ev' },
      h('span', { class: 'sheet-ev-txt', text: `${e.idx} ${e.text}` }),
      h('span', { class: `sheet-ev-sig is-${e.sig}`, 'aria-hidden': 'true', text: sigChar(e.sig) })
    ))));
    result.appendChild(h('p', { class: 'sheet-next' }, h('b', { text: '다음: ' }), pv.next));
    if (pv.alt) result.appendChild(h('p', { class: 'sheet-alt', text: pv.alt }));
  }

  function restoreSheetFocus() {
    if (sheetOpener && document.contains(sheetOpener)) sheetOpener.focus();
    else {
      const cta = document.getElementById('verdict-cta');
      if (cta) cta.focus();
    }
  }
  function openVerdictSheet() {
    const sheet = document.getElementById('verdict-sheet');
    if (!sheet) return;
    sheetOpener = document.getElementById('verdict-cta') || document.activeElement;
    renderVerdictSheet();
    if (typeof sheet.showModal === 'function') {
      if (!sheet.open) sheet.showModal();
    } else {
      sheet.setAttribute('open', '');
      sheet.classList.add('is-fallback');
    }
  }
  function closeVerdictSheet() {
    const sheet = document.getElementById('verdict-sheet');
    if (!sheet) return;
    if (typeof sheet.close === 'function' && sheet.open) sheet.close();
    else {
      sheet.removeAttribute('open');
      sheet.classList.remove('is-fallback');
      restoreSheetFocus();
    }
  }
  function switchScenarioInSheet(id) {
    if (!state.data.scenarios.some((s) => s.id === id)) return;
    state.scenarioId = id;
    state.trendMode = 'all';
    state.cert = defaultCertFor(ctx());
    updateHash();
    syncBarHeight();
    renderScenarioCards();
    renderReport();
    sheetOpener = document.getElementById('verdict-cta') || sheetOpener;
    renderVerdictSheet();
    const chip = document.querySelector(`#sheet-goal .chip[data-goal="${id}"]`);
    if (chip) chip.focus();
  }

  /* 1080×1350 PNG 카드 — Canvas API 직접 그리기, 외부 라이브러리·폰트·이미지 0 */
  function wrapCanvasText(g, text, maxWidth) {
    const out = [];
    for (const para of String(text == null ? '' : text).split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const trial = line ? `${line} ${word}` : word;
        if (g.measureText(trial).width <= maxWidth) { line = trial; continue; }
        if (line) out.push(line);
        if (g.measureText(word).width <= maxWidth) { line = word; continue; }
        let chunk = '';
        for (const ch of Array.from(word)) {
          if (chunk && g.measureText(chunk + ch).width > maxWidth) { out.push(chunk); chunk = ch; }
          else chunk += ch;
        }
        line = chunk;
      }
      out.push(line);
    }
    return out;
  }
  function fitCanvasFont(g, text, weight, family, maxSize, minSize, maxWidth) {
    let size = maxSize;
    g.font = `${weight} ${size}px ${family}`;
    while (g.measureText(text).width > maxWidth && size > minSize) {
      size -= 2;
      g.font = `${weight} ${size}px ${family}`;
    }
    return size;
  }
  function drawVerdictCard(c, pv) {
    const W = 1080;
    const H = 1350;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext('2d');
    const data = state.data;
    const sc = c.sc;
    const ink = '#191712';
    const paper = '#f6f2e9';
    const paper2 = '#efeadf';
    const accent = '#b8402a';
    const muted = '#6f685c';
    const green = '#1f6b4f';
    const amber = '#8a5a12';
    const F = '"Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", "Noto Sans CJK KR", system-ui, sans-serif';
    const SERIF = '"Nanum Myeongjo", "Noto Serif KR", "Noto Serif CJK KR", "AppleMyungjo", Georgia, serif';
    const M = 78;
    const innerW = W - M * 2;

    g.fillStyle = paper;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = ink;
    g.lineWidth = 6;
    g.strokeRect(24, 24, W - 48, H - 48);
    g.textBaseline = 'alphabetic';

    /* header */
    g.fillStyle = ink;
    g.textAlign = 'left';
    g.font = `800 30px ${F}`;
    g.fillText('AI 자격증 상담소 · 학원비 결제 판정서', M, 92);
    g.fillStyle = muted;
    g.textAlign = 'right';
    g.font = `700 26px ${F}`;
    g.fillText(`${data.week_label}주 · ${data.week_start} 측정`, W - M, 92);
    g.strokeStyle = '#c9c0ae';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(M, 118);
    g.lineTo(W - M, 118);
    g.stroke();

    /* question */
    g.textAlign = 'left';
    g.fillStyle = ink;
    g.font = `800 42px ${SERIF}`;
    let y = 180;
    const qLines = wrapCanvasText(g, `“${sc.question.text}”`, innerW).slice(0, 2);
    for (const ln of qLines) { g.fillText(ln, M, y); y += 54; }

    /* verdict stamp box */
    const boxX = M;
    const boxY = Math.max(y + 6, 258);
    const boxW = innerW;
    const boxH = 320;
    g.fillStyle = paper2;
    g.fillRect(boxX, boxY, boxW, boxH);
    const kindColor = pv.kind === 'ok' ? green : pv.kind === 'free' ? accent : pv.kind === 'wait' ? amber : ink;
    g.strokeStyle = kindColor;
    g.lineWidth = 5;
    g.strokeRect(boxX, boxY, boxW, boxH);
    g.textAlign = 'center';
    g.fillStyle = accent;
    g.font = `800 28px ${F}`;
    g.fillText('판 정', W / 2, boxY + 54);
    let labelSize = 88;
    g.font = `900 ${labelSize}px ${SERIF}`;
    while (g.measureText(pv.headline).width > boxW - 60 && labelSize > 56) {
      labelSize -= 6;
      g.font = `900 ${labelSize}px ${SERIF}`;
    }
    g.fillStyle = kindColor;
    g.fillText(pv.headline, W / 2, boxY + 160);
    g.fillStyle = ink;
    g.font = `600 28px ${F}`;
    const expLines = wrapCanvasText(g, pv.explain, boxW - 70).slice(0, 3);
    let ey = boxY + 212;
    for (const ln of expLines) { g.fillText(ln, W / 2, ey); ey += 40; }

    /* target */
    let ty = boxY + boxH + 70;
    g.textAlign = 'left';
    g.fillStyle = muted;
    g.font = `800 26px ${F}`;
    g.fillText('대상', M, ty);
    g.fillStyle = ink;
    fitCanvasFont(g, state.cert ? state.cert.name : '—', 800, SERIF, 34, 24, innerW - 76);
    g.fillText(state.cert ? state.cert.name : '—', M + 76, ty);

    /* evidence rows */
    ty += 34;
    g.strokeStyle = '#c9c0ae';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(M, ty);
    g.lineTo(W - M, ty);
    g.stroke();
    ty += 20;
    const sigText = ['①', '②', '③'];
    pv.evidence.forEach((e, i) => {
      const ry = ty + 28 + i * 66;
      const line = `${sigText[i]} ${e.text}`;
      g.textAlign = 'left';
      g.fillStyle = ink;
      fitCanvasFont(g, line, 700, F, 29, 20, innerW - 70);
      g.fillText(line, M, ry);
      g.textAlign = 'right';
      g.fillStyle = e.sig === 'good' ? green : e.sig === 'mid' ? amber : accent;
      g.font = `800 40px ${F}`;
      g.fillText(sigChar(e.sig), W - M, ry + 2);
    });

    /* 내 조건 */
    const condY = ty + 28 + pv.evidence.length * 66 + 28;
    g.strokeStyle = '#c9c0ae';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(M, condY - 34);
    g.lineTo(W - M, condY - 34);
    g.stroke();
    g.textAlign = 'left';
    g.fillStyle = muted;
    g.font = `800 26px ${F}`;
    g.fillText('내 조건', M, condY);
    g.fillStyle = ink;
    const bLabel = (PAYMENT_BUDGETS.find((b) => b.id === state.payment.budget) || {}).label || '';
    const tLabel = (PAYMENT_TIMES.find((t) => t.id === state.payment.time) || {}).label || '';
    const condText = `${sc.label} · 예산 ${bLabel} · 기간 ${tLabel}`;
    fitCanvasFont(g, condText, 700, F, 30, 22, innerW - 118);
    g.fillText(condText, M + 118, condY);
    g.fillStyle = muted;
    const nextLine = `다음: ${pv.next}`;
    fitCanvasFont(g, nextLine, 600, F, 27, 20, innerW);
    g.fillText(nextLine, M, condY + 52);

    /* footer */
    const footY = H - 116;
    g.strokeStyle = ink;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(M, footY - 40);
    g.lineTo(W - M, footY - 40);
    g.stroke();
    g.fillStyle = muted;
    const mv = (data.methodology && data.methodology.current && data.methodology.current.version) || '—';
    const fine = `출처: GenRank.com (API v2 · 방법론 v${mv}) · 주간 응답 통계로 계산한 참고 판정 · 합격·취업·수수료를 보장하지 않음`;
    fitCanvasFont(g, fine, 600, F, 23, 17, innerW);
    g.fillText(fine, M, footY);
    g.fillStyle = accent;
    g.font = `700 24px ${F}`;
    g.fillText('jinrov41-spec.github.io/ai-cert-counselor', M, footY + 40);
    return canvas;
  }

  function saveVerdictCard() {
    if (!currentSheetVerdict) return;
    const c = ctx();
    const pv = currentSheetVerdict;
    const canvas = drawVerdictCard(c, pv);
    const safeCert = String(state.cert ? state.cert.name : '자격증').replace(/[\\/:*?"<>|\s]+/g, '_');
    const filename = `결제판정서_${state.data.week_label}_${safeCert}.png`;
    const done = (blob) => {
      if (!blob) {
        const result = document.getElementById('sheet-result');
        if (result) result.appendChild(h('p', { class: 'sheet-desc', text: 'PNG를 만들지 못했어요. 화면의 판정을 캡처해 주세요.' }));
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      const img = document.getElementById('sheet-preview-img');
      const prev = document.getElementById('sheet-preview');
      if (img && prev) { img.src = url; prev.hidden = false; }
      lastCardFile = new File([blob], filename, { type: 'image/png' });
      window.__lastVerdictCard = { width: canvas.width, height: canvas.height, filename, size: blob.size };
    };
    if (canvas.toBlob) canvas.toBlob(done, 'image/png');
    else {
      try {
        const dataUrl = canvas.toDataURL('image/png');
        const bin = atob(dataUrl.split(',')[1]);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
        done(new Blob([arr], { type: 'image/png' }));
      } catch (_) { done(null); }
    }
  }

  async function shareVerdictCard() {
    const pv = currentSheetVerdict;
    const btn = document.getElementById('sheet-share');
    const text = pv
      ? `학원비 결제 판정서 — ‘${state.cert.name}’ ${pv.headline} (측정 주 ${state.data.week_label} · 출처: GenRank.com)`
      : '학원비 결제 판정서 — AI 자격증 상담소';
    try {
      if (lastCardFile && navigator.canShare && navigator.canShare({ files: [lastCardFile] })) {
        await navigator.share({ files: [lastCardFile], title: '학원비 결제 판정서', text });
        return;
      }
      if (navigator.share) {
        await navigator.share({ title: '학원비 결제 판정서', text, url: APP_URL });
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(`${text} ${APP_URL}`);
        if (btn) {
          btn.textContent = '링크 복사됨';
          setTimeout(() => { btn.textContent = '공유'; }, 2000);
        }
        return;
      }
      if (btn) btn.textContent = '공유 미지원';
    } catch (_) { /* user cancelled share — keep the button label */ }
  }

  function wireSheet() {
    const sheet = document.getElementById('verdict-sheet');
    const closeBtn = document.getElementById('sheet-close');
    const pngBtn = document.getElementById('sheet-png');
    const shareBtn = document.getElementById('sheet-share');
    if (closeBtn) closeBtn.addEventListener('click', closeVerdictSheet);
    if (pngBtn) pngBtn.addEventListener('click', saveVerdictCard);
    if (shareBtn) shareBtn.addEventListener('click', shareVerdictCard);
    if (sheet) {
      sheet.addEventListener('close', restoreSheetFocus);
      sheet.addEventListener('click', (e) => { if (e.target === sheet) closeVerdictSheet(); });
    }
  }

  function renderCertBar() {
    const root = document.getElementById('cert-bar');
    if (!root) return;
    root.textContent = '';
    const c = ctx();
    let top = c.consensus.filter((r) => r.mentioning > 0).slice(0, 8);
    if (state.cert) {
      const sel = c.consensus.find((r) => certMatches(r, state.cert));
      if (sel && !top.includes(sel)) top = [sel, ...top.slice(0, 7)];
      top = top.slice().sort((a, b) => (certMatches(b, state.cert) ? 1 : 0) - (certMatches(a, state.cert) ? 1 : 0));
    }
    if (!top.length) return;
    const chips = h('div', { class: 'cert-chips', 'aria-label': '자격증별로 보기 — 이름을 누르면 리포트 전체가 그 자격증을 짚어 줍니다. 옆 ☆은 찜하기(이 브라우저에만 저장)' });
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
  /* 6행 리스트: AI 이름 + 1순위 자격증 1줄. 모델명·비중·2~6위·인용 도메인은 행을 누르면 열림. */
  function renderSectionPicks(c) {
    const sec = h('section', { class: 'block', id: 's1', 'aria-labelledby': 's1-title' });
    sec.appendChild(h('div', { class: 'block-head' },
      h('span', { class: 'block-num', text: '①', 'aria-hidden': 'true' }),
      h('h3', { class: 'block-title', id: 's1-title', text: '6곳이 가장 먼저 꼽은 자격증' })
    ));
    const list = h('div', { class: 'picks-list' });
    const picks = (c.sc.derived && c.sc.derived.first_picks) || [];
    const weightTip = 'GenRank 종합 점수에 반영되는 비중입니다(6곳 합 100%).';
    for (const m of c.models) {
      const p = picks.find((x) => x.model_id === m.modelId);
      const ok = !!(p && p.first && p.status === 'ok');
      const det = h('details', { class: 'pick-row', dataset: { model: m.modelId } });
      det.appendChild(h('summary', { class: 'pick-summary', title: ok ? `${m.label} 1순위: ${p.first.name} — 누르면 2~6위·인용 도메인 보기` : null },
        h('span', { class: 'ai-dot', style: { '--mc': m.color } }),
        h('span', { class: 'ai-name', text: m.label }),
        ok
          ? h('strong', { class: 'pick-cert', text: p.first.name })
          : h('span', { class: 'pick-cert is-empty', text: p && p.status === 'empty' ? '답하지 않음' : '답변 없음' }),
        h('span', { class: 'chev', 'aria-hidden': 'true', text: '+' })
      ));
      const body = h('div', { class: 'pick-body' });
      if (!ok) {
        body.appendChild(h('p', { class: 'pick-empty', text: p && p.status === 'empty' ? '이 질문에는 답하지 않았어요.' : '이번 주 답변을 받지 못했어요.' }));
      } else {
        body.appendChild(h('p', { class: 'pick-meta', title: m.weight != null ? weightTip : null,
          text: `${m.name || m.apiName}${m.weight != null ? ` · 비중 ${Math.round(m.weight * 100)}%` : ''}` }));
        const rest = (p.top || []).slice(1, 6);
        if (rest.length) {
          body.appendChild(h('ol', { class: 'pick-rest' },
            rest.map((e) => h('li', {}, h('span', { text: `${e.rank}.` }), e.name))
          ));
        }
        const domains = (p.citation_domains || []).slice(0, 3);
        if (domains.length) body.appendChild(h('p', { class: 'pick-src', text: `인용: ${domains.join(' · ')}` }));
        body.appendChild(h('button', { type: 'button', class: 'pick-open', text: '이 AI 답변 원문 보기 ↓', onclick: () => openAnswer(m.modelId) }));
      }
      det.appendChild(body);
      list.appendChild(det);
    }
    sec.appendChild(list);
    return sec;
  }

  /* ---------------------------------------------------- ② consensus / split */
  function renderSectionConsensus(c) {
    const sec = h('section', { class: 'block', id: 's2', 'aria-labelledby': 's2-title' });
    sec.appendChild(h('div', { class: 'block-head' },
      h('span', { class: 'block-num', text: '②', 'aria-hidden': 'true' }),
      h('h3', { class: 'block-title', id: 's2-title', text: '4주 만장일치 vs 엇갈림' })
    ));

    const rows = c.consensus.slice(0, 14);
    if (!rows.length) {
      sec.appendChild(h('p', { class: 'state-desc', text: '이 질문은 집계된 자격증이 없어요.' }));
      return sec;
    }

    // Legend goes ABOVE the list (compact short names, one line)
    const legend = h('div', { class: 'cons-legend', 'aria-label': `칸 순서(왼쪽부터): ${c.models.map((m) => m.label).join(', ')}` },
      c.models.map((m) => h('span', { class: 'cons-legend-item', title: m.label },
        h('span', { class: 'ai-dot', style: { '--mc': m.color } }),
        m.short
      ))
    );
    sec.appendChild(legend);

    const HEAD_ROWS = 5;
    const list = h('div', { class: 'consensus-list' });
    for (const row of rows.slice(0, HEAD_ROWS)) list.appendChild(consensusRowEl(c, row, rows));
    sec.appendChild(list);

    // 나머지 자격증 + 카테고리 전체 4주 표를 하나의 접힘으로 병합
    const tailRows = rows.slice(HEAD_ROWS);
    const mx = c.category && c.category.matrix;
    const hasMx = !!(mx && mx.rows && mx.rows.length);
    if (tailRows.length || hasMx) {
      const mxRows = hasMx ? Math.min(10, mx.rows.length) : 0;
      const mxModels = hasMx ? (mx.surfaces || []).length : 0;
      const labelParts = [];
      if (tailRows.length) labelParts.push(`전체 ${rows.length}개`);
      if (hasMx) labelParts.push('카테고리 4주 표');
      const smallParts = [];
      if (hasMx) smallParts.push(`${mxRows}행×${mxModels}곳`);
      else if (tailRows.length) smallParts.push(`${HEAD_ROWS + 1}~${rows.length}위`);
      const more = h('details', { class: 'more cons-more' },
        h('summary', {}, h('span', {}, `${labelParts.join(' · ')} 보기 `, h('small', { text: smallParts.join(' · ') })))
      );
      const body = h('div', { class: 'more-body' });
      if (tailRows.length) {
        const tailList = h('div', { class: 'consensus-list' });
        for (const row of tailRows) tailList.appendChild(consensusRowEl(c, row, rows));
        body.appendChild(tailList);
      }
      if (hasMx) {
        const surfaces = mx.surfaces || [];
        const mxWrap = h('div', { class: 'mx-wrap' },
          h('p', { class: 'mx-caption', text: `‘${c.category.name_ko}’ 질문 전체 합산 · 4주 언급 횟수` })
        );
        mxWrap.appendChild(h('div', { class: 'mx-models' },
          h('span', { text: '' }),
          surfaces.map((s) => {
            const info = modelInfo(s.model_id, s.name);
            return h('span', { text: info.short || info.label, title: info.label });
          })
        ));
        for (const r of mx.rows.slice(0, 10)) {
          const rowEl = h('div', { class: 'mx-row' }, h('span', { class: 'mx-name', text: r.name, title: r.name }));
          surfaces.forEach((s, i) => {
            const cell = (r.cells || [])[i] || { mentions: 0, trials: 0 };
            const cls = cell.mentions === 0 ? 'is-zero' : cell.mentions >= 8 ? 'is-hi' : cell.mentions >= 4 ? 'is-mid' : '';
            rowEl.appendChild(h('span', { class: `mx-val ${cls}`.trim(), title: `${modelInfo(s.model_id, s.name).label}: ${cell.mentions}회 / ${cell.trials}회`, text: String(cell.mentions) }));
          });
          mxWrap.appendChild(rowEl);
        }
        mxWrap.appendChild(h('p', { class: 'note', text: '숫자는 4주 동안 그 AI의 답변에 이름이 나온 횟수입니다. 한 AI가 이 질문에 답한 횟수는 모든 행이 같습니다.' }));
        body.appendChild(mxWrap);
      }
      more.appendChild(body);
      sec.appendChild(more);
    }
    return sec;
  }
  function consensusRowEl(c, row, allRows) {
    const badge = badgeFor(row.mentioning, c.models.length);
    const isVariant = familyKey(row.name).generic && allRows.some((o) => o !== row && isVariantOf(row.name, o.name));
    return h('div', {
      class: `cons-row ${certMatches(row, state.cert) ? 'is-selected' : ''}`.trim(),
      dataset: { entityId: row.id, entityName: row.name },
    },
      h('div', { class: 'cons-name' },
        h('button', { type: 'button', class: 'entity-link', text: row.name, title: `${row.name} 자세히 보기`, onclick: () => selectCert({ id: row.id, name: row.name }) }),
        isVariant ? h('span', { class: 'variant-tag', title: '같은 자격증을 AI마다 다르게 표기한 이름입니다 (예: 컴퓨터활용능력 1급 vs 컴퓨터활용능력 자격증)', text: '표기 다름' }) : null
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
      h('span', { class: `cons-badge ${badge.cls}`, title: `4주간 ${c.models.length}곳 중 ${row.mentioning}곳이 답변에 꺼냄`, text: badge.text })
    );
  }
  function badgeFor(mentioning, total) {
    if (mentioning >= total) return { cls: 'is-all', text: `${total}/${total}` };
    if (mentioning >= Math.ceil(total * 2 / 3)) return { cls: 'is-most', text: `${mentioning}/${total}` };
    if (mentioning >= 2) return { cls: 'is-some', text: `${mentioning}/${total}` };
    if (mentioning === 1) return { cls: 'is-one', text: `1/${total}` };
    return { cls: '', text: `0/${total}` };
  }

  /* ------------------------------------------------------- ③ answer texts */
  function renderSectionAnswers(c) {
    const sec = h('section', { class: 'block', id: 's3', 'aria-labelledby': 's3-title' });
    sec.appendChild(h('div', { class: 'block-head' },
      h('span', { class: 'block-num', text: '③', 'aria-hidden': 'true' }),
      h('h3', { class: 'block-title', id: 's3-title', text: 'AI별 실제 답변 원문' })
    ));
    let citeCount = 0;
    for (const m of c.models) {
      const r = c.responsesByModel.get(m.modelId);
      if (r && Array.isArray(r.citations)) citeCount += r.citations.length;
    }
    const fold = h('details', { class: 'more answers-fold', id: 'answers-fold' },
      h('summary', {}, h('span', {}, `AI ${c.models.length}곳 답변 원문·인용 ${citeCount}건 보기 `, h('small', { text: '1곳씩 열림' })))
    );
    const foldBody = h('div', { class: 'more-body' });
    const wrap = h('div', { class: 'answers' });
    const weightTip = 'GenRank 종합 점수에 반영되는 비중입니다(6곳 합 100%).';
    for (const m of c.models) {
      const resp = c.responsesByModel.get(m.modelId);
      if (!resp) {
        wrap.appendChild(h('div', { class: 'answer-card is-empty' }, h('p', { class: 'pick-empty', text: `${m.label}: 이번 주 답변 없음` })));
        continue;
      }
      const ok = resp.status === 'ok';
      const ents = (resp.entities || []).slice().sort((a, b) => (a.rank || 99) - (b.rank || 99));
      const first = ents[0];
      const det = h('details', { class: 'answer-card', dataset: { model: m.modelId } });
      det.addEventListener('toggle', () => {
        if (!det.open) return;
        document.querySelectorAll('#report details.answer-card').forEach((other) => { if (other !== det) other.open = false; });
      });
      det.appendChild(h('summary', { class: 'answer-summary' },
        h('span', { class: 'ai-dot', style: { '--mc': m.color } }),
        h('span', { class: 'answer-ai', text: m.label }),
        h('span', { class: 'answer-top' }, first ? [h('b', { text: '1순위' }), first.name] : '답변 없음'),
        h('span', { class: 'chev', 'aria-hidden': 'true', text: '+' })
      ));
      if (!ok) {
        det.appendChild(h('p', { class: 'answer-empty', text: resp.status === 'empty' ? '이 질문에는 답하지 않았어요.' : '이번 주 답변을 받지 못했어요.' }));
        wrap.appendChild(det);
        continue;
      }
      const body = h('div', { class: 'answer-body' });
      body.appendChild(h('p', { class: 'answer-model', title: m.weight != null ? weightTip : null, text: `${m.name || m.apiName}${m.weight != null ? ` · 비중 ${Math.round(m.weight * 100)}%` : ''}` }));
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
            h('a', { href: cleanUrl(ct.url), target: '_blank', rel: 'noopener noreferrer', text: ct.domain || ct.url }),
            ct.title ? h('span', { class: 'cite-title', text: `— ${ct.title}` }) : null
          )))
        ));
      } else {
        body.appendChild(h('div', { class: 'answer-block' }, h('h4', { text: '인용한 곳' }), h('p', { class: 'note', style: { marginTop: '0' }, text: '이 답변에는 인용 링크가 기록되지 않았습니다.' })));
      }
      body.appendChild(h('p', { class: 'answer-caption', text: 'AI가 질문자에게 되묻는 문장까지 원문 그대로 옮긴 답변입니다.' }));
      body.appendChild(h('div', { class: 'answer-text', html: formatAnswer(resp.response_text || '(원문 없음)') }));
      body.appendChild(h('p', { class: 'answer-foot', text: `측정 ${fmtKst(resp.measured_at)}` }));
      det.appendChild(body);
      wrap.appendChild(det);
    }
    foldBody.appendChild(wrap);
    fold.appendChild(foldBody);
    sec.appendChild(fold);
    return sec;
  }
  function openAnswer(modelId) {
    const fold = document.getElementById('answers-fold');
    if (fold) fold.open = true;
    let card = null;
    document.querySelectorAll('#report details.answer-card').forEach((d) => {
      if (d.dataset.model === modelId) card = d;
      else d.open = false;
    });
    if (!card) return;
    card.open = true;
    requestAnimationFrame(() => card.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  /* ------------------------------------------------------------ ④ 9-week trend */
  function renderSectionTrend(c) {
    const sec = h('section', { class: 'block', id: 's4', 'aria-labelledby': 's4-title' });
    sec.appendChild(h('div', { class: 'block-head' },
      h('span', { class: 'block-num', text: '④', 'aria-hidden': 'true' }),
      h('h3', { class: 'block-title', id: 's4-title', text: '9주 순위 추이' })
    ));

    const controls = h('div', { class: 'trend-controls', id: 'trend-controls' });
    const rowAll = h('div', { class: 'seg-row', role: 'tablist', 'aria-label': '추이 보기 선택' },
      h('button', { type: 'button', class: 'seg-btn', role: 'tab', dataset: { mode: 'all' }, 'aria-selected': 'true', title: '종합 — 6곳 중 몇 %가 꼽았나', text: `${c.models.length}곳 중 %`, onclick: () => setTrendMode('all') }),
      c.models.map((m) => h('button', {
        type: 'button', class: 'seg-btn', role: 'tab', dataset: { mode: m.modelId }, 'aria-selected': 'false', title: `${m.label}의 9주 순위`,
        onclick: () => setTrendMode(m.modelId),
      }, h('span', { class: 'ai-dot', style: { '--mc': m.color } }), m.short))
    );
    controls.appendChild(rowAll);
    sec.appendChild(controls);

    sec.appendChild(h('div', { class: 'chart-card' },
      h('div', { id: 'trend-visual' })
    ));

    // movers — two compact text lines (▲ / ▼), no chips
    const changes = ((c.sc.history && c.sc.history.derived && c.sc.history.derived.week_change) || []);
    const up = changes.filter((m) => m.delta > 0 && m.mentioned_by > 0).sort((a, b) => b.delta - a.delta || a.rank - b.rank).slice(0, 3);
    const down = changes.filter((m) => m.delta < 0 && m.mentioned_by > 0).sort((a, b) => a.delta - b.delta || a.rank - b.rank).slice(0, 3);
    const moverLine = (cls, label, items) => h('p', { class: `mover-line ${cls}` },
      h('b', { text: label }), ' ',
      items.length
        ? items.map((m, i) => [i ? ' · ' : '', `${m.name} ${m.delta > 0 ? '+' : '−'}${Math.abs(m.delta)}`])
        : '지난주와 순위가 바뀐 자격증이 없습니다.'
    );
    sec.appendChild(h('div', { class: 'movers' },
      moverLine('is-up', '▲ 올랐어요', up),
      moverLine('is-down', '▼ 내렸어요', down)
    ));

    // Category-wide ranking (previous_rank from GenRank)
    if (c.category && c.category.rankings && c.category.rankings.rankings && c.category.rankings.rankings.length) {
      const rk = c.category.rankings;
      const details = h('details', { class: 'more' },
        h('summary', {}, h('span', {}, '카테고리 전체 순위 상위 15 보기 ', h('small', { text: `전체 ${rk.total}개` })))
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
      body.appendChild(h('p', { class: 'note', text: `GenRank 카테고리 순위(${rk.methodology_version ? '방법론 v' + rk.methodology_version : ''})는 여러 질문의 4주 점수를 합산한 공식 순위, ▲▼는 직전 판(${rk.previous_week || '—'}) 대비.` }));
      details.appendChild(body);
      sec.appendChild(details);
    }
    return sec;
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
    const isAgg = state.trendMode === 'all';
    if (!c.hist.weeks || !c.hist.weeks.length) {
      root.appendChild(h('p', { class: 'chart-empty', text: '이 질문의 9주 이력이 아직 없어요.' }));
      return;
    }
    const rootWidth = Math.floor(root.clientWidth || 320);
    const narrow = (window.innerWidth || 1200) <= 640 || rootWidth < 480;
    const width = narrow ? Math.max(300, Math.min(420, rootWidth)) : Math.max(420, Math.min(1000, rootWidth - 8));
    const height = narrow ? 250 : 300;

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
      subtitle = '';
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
      subtitle = '';
    }

    root.appendChild(h('p', { class: 'chart-title', title: isAgg ? '측정 대상 AI가 12/6부터 6곳(이전 8곳)으로 바뀌어 비율(%)로 비교' : '그 주 답변에 나온 순서(1위가 맨 위) · 꺾인 곳은 그 주에 꼽지 않은 주', text: chartTitle }));
    if (!series.length) {
      root.appendChild(h('p', { class: 'chart-empty', text: isAgg ? '표시할 추이 데이터가 없어요.' : '이 AI는 최근 9주 사이에 이 질문의 답변에서 이 자격증을 꼽지 않았습니다.' }));
      return;
    }
    const box = h('div', { class: 'chart-box', id: 'chart-box' });
    root.appendChild(box);
    drawChart(box, {
      width,
      height,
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
    const legendSeries = selectedName ? series.slice().sort((a, b) => (b.name === selectedName ? 1 : 0) - (a.name === selectedName ? 1 : 0)) : series;
    for (const s of legendSeries) {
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
    const W = width;
    const H = height;
    const narrow = W < 480;
    const pad = { l: narrow ? 38 : 44, r: narrow ? 12 : 16, t: 22, b: narrow ? 30 : 28 };
    const plotW = W - pad.l - pad.r;
    const plotH = H - pad.t - pad.b;
    const n = labels.length;
    const x = (i) => pad.l + (n <= 1 ? plotW / 2 : (plotW * i) / (n - 1));
    const y = (v) => {
      const t = clamp(v / (yMax || 1), 0, 1);
      return pad.t + (1 - t) * plotH;
    };
    // invert (rank): rank 1 at top, yMax at bottom
    const yRank = (v) => {
      const t = clamp((v - 1) / ((yMax - 1) || 1), 0, 1);
      return pad.t + t * plotH;
    };
    const yOf = (v) => (invert ? yRank(v) : y(v));
    const axisFont = narrow ? 14 : 11.5;
    const xFont = narrow ? 14 : 11.5;
    const labelFont = narrow ? 14 : 11.5;

    const svg = svgEl('svg', {
      viewBox: `0 0 ${W} ${H}`, width: '100%', height: H, role: 'img',
      'aria-label': opts.ariaLabel || '9주 추이 선 그래프',
      preserveAspectRatio: 'xMidYMid meet',
    });

    // grid + y labels
    for (const tick of yTicks) {
      const yy = yOf(tick);
      if (yy < pad.t - 1 || yy > pad.t + plotH + 1) continue;
      svg.appendChild(svgEl('line', { x1: pad.l, x2: W - pad.r, y1: yy, y2: yy, stroke: tick === (invert ? 1 : yTicks[0]) ? '#c9c0ae' : '#e7e1d4', 'stroke-width': 1 }));
      svg.appendChild(svgEl('text', { x: pad.l - 6, y: yy + 4, 'text-anchor': 'end', 'font-size': axisFont, fill: '#6f685c' }, yFormat(tick)));
    }
    // x labels (on narrow screens show every other week so 5-char dates don't touch;
    // first/last stay inside the viewBox edge)
    labels.forEach((lab, i) => {
      if (narrow && n > 6 && i % 2 !== 0 && i !== n - 1) return;
      const xx = x(i);
      const lx = clamp(xx, 18, W - 18);
      svg.appendChild(svgEl('text', {
        x: lx, y: H - 9, 'text-anchor': 'middle', 'font-size': xFont, fill: '#6f685c',
      }, lab));
    });

    // series lines + points
    series.forEach((s) => {
      const picked = selectedName && s.name === selectedName;
      const strokeW = picked ? 3.4 : 2.1;
      let d = '';
      let started = false;
      s.values.forEach((v, i) => {
        if (v == null) { started = false; return; }
        const px = x(i);
        const py = yOf(v);
        if (!started) { d += `M${px.toFixed(1)},${py.toFixed(1)}`; started = true; }
        else d += `L${px.toFixed(1)},${py.toFixed(1)}`;
      });
      if (d) {
        svg.appendChild(svgEl('path', { d, fill: 'none', stroke: s.color, 'stroke-width': strokeW, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: picked ? 1 : 0.9 }));
      }
      s.values.forEach((v, i) => {
        if (v == null) return;
        const px = x(i);
        const py = yOf(v);
        const circ = svgEl('circle', { cx: px.toFixed(1), cy: py.toFixed(1), r: picked ? 4.4 : 3.2, fill: picked ? s.color : '#fffdf8', stroke: s.color, 'stroke-width': 2 });
        circ.appendChild(svgEl('title', {}, `${s.name} · ${fullLabels[i]}: ${(s.raw && s.raw[i]) || v}`));
        svg.appendChild(circ);
      });
    });

    // labels: last point of every series + every point of the selected series.
    // Placed with a small collision guard so labels never overlap each other.
    const placed = [];
    const approxW = (t) => [...String(t)].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x2e80 ? 14 : 8.5), 2);
    const canPlace = (x1, x2, cy) => !placed.some((p) => Math.abs(p.y - cy) < 17 && !(x2 <= p.x1 || x1 >= p.x2));
    const drawLabel = (px, py, text, color, anchor) => {
      const mode = anchor === 'end' || anchor === 'left' ? 'end' : anchor === 'start' ? 'start' : 'middle';
      const tx = anchor === 'end' ? px + 3 : anchor === 'left' ? px - 5 : anchor === 'start' ? px + 7 : px;
      const w = approxW(text);
      const x1 = mode === 'end' ? tx - w : mode === 'start' ? tx : tx - w / 2;
      const x2 = mode === 'end' ? tx : mode === 'start' ? tx + w : tx + w / 2;
      const candidates = [];
      for (let k = 1; k <= 8; k += 1) candidates.push(py - 10 - (k - 1) * 19);
      for (let k = 1; k <= 8; k += 1) candidates.push(py + 10 + (k - 1) * 19);
      candidates.sort((a, b) => Math.abs(a - py) - Math.abs(b - py));
      let ty = candidates.find((cy) => cy > 10 && cy < H - pad.b - 2 && x1 > 2 && x2 < W - 2 && canPlace(x1, x2, cy));
      if (ty == null) ty = py - 10;
      placed.push({ x1, x2, y: ty });
      svg.appendChild(svgEl('text', {
        x: tx.toFixed(1), y: ty.toFixed(1), 'text-anchor': mode,
        'font-size': labelFont, 'font-weight': 700, fill: color,
        stroke: '#fffdf8', 'stroke-width': 3, 'paint-order': 'stroke',
      }, text));
    };
    const lastPointIndex = (s) => s.values.reduce((acc, v, i) => (v != null ? i : acc), -1);

    series.forEach((s) => {
      if (!(selectedName && s.name === selectedName)) return;
      const lastIdx = lastPointIndex(s);
      s.values.forEach((v, i) => {
        if (v == null) return;
        const anchor = i === lastIdx && i === n - 1 ? 'end' : i === 0 && n > 1 ? 'start' : i === n - 2 ? 'left' : 'middle';
        drawLabel(x(i), yOf(v), (s.raw && s.raw[i]) || String(v), s.color, anchor);
      });
    });
    series.forEach((s) => {
      if (selectedName && s.name === selectedName) return;
      const lastIdx = lastPointIndex(s);
      if (lastIdx < 0) return;
      const v = s.values[lastIdx];
      const anchor = lastIdx === n - 1 ? 'end' : lastIdx === 0 && n > 1 ? 'start' : lastIdx === n - 2 ? 'left' : 'middle';
      drawLabel(x(lastIdx), yOf(v), (s.raw && s.raw[lastIdx]) || String(v), s.color, anchor);
    });

    container.appendChild(svg);
  }

  /* ------------------------------------------------------------- ⑤ pairs */
  function renderSectionPairs(c) {
    const sec = h('section', { class: 'block', id: 's5', 'aria-labelledby': 's5-title' });
    sec.appendChild(h('div', { class: 'block-head' },
      h('span', { class: 'block-num', text: '⑤', 'aria-hidden': 'true' }),
      h('h3', { class: 'block-title', id: 's5-title', text: '함께 나온 조합' })
    ));
    sec.appendChild(h('div', { id: 'pairs-root' }));
    return sec;
  }
  function renderPairs() {
    const root = document.getElementById('pairs-root');
    if (!root) return;
    const prevFold = root.querySelector('.pairs-fold');
    const wasOpen = !!(prevFold && prevFold.open);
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
    const win = graph.window || {};

    // compact preview chips: top 3 of the first list (related when a cert is selected)
    const previewList = (related.length ? related : whole).slice(0, 3);
    const preview = h('div', { class: 'pair-preview' }, previewList.map((e) => {
      const na = nodeName.get(e.a);
      const nb = nodeName.get(e.b);
      if (!na || !nb) return null;
      return h('span', { class: 'pair-chip' },
        h('span', { text: `${na.name} ↔ ${nb.name}` }),
        h('b', { text: `${e.answers}개` })
      );
    }));
    root.appendChild(preview);

    const fold = h('details', { class: 'more pairs-fold', open: wasOpen || null },
      h('summary', {}, h('span', {}, '함께 나온 조합 전체 보기 ', h('small', { text: `조합 ${whole.length}개 · 4주` })))
    );
    const foldBody = h('div', { class: 'more-body' });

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

    if (related.length && certName) foldBody.appendChild(renderList(`‘${certName}’${josa(certName, 'wa')} 함께 나온 조합`, related));
    foldBody.appendChild(renderList(related.length ? '카테고리 전체 인기 조합' : '같은 답변에 가장 자주 함께 나온 조합', whole));
    foldBody.appendChild(h('p', { class: 'note', text: `최근 4주(${win.from_week || '—'}~${win.to_week || '—'}) ‘${(c.category && c.category.name_ko) || ''}’ 카테고리 답변에서 두 이름이 같은 답변에 함께 나온 횟수입니다.` }));
    fold.appendChild(foldBody);
    root.appendChild(fold);
  }

  /* --------------------------------------------------------- ⑥ citations */
  function renderSectionCitations(c) {
    const sec = h('section', { class: 'block', id: 's6', 'aria-labelledby': 's6-title' });
    sec.appendChild(h('div', { class: 'block-head' },
      h('span', { class: 'block-num', text: '⑥', 'aria-hidden': 'true' }),
      h('h3', { class: 'block-title', id: 's6-title', text: '근거는 어디서 왔나' })
    ));
    const cit = c.category && c.category.citations;
    if (!cit || !cit.types || !cit.types.length) {
      sec.appendChild(h('p', { class: 'chart-empty', text: '이번 주 출처 집계가 아직 없어요.' }));
      return sec;
    }
    // legend — one compact line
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
      }).filter((g) => g.rawTotal > 0);
      const grandTotal = groupRows.reduce((a, g) => a + g.rawTotal, 0);
      const shares = groupRows.map((g) => ({ label: g.label, short: g.short, color: g.color, pct: Math.round((g.rawTotal / grandTotal) * 100), raw: g.rawTotal })).sort((a, b) => b.raw - a.raw);
      const full = shares.map((g) => `${g.label} ${g.pct}%`).join(' · ');
      const row = h('div', { class: 'cit-row' },
        h('div', { class: 'cit-ai', title: m.label }, h('span', { class: 'ai-dot', style: { '--mc': m.color } }), h('span', { text: m.short || m.label }))
      );
      const bar = h('div', { class: 'cit-bar', title: denom ? `답변 ${denom}건 중 ${ans.cited_answers ?? '—'}건 인용 — ${full}` : '이번 주 이 AI의 답변 없음' });
      for (const g of shares) {
        bar.appendChild(h('span', { style: { width: `${((g.raw / grandTotal) * 100).toFixed(1)}%`, background: g.color } }));
      }
      row.appendChild(bar);
      const top2 = shares.slice(0, 2).map((g) => `${g.short} ${g.pct}%`).join(' · ');
      row.appendChild(h('span', { class: 'cit-pct',
        title: denom ? `답변 ${denom}건 중 ${ans.cited_answers ?? '—'}건 인용 — ${full}` : null,
        text: grandTotal ? top2 : (denom ? '인용한 출처 없음' : '답변 없음') }));
      wrap.appendChild(row);
    }
    sec.appendChild(wrap);

    // top domains + full type-mapping note (collapsed by default)
    const details = h('details', { class: 'more' },
      h('summary', {}, h('span', {}, '많이 인용된 사이트 상위 8곳 보기 ', h('small', { text: `${cit.week_start || ''}` })))
    );
    const body = h('div', { class: 'more-body' });
    const rev = responseCitationEvidence(c);
    if (rev.total > 0) {
      const offModels = c.models.filter((m) => rev.officialByModel.has(m.modelId)).map((m) => `${m.label} ${rev.officialByModel.get(m.modelId)}건`);
      body.appendChild(h('p', { class: 'cit-resp-note', text: `이번 주 이 질문 답변 기준: 인용 ${rev.total}건 중 공공·공식 ${rev.official}건(${rev.share}%) · 공공·공식 인용 AI: ${offModels.length ? offModels.join(' · ') : '없음(6곳 모두 0건)'} · 나머지 ${c.models.length - offModels.length}곳 0건` }));
    }
    body.appendChild(h('p', { class: 'note', text: '아래 막대·사이트 목록은 카테고리 4주 집계 기준입니다.' }));
    if (cit.domains && cit.domains.length) {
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
    }
    body.appendChild(h('p', { class: 'note', text: '공공·공식 = 공공기관(public)+참고자료(reference) · 포털·블로그·언론 = 포털(portal)+언론(media) · 커뮤니티·소셜 = 커뮤니티(community)+소셜(social) · 기타 = 디렉터리+쇼핑+기타. 막대는 그 AI 답변의 출처 유형 구성 비율 · 한 답변은 유형당 1회 · ‘포털’에 네이버 블로그·티스토리·브런치 포함.' }));
    details.appendChild(body);
    sec.appendChild(details);
    return sec;
  }

  /* ------------------------------------------------------- 「데이터 검증」 접힘 */
  function verifyRows(c) {
    const data = state.data;
    const sc = c.sc;
    const slug = sc.question && sc.question.slug;
    const active = c.models.length || 6;
    const cert = state.cert || {};
    const row = findConsensusRow(c, cert);
    const fp = firstPickCounts(c);
    const top = fp[0];
    const topVariants = top ? fp.filter((r) => r !== top && r.count < top.count && isVariantOf(r.name, top.name)) : [];
    const topCombined = top ? top.count + topVariants.reduce((a, r) => a + r.count, 0) : 0;
    const rev = responseCitationEvidence(c);
    const catEv = citationEvidence(c);
    const gptPick = ((sc.derived && sc.derived.first_picks) || []).find((p) => p.model_id === 'openai/gpt-6-luna');
    const gptFirst = gptPick && gptPick.first ? gptPick.first.name : '—';
    const series = weeklySeriesFor(c, cert);
    const cur = series.length ? series[series.length - 1] : null;
    const mv = (data.methodology && data.methodology.current && data.methodology.current.version) || '—';
    const prov = data.provenance || {};
    const reqs = prov.requests || [];
    const etags = reqs.filter((r) => r && r.etag).length;
    return [
      {
        k: `측정 주 ${data.week_label} (${data.week_start}) · 방법론 v${mv}`,
        v: `${data.week_start} · v${mv}`,
        src: 'GET /runs?weeks=4 · GET /methodology · runs[0].week_start · current.version',
      },
      {
        k: '① ChatGPT 1순위',
        v: gptFirst,
        src: `GET /questions/${slug}/results · responses[openai/gpt-6-luna].entities[rank=1].name`,
      },
      {
        k: '① 1순위 합의',
        v: top ? `${top.name} ${top.count}/${active}${topCombined > top.count ? ` (합쳐 ${topCombined})` : ''}` : '—',
        src: `GET /questions/${slug}/results · responses[].entities[rank=1].name 집계`,
      },
      {
        k: `② ${cert.name || '—'} 4주 언급`,
        v: row ? `${row.mentioning}/${active}곳 · ${row.total}회` : '집계 없음',
        src: `GET /questions/${slug}/results · cells_4w (활성 ${active}모델)`,
      },
      {
        k: '③ 9주 추이 이번 주',
        v: cur ? `${cur.share}% · ${cur.rank}위` : '이번 주 밖',
        src: `GET /questions/${slug}/history?weeks=9 · derived.weekly[-1].ranking`,
      },
      {
        k: '② 이번 주 답변 인용',
        v: `${rev.total}건 중 공공·공식 ${rev.official}건(${rev.share}%)`,
        src: `GET /questions/${slug}/results · responses[].citations[].type`,
      },
      {
        k: '⑥ 카테고리 4주 인용',
        v: catEv ? `${catEv.total}건 중 공공·공식 ${catEv.official}건(${catEv.share}%)` : '집계 없음',
        src: `GET /categories/${sc.category_key}/citations · types[].by_model[].responses`,
      },
      {
        k: `원본 응답 ${prov.response_count || reqs.length || 25}개 · SHA-256·ETag`,
        v: `${reqs.length}개 파일 일치`,
        src: `GET 25 endpoints · provenance.requests[] · data/raw/${data.week_start}/`,
      },
    ];
  }
  function renderSectionVerify(c) {
    const data = state.data;
    const prov = data.provenance || {};
    const ver = window.__GENRANK_VERIFICATION__ || null;
    const week = data.week_start || '';
    const mv = (data.methodology && data.methodology.current && data.methodology.current.version) || '—';
    const passed = ver ? ver.passed : null;
    const totalChk = ver ? ver.total : null;
    const summaryText = `데이터 검증 — ${ver ? `자동 검사 ${passed}/${totalChk} 통과` : '화면 숫자 ↔ API 원본 대조표'}`;
    const det = h('details', { class: 'verify more', id: 'verify' },
      h('summary', {}, h('span', {}, summaryText))
    );
    const body = h('div', { class: 'more-body verify-body' });
    const sha = ver && ver.snapshot_sha256 ? `${ver.snapshot_sha256.slice(0, 16)}…` : '—';
    const bytes = ver && ver.snapshot_bytes ? `${Number(ver.snapshot_bytes).toLocaleString('en-US')}B` : '—';
    body.appendChild(h('p', { class: 'verify-lead',
      text: `화면 숫자 ↔ API 원본 대조표 (측정 주 ${data.week_label} · ${week}) — 스냅샷 data/week-latest.json · sha256 ${sha} · ${bytes} · 원본 응답 ${prov.response_count || 25}개(data/raw/${week}/) · 자동 검사 ${ver ? `${passed}/${totalChk}` : '—'} 통과 (data/verification.txt)`,
    }));
    const runRow = (data.runs || []).find((r) => r.week_start === week && r.status === 'completed');
    let firstMeasured = '—';
    for (const sc of data.scenarios || []) {
      for (const r of sc.responses || []) {
        if (r && r.measured_at) { firstMeasured = fmtKst(r.measured_at); break; }
      }
      if (firstMeasured !== '—') break;
    }
    body.appendChild(h('ol', { class: 'verify-chain' },
      h('li', { text: `① GitHub Actions(refresh.yml)가 매주 월 09:00 KST·workflow_dispatch로 25회 GET → data/raw/${week}/에 응답 원문 저장(키 제외, ETag·SHA-256)` }),
      h('li', { text: `② /runs: week_start ${week} · status completed${runRow && runRow.id ? ` · run ${runRow.id}` : ''}${runRow && runRow.completed_at ? ` · completed ${String(runRow.completed_at).replace(/\.\d+/, '').replace('+00:00', 'Z')}` : ''}` }),
      h('li', { text: `③ 원본 응답 week_start ${week} · measured_at ${firstMeasured}` }),
      h('li', { text: `④ 스냅샷 week_start ${week} · derived.weekly 마지막 주 ${week}` }),
      h('li', { text: `⑤ 화면 상단 띠 “측정 주 ${data.week_label} (${week})” · 방법론 v${mv}` })
    ));
    const rows = verifyRows(c);
    body.appendChild(h('div', { class: 'verify-table' },
      rows.map((r) => h('div', { class: 'verify-row' },
        h('span', { class: 'verify-k', text: r.k }),
        h('span', { class: 'verify-v', text: r.v }),
        h('span', { class: 'verify-src', text: r.src })
      ))
    ));
    const links = [
      ['스냅샷 JSON', `${APP_URL}data/week-latest.json`],
      ['검증 보고서 verification.txt', `${APP_URL}data/verification.txt`],
      [`원본 응답 data/raw/${week}/`, `${REPO_URL}/tree/main/data/raw/${week}`],
      ['검증 스크립트 verify_snapshot.py', `${REPO_URL}/blob/main/scripts/verify_snapshot.py`],
      ['Actions 실행 기록', `${REPO_URL}/actions`],
    ];
    body.appendChild(h('div', { class: 'verify-links' },
      links.map(([label, href]) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', text: label }))
    ));
    det.appendChild(body);
    return det;
  }

  /* -------------------------------------------------------- bookmark panel */
  function renderBookmarkPanel() {
    const shell = document.getElementById('bookmark-shell');
    if (!shell) return;
    shell.textContent = '';
    if (!state.data) { shell.hidden = true; return; }
    if (!state.bookmarks.length) { shell.hidden = true; return; }
    shell.hidden = false;
    const sc = activeScenario();
    const c = ctx();
    const mine = state.bookmarks.filter((b) => b.s === sc.id);
    const others = state.bookmarks.filter((b) => b.s !== sc.id);
    const panel = h('div', { class: 'bookmark-panel' });
    panel.appendChild(h('p', { class: 'bookmark-title' }, '★ 내 찜', h('small', { text: '이 브라우저에만 저장' })));
    const items = h('div', { class: 'bookmark-items' });
    if (!mine.length) {
      items.appendChild(h('p', { class: 'bm-empty', text: '이 상황에서 찜한 자격증은 아직 없어요.' }));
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
      h('p', { class: 'state-desc', text: 'AI 6곳의 답변과 순위표를 준비하고 있어요.' })
    ));
  }
  function showError(err) {
    try { console.warn('[AI 자격증 상담소] 데이터를 불러오지 못했습니다.', err); } catch (_) { /* noop */ }
    const reportEl = document.getElementById('report');
    reportEl.setAttribute('aria-busy', 'false');
    reportEl.textContent = '';
    reportEl.appendChild(h('div', { class: 'state state-error', role: 'alert' },
      h('p', { class: 'state-title', text: '이번 주 데이터를 받지 못했어요.' }),
      h('p', { class: 'state-desc', text: '일시적인 네트워크 오류가 났어요. 잠시 후 다시 시도해 주세요.' }),
      h('p', { class: 'state-stale', text: '출처: GenRank.com' }),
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

  /* Embedded snapshot (data/week-latest.js → window.__GENRANK_SNAPSHOT__): render at 0 ms. */
  function embeddedSnapshot() {
    const snap = window.__GENRANK_SNAPSHOT__;
    return snap && Array.isArray(snap.scenarios) && snap.scenarios.length ? snap : null;
  }

  function renderWithData(data, opts) {
    if (!data || !Array.isArray(data.scenarios) || !data.scenarios.length) {
      state.data = data || null;
      showEmpty(data);
      return false;
    }
    const keep = !!(opts && opts.keepScenario && state.scenarioId);
    state.data = data;
    const hash = readHash();
    const keptScenario = keep ? data.scenarios.find((s) => s.id === state.scenarioId) : null;
    const initial = keptScenario || (hash && data.scenarios.find((s) => s.id === hash.scenarioId)) || data.scenarios[0];
    state.scenarioId = initial.id;
    const keptTrend = keep ? state.trendMode : 'all';
    state.trendMode = keptTrend || 'all';
    const c0 = buildContext(initial);
    const hashCert = hash && hash.certName ? { id: '', name: hash.certName } : null;
    const hashRow = hashCert ? c0.consensus.find((r) => r.name === hashCert.name) : null;
    const prevCert = keep && state.cert ? state.cert : null;
    const prevRow = prevCert ? c0.consensus.find((r) => r.id === prevCert.id || r.name === prevCert.name) : null;
    state.cert = prevRow ? { id: prevRow.id, name: prevRow.name } : hashRow ? { id: hashRow.id, name: hashRow.name } : (hashCert && hashCert.name) ? hashCert : defaultCertFor(c0);
    hydrateStatic(data);
    syncBarHeight();
    renderScenarioCards();
    renderReport();
    updateHash();
    return true;
  }

  async function refreshLatest(embedded) {
    try {
      const data = await fetchData();
      if (!data || !Array.isArray(data.scenarios) || !data.scenarios.length) return;
      if (JSON.stringify(data) === JSON.stringify(embedded)) return; // same weekly snapshot, nothing to redraw
      renderWithData(data, { keepScenario: true });
    } catch (err) {
      // The embedded snapshot is already on screen; a failed background refresh changes nothing.
      try { console.info('[AI 자격증 상담소] 최신 스냅샷 확인 생략(오프라인/오류):', err && err.message); } catch (_) { /* noop */ }
    }
  }

  async function init() {
    const embedded = embeddedSnapshot();
    if (embedded) {
      state.trendMode = 'all';
      renderWithData(embedded, { keepScenario: false });
      refreshLatest(embedded);
      return;
    }
    showLoading();
    try {
      const data = await fetchData();
      renderWithData(data);
    } catch (err) {
      showError(err);
    }
  }

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      syncBarHeight();
      if (state.data && document.getElementById('trend-visual')) renderTrendVisual();
    }, 180);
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

  wireSheet();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
