/* English for IT PM — static PWA, no dependencies.
 * Spec: SPEC.md (v1.0). Progress lives in localStorage key epm.progress.v1. */
'use strict';

const STORE_KEY = 'epm.progress.v1';
const PASS_LESSON = 80;
const PASS_TEST = 75;
const PASS_QUICK = 90;
const FOCUS_AT = 3;      // wrong this many times -> "Trọng điểm"
const FIXED_AT = 3;      // right this many times in a row -> "Đã khắc phục"
const BACKUP_DAYS = 7;

const $app = document.getElementById('app');
let INDEX = null;                 // content/index.json
const LESSON_CACHE = {};          // id -> lesson json
let P = loadProgress();           // progress object
let VIEW = {};                    // state of the current screen

/* ---------- storage ---------- */
function emptyProgress() {
  return { version: 1, lessons: {}, errors: {}, writing: {}, reports: [], settings: { tts: true }, lastExport: null };
}
function loadProgress() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return emptyProgress();
    const p = JSON.parse(raw);
    return Object.assign(emptyProgress(), p);
  } catch (e) { return emptyProgress(); }
}
function save() { localStorage.setItem(STORE_KEY, JSON.stringify(P)); }
function today() { return new Date().toISOString().slice(0, 10); }

/* ---------- helpers ---------- */
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function inline(s) {
  return esc(s)
    .replace(/~~(.+?)~~/g, '<s>$1</s>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\*(.+?)\*/g, '<i>$1</i>')
    .replace(/`(.+?)`/g, '<code>$1</code>');
}
function md(text) {
  // Small markdown subset: ## / ### headings, paragraphs, - lists, 1. lists, > tips, | tables |, **bold**, *italic*, `code`, ~~strike~~
  const lines = String(text || '').split('\n');
  let html = '', list = null, para = [], table = null;
  const flushPara = () => { if (para.length) { html += '<p>' + para.map(inline).join('<br>') + '</p>'; para = []; } };
  const closeList = () => { if (list) { html += '</' + list + '>'; list = null; } };
  const flushTable = () => {
    if (!table) return;
    const rows = table.filter(r => !/^\|[\s:|-]+$/.test(r));
    const cells = r => r.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map(c => c.trim());
    html += '<div class="tbl"><table>';
    rows.forEach((r, i) => {
      const tag = i === 0 ? 'th' : 'td';
      html += '<tr>' + cells(r).map(c => `<${tag}>${inline(c)}</${tag}>`).join('') + '</tr>';
    });
    html += '</table></div>'; table = null;
  };
  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith('|')) { flushPara(); closeList(); (table = table || []).push(t); continue; }
    flushTable();
    if (/^- /.test(t)) { flushPara(); if (list !== 'ul') { closeList(); html += '<ul>'; list = 'ul'; } html += '<li>' + inline(t.slice(2)) + '</li>'; continue; }
    if (/^\d+\. /.test(t)) { flushPara(); if (list !== 'ol') { closeList(); html += '<ol>'; list = 'ol'; } html += '<li>' + inline(t.replace(/^\d+\. /, '')) + '</li>'; continue; }
    closeList();
    if (!t) { flushPara(); continue; }
    if (t.startsWith('## ')) { flushPara(); html += '<h2>' + inline(t.slice(3)) + '</h2>'; continue; }
    if (t.startsWith('### ')) { flushPara(); html += '<h3>' + inline(t.slice(4)) + '</h3>'; continue; }
    if (t.startsWith('> ')) { flushPara(); html += '<div class="tip">' + inline(t.slice(2)) + '</div>'; continue; }
    para.push(t);
  }
  flushPara(); closeList(); flushTable();
  return html;
}
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2400);
}
function speak(text) {
  if (!P.settings.tts || !('speechSynthesis' in window)) { toast('Đọc phát âm đang tắt hoặc trình duyệt không hỗ trợ'); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US'; u.rate = 0.9;
  speechSynthesis.speak(u);
}
function normalize(s) {
  return String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/[.!?]+$/, '').replace(/\s+/g, ' ').trim();
}
function download(name, text, type) {
  const blob = new Blob([text], { type: type || 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Đã sao chép'); }
  catch (e) { window.prompt('Sao chép nội dung dưới đây:', text); }
}
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ---------- content ---------- */
async function loadIndex() {
  const r = await fetch('content/index.json', { cache: 'no-cache' });
  INDEX = await r.json();
}
async function loadLesson(id) {
  if (LESSON_CACHE[id]) return LESSON_CACHE[id];
  const r = await fetch('content/' + id + '.json');
  if (!r.ok) throw new Error('Không tải được bài ' + id);
  LESSON_CACHE[id] = await r.json();
  return LESSON_CACHE[id];
}
function allLessons() {
  const out = [];
  for (const ph of INDEX.phases) for (const tp of ph.topics) for (const ls of tp.lessons) out.push({ ...ls, phase: ph, topic: tp });
  return out;
}
function findLesson(id) { return allLessons().find(l => l.id === id); }
function findTopic(id) {
  for (const ph of INDEX.phases) for (const tp of ph.topics) if (tp.id === id) return { topic: tp, phase: ph };
  return null;
}
function errLabel(code) { return (INDEX.errorTypes && INDEX.errorTypes[code]) || code; }

/* ---------- progress rules (SPEC §3) ---------- */
function lp(id) { return P.lessons[id] || { status: 'open', best: 0, attempts: [] }; }
function isTicked(id) { const s = lp(id).status; return s === 'done' || s === 'skipped'; }
function phaseUnlocked(ph) {
  if (!ph.ready) return false;
  if (!ph.unlockAfter) return true;
  return lp(ph.unlockAfter).status === 'done';
}
function topicState(tp) {
  const ids = tp.lessons.map(l => l.id);
  const ticked = ids.filter(isTicked).length;
  if (ticked < ids.length) return { done: false, ticked, total: ids.length };
  const last = lp(ids[ids.length - 1]);
  if (tp.lessons[tp.lessons.length - 1].type !== 'lesson') return { done: true, mastered: true, ticked, total: ids.length };
  if (last.status === 'skipped') return { done: true, mastered: true, ticked, total: ids.length };
  const a = last.attempts.slice(-2);
  const mastered = a.length === 2 && a.every(s => s >= PASS_LESSON);
  return { done: true, mastered, ticked, total: ids.length };
}
function percentAll() {
  const total = INDEX.totalLessons || allLessons().length;
  const ticked = allLessons().filter(l => isTicked(l.id)).length;
  return { ticked, total, pct: Math.round(ticked / total * 1000) / 10 };
}
function percentPhase(ph) {
  const ids = ph.topics.flatMap(t => t.lessons.map(l => l.id));
  const ticked = ids.filter(isTicked).length;
  return { ticked, total: ids.length, pct: ids.length ? Math.round(ticked / ids.length * 100) : 0 };
}
function nextLesson() {
  for (const ph of INDEX.phases) {
    if (!phaseUnlocked(ph)) continue;
    for (const tp of ph.topics) for (const l of tp.lessons) if (!isTicked(l.id)) return { ...l, phase: ph, topic: tp };
  }
  return null;
}
function passMark(lesson) { return lesson.type === 'test' ? PASS_TEST : PASS_LESSON; }

function recordAnswer(q, correct) {
  const type = q.errorType;
  if (!type) return;
  const e = P.errors[type];
  if (!correct) {
    const ne = e || { count: 0, streakCorrect: 0, status: 'tracking', samples: [] };
    ne.count += 1; ne.streakCorrect = 0; ne.lastAt = today();
    ne.status = ne.count >= FOCUS_AT ? 'focus' : 'tracking';
    ne.samples = [q].concat((ne.samples || []).filter(s => s.id !== q.id)).slice(0, 3);
    P.errors[type] = ne;
  } else if (e && e.status !== 'fixed') {
    e.streakCorrect += 1;
    if (e.streakCorrect >= FIXED_AT) e.status = 'fixed';
  }
}
function isCorrect(q, ans) {
  if (ans == null || ans === '') return false;
  if (q.kind === 'fill_blank') return (q.answers || []).some(a => normalize(a) === normalize(ans));
  return Number(ans) === q.answer;
}
function correctText(q) {
  return q.kind === 'fill_blank' ? q.answers[0] : q.options[q.answer];
}

/* ---------- router ---------- */
function setTab(name) {
  document.querySelectorAll('.tabbar a').forEach(a => a.classList.toggle('active', a.dataset.tab === name));
}
async function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [view, arg] = h.split('/');
  VIEW = {};
  window.scrollTo(0, 0);
  try {
    if (!view) { setTab('home'); renderHome(); }
    else if (view === 'roadmap') { setTab('roadmap'); renderRoadmap(); }
    else if (view === 'errors') { setTab('errors'); renderErrors(); }
    else if (view === 'settings') { setTab('settings'); renderSettings(); }
    else if (view === 'lesson') { setTab('roadmap'); await startLesson(arg); }
    else if (view === 'quick') { setTab('roadmap'); await startQuick(arg); }
    else { location.hash = '#/'; }
  } catch (e) {
    $app.innerHTML = `<div class="card"><b>Có lỗi:</b> ${esc(e.message)}</div><a class="btn" href="#/">Về trang chủ</a>`;
  }
}

/* ---------- S1 dashboard ---------- */
function renderHome() {
  const all = percentAll();
  const nxt = nextLesson();
  const focus = Object.values(P.errors).filter(e => e.status === 'focus').length;
  const since = P.lastExport || P.startedAt;
  const stale = !!since && (Date.now() - Date.parse(since)) / 864e5 > BACKUP_DAYS;
  let html = `<h1>Tiến độ của bạn</h1>
  <div class="card">
    <div class="spread"><span class="big">${all.pct}%</span><span class="muted">${all.ticked}/${all.total} bài</span></div>
    <div class="bar"><i style="width:${all.pct}%"></i></div>
  </div>`;
  if (stale) html += `<div class="notice">Đã hơn ${BACKUP_DAYS} ngày chưa sao lưu tiến độ. <a href="#/settings">Xuất file sao lưu</a></div>`;
  html += nxt
    ? `<div class="card"><div class="muted small">Học tiếp</div><h2 style="margin:4px 0">${esc(nxt.title)}</h2>
       <div class="code">${esc(nxt.id)} · ${esc(nxt.topic.title)}</div>
       <div class="row" style="margin-top:10px"><a class="btn" href="#/lesson/${esc(nxt.id)}">Bắt đầu</a></div></div>`
    : `<div class="card">Bạn đã hoàn thành mọi bài đang mở. Nội dung giai đoạn tiếp sẽ được bổ sung.</div>`;
  html += `<div class="card"><div class="spread"><b>Lỗi trọng điểm đang mở</b><span class="badge ${focus ? 'bad' : 'good'}">${focus}</span></div>
    <div class="small muted">Lỗi lặp từ ${FOCUS_AT} lần trở lên. Chúng xuất hiện ở bước ôn đầu mỗi bài.</div>
    <a class="btn ghost" href="#/errors">Xem sổ lỗi</a></div>`;
  html += `<h2>Theo giai đoạn</h2>`;
  for (const ph of INDEX.phases) {
    const pp = percentPhase(ph);
    const st = !ph.ready ? '<span class="badge mute">Sắp có</span>' : phaseUnlocked(ph) ? '' : '<span class="badge warn">Khoá</span>';
    html += `<div class="card"><div class="spread"><b>${esc(ph.id)} · ${esc(ph.title)}</b>${st}</div>
      <div class="spread small muted"><span>${pp.ticked}/${pp.total} bài</span><span>${pp.pct}%</span></div>
      <div class="bar"><i style="width:${pp.pct}%"></i></div></div>`;
  }
  $app.innerHTML = html;
}

/* ---------- S2 roadmap ---------- */
function renderRoadmap() {
  const nxt = nextLesson();
  let html = `<h1>Lộ trình</h1><p class="muted small">Ô check tự tick khi bài đạt. Bài trong cùng giai đoạn học theo thứ tự nào cũng được.</p>`;
  for (const ph of INDEX.phases) {
    const open = phaseUnlocked(ph);
    const pp = percentPhase(ph);
    let lockNote = '';
    if (!ph.ready) lockNote = '<span class="badge mute">Sắp có</span>';
    else if (!open) lockNote = `<span class="badge warn">Mở khi đạt ${esc(ph.unlockAfter)}</span>`;
    html += `<h2 class="spread"><span>${esc(ph.id)} · ${esc(ph.title)}</span><span class="small muted">${pp.pct}%</span></h2>`;
    if (lockNote) html += `<div class="row">${lockNote}</div>`;
    for (const tp of ph.topics) {
      const ts = topicState(tp);
      const badge = ts.done ? (ts.mastered ? '<span class="badge good">Nắm chắc</span>' : '<span class="badge warn">Làm lại bài cuối để chốt</span>') : `<span class="badge mute">${ts.ticked}/${ts.total}</span>`;
      const isOpen = open && (nxt && nxt.topic.id === tp.id);
      html += `<details class="card topic ${open ? '' : 'locked'}" ${isOpen ? 'open' : ''}>
        <summary class="spread"><b>${esc(tp.id)} ${esc(tp.title)}</b>${badge}</summary>`;
      for (const l of tp.lessons) {
        const s = lp(l.id);
        const cls = s.status === 'done' ? 'on' : s.status === 'skipped' ? 'skip' : '';
        const mark = s.status === 'done' ? '✓' : s.status === 'skipped' ? '»' : '';
        const score = s.attempts && s.attempts.length ? `<span class="small muted">${s.best}%</span>` : '';
        const inner = `<span class="check ${cls}">${mark}</span><span class="t">${esc(l.title)}<br><span class="code">${esc(l.id)}${l.type === 'test' ? ' · kiểm tra' : ''}</span></span>${score}`;
        html += open ? `<a class="lesson-item" href="#/lesson/${esc(l.id)}">${inner}</a>` : `<div class="lesson-item">${inner}</div>`;
      }
      if (open && !ts.done && tp.lessons.some(l => l.type === 'lesson')) {
        html += `<div class="row" style="margin-top:8px"><a class="btn ghost small" href="#/quick/${esc(tp.id)}">Đã biết chủ đề này? Kiểm tra nhanh 10 câu để bỏ qua</a></div>`;
      }
      html += `</details>`;
    }
  }
  $app.innerHTML = html;
}

/* ---------- S3/S4 lesson ---------- */
async function startLesson(id) {
  const meta = findLesson(id);
  if (!meta) throw new Error('Không tìm thấy bài ' + id);
  if (!phaseUnlocked(meta.phase)) throw new Error('Giai đoạn ' + meta.phase.id + ' đang khoá. Cần đạt ' + meta.phase.unlockAfter + ' trước.');
  $app.innerHTML = '<p class="muted">Đang tải bài…</p>';
  const lesson = await loadLesson(id);
  const attemptsSoFar = lp(id).attempts.length;
  const useAlt = attemptsSoFar % 2 === 1 && lesson.quiz_alt && lesson.quiz_alt.length >= 5;
  const questions = useAlt ? lesson.quiz_alt : lesson.quiz;
  const steps = [];
  const review = pickReview(lesson);
  if (lesson.type === 'lesson') {
    steps.push('theory', 'examples');
    if (review.length) steps.push('review');
    steps.push('quiz', 'result', 'writing', 'vocab');
  } else {
    steps.push('quiz', 'result');
    if (lesson.writing_prompt_vi) steps.push('writing');
  }
  VIEW = { lesson, meta, steps, step: 0, questions, answers: {}, submitted: false, review, reviewAns: {}, useAlt };
  renderLesson();
}
function pickReview(lesson) {
  const own = new Set((lesson.quiz || []).concat(lesson.quiz_alt || []).map(q => q.id));
  const list = Object.entries(P.errors)
    .filter(([, e]) => e.status !== 'fixed' && e.samples && e.samples.length)
    .sort((a, b) => (b[1].status === 'focus') - (a[1].status === 'focus') || String(b[1].lastAt).localeCompare(String(a[1].lastAt)));
  const out = [];
  for (const [, e] of list) {
    const q = e.samples.find(s => !own.has(s.id));
    if (q) out.push(q);
    if (out.length === 3) break;
  }
  return out;
}
const STEP_NAME = { review: 'Ôn lỗi cũ', theory: 'Giải thích', examples: 'Ví dụ PM', quiz: 'Trắc nghiệm', result: 'Kết quả', writing: 'Tự viết', vocab: 'Từ vựng' };

function renderLesson() {
  const { lesson, steps, step } = VIEW;
  const cur = steps[step];
  let html = `<div class="spread"><a href="#/roadmap" class="small">‹ Lộ trình</a><span class="code">${esc(lesson.id)}</span></div>
    <h1>${esc(lesson.title)}</h1>
    <div class="steps">${steps.map((s, i) => `<span class="${i <= step ? 'on' : ''}" title="${STEP_NAME[s]}"></span>`).join('')}</div>
    <div class="muted small">Bước ${step + 1}/${steps.length}: <b>${STEP_NAME[cur]}</b></div>`;
  html += renderStep(cur);
  const canNext = cur === 'quiz' ? false : step < steps.length - 1;
  html += `<div class="row stick-bottom">`;
  if (step > 0 && cur !== 'result') html += `<button class="btn secondary" data-act="prev">‹ Trước</button>`;
  if (cur === 'quiz') {
    const n = Object.keys(VIEW.answers).filter(k => VIEW.answers[k] !== '' && VIEW.answers[k] != null).length;
    html += `<button class="btn" data-act="submit" ${n < VIEW.questions.length ? 'disabled' : ''}>Nộp bài (${n}/${VIEW.questions.length})</button>`;
  } else if (canNext) html += `<button class="btn" data-act="next">Tiếp ›</button>`;
  else html += `<a class="btn" href="#/roadmap">Xong, về lộ trình</a>`;
  html += `</div>`;
  $app.innerHTML = html;
  bindLesson();
}

function renderStep(cur) {
  const { lesson } = VIEW;
  if (cur === 'review') {
    let h = `<div class="card"><p class="small muted">3 câu từ sổ lỗi. Chọn đáp án để xem đúng/sai ngay.</p>`;
    VIEW.review.forEach((q, i) => { h += renderQuestion(q, 'r' + i, VIEW.reviewAns[i], VIEW.reviewAns[i] != null); });
    return h + `</div>`;
  }
  if (cur === 'theory') {
    let h = `<div class="card theory">${md(lesson.theory_md)}`;
    if (lesson.formula) h += `<div class="formula">${esc(lesson.formula)}</div>`;
    return h + `</div>`;
  }
  if (cur === 'examples') {
    let h = `<div class="card">`;
    for (const ex of lesson.examples || []) {
      h += `<div class="ex"><button class="speak" data-say="${esc(ex.en)}">▶</button><div><div class="en">${esc(ex.en)}</div><div class="muted small">${esc(ex.vi)}</div></div></div>`;
    }
    return h + `</div>`;
  }
  if (cur === 'quiz') {
    let h = `<div class="card"><p class="small muted">${VIEW.useAlt ? 'Bộ câu hỏi dự phòng. ' : ''}Làm hết các câu rồi bấm Nộp bài. Cần đạt ${passMark(lesson)}%.</p>`;
    VIEW.questions.forEach((q, i) => { h += renderQuestion(q, 'q' + i, VIEW.answers[i], false, i + 1); });
    return h + `</div>`;
  }
  if (cur === 'result') return renderResult();
  if (cur === 'writing') {
    const val = P.writing[lesson.id] || '';
    return `<div class="card"><p><b>Đề:</b> ${esc(lesson.writing_prompt_vi || 'Viết 3 câu về dự án của bạn, dùng chủ đề vừa học.')}</p>
      <textarea id="writing" placeholder="Viết bằng tiếng Anh…">${esc(val)}</textarea>
      <div class="row" style="margin-top:8px"><button class="btn secondary" data-act="copywrite">Sao chép để gửi Claude chữa</button></div>
      <p class="small muted">Bài viết được lưu trên máy. Dán vào project chat để Claude chữa và ghi lỗi.</p></div>`;
  }
  if (cur === 'vocab') {
    let h = `<div class="card"><table><tr><th></th><th>Từ / cụm từ</th><th>Nghĩa</th></tr>`;
    for (const v of lesson.vocab || []) {
      h += `<tr><td><button class="speak" data-say="${esc(v.en)}">▶</button></td><td><b>${esc(v.en)}</b><div class="small muted">${esc(v.example || '')}</div></td><td>${esc(v.vi)}</td></tr>`;
    }
    h += `</table><div class="row" style="margin-top:10px"><button class="btn secondary" data-act="anki">Xuất CSV cho Anki</button></div></div>`;
    return h;
  }
  return '';
}

function renderQuestion(q, key, ans, reveal, num) {
  const stem = `<div class="stem">${num ? num + '. ' : ''}${esc(q.question)}</div>`;
  let body = '';
  if (q.kind === 'fill_blank') {
    body = `<input type="text" data-key="${key}" value="${esc(ans || '')}" placeholder="Điền đáp án" autocomplete="off" autocapitalize="off" ${reveal ? 'disabled' : ''}>`;
  } else {
    body = q.options.map((o, oi) => {
      let cls = 'opt';
      if (reveal) { if (oi === q.answer) cls += ' right'; else if (Number(ans) === oi) cls += ' wrong'; }
      else if (ans != null && Number(ans) === oi) cls += ' sel';
      return `<button class="${cls}" data-key="${key}" data-opt="${oi}" ${reveal ? 'disabled' : ''}>${String.fromCharCode(65 + oi)}. ${esc(o)}</button>`;
    }).join('');
  }
  let after = '';
  if (reveal) {
    const ok = isCorrect(q, ans);
    after = `<div class="explain ${ok ? 'right' : 'wrong'}"><b>${ok ? 'Đúng' : 'Sai'}.</b> ${ok ? '' : 'Đáp án: <b>' + esc(String(correctText(q)).replace(/[.]$/, '')) + '</b>. '}${esc(q.explain_vi)}</div>`;
  }
  return `<div class="q">${stem}${body}${after}</div>`;
}

function renderResult() {
  const { questions, answers, score, lesson } = VIEW;
  const pass = passMark(lesson);
  let advice;
  if (lesson.type === 'placement') advice = 'Kết quả đã ghi vào sổ lỗi. Chủ đề nào làm đúng hết có thể bỏ qua bằng nút bên dưới.';
  else if (score >= pass) advice = lesson.type === 'test' ? 'Đạt. Giai đoạn tiếp theo đã mở (nếu đã có nội dung).' : 'Đạt. Ô check của bài đã được tick. Sang bài tiếp.';
  else if (score >= 60) advice = 'Chưa đạt. Làm lại với bộ câu hỏi khác của cùng bài.';
  else advice = 'Chưa đạt. Đọc lại phần giải thích rồi làm lại.';
  let h = `<div class="card"><div class="spread"><span class="big">${score}%</span>
    <span class="badge ${score >= pass ? 'good' : 'bad'}">${score >= pass ? 'Đạt' : 'Chưa đạt'} (cần ${pass}%)</span></div>
    <p>${advice}</p>
    <div class="row"><button class="btn secondary" data-act="retry">Làm lại bài</button></div></div>`;
  if (lesson.type === 'placement') h += renderPlacementSkips();
  h += `<div class="card">`;
  questions.forEach((q, i) => {
    h += renderQuestion(q, 'q' + i, answers[i], true, i + 1);
    h += `<button class="btn ghost small" data-act="report" data-qid="${esc(q.id)}">Báo câu này sai</button>`;
  });
  return h + `</div>`;
}

function renderPlacementSkips() {
  const byTopic = {};
  VIEW.questions.forEach((q, i) => {
    if (!q.topic) return;
    byTopic[q.topic] = byTopic[q.topic] || { right: 0, total: 0 };
    byTopic[q.topic].total += 1;
    if (isCorrect(q, VIEW.answers[i])) byTopic[q.topic].right += 1;
  });
  let rows = '';
  for (const [tid, r] of Object.entries(byTopic)) {
    const t = findTopic(tid); if (!t) continue;
    const ok = r.right === r.total;
    const done = topicState(t.topic).done;
    rows += `<tr><td>${esc(tid)} ${esc(t.topic.title)}</td><td>${r.right}/${r.total}</td><td>${ok && !done ? `<button class="btn ghost small" data-act="skip" data-topic="${esc(tid)}">Bỏ qua chủ đề</button>` : done ? '<span class="badge good">Đã xong</span>' : ''}</td></tr>`;
  }
  return `<div class="card"><b>Kết quả theo chủ đề</b><table>${rows}</table></div>`;
}

function bindLesson() {
  $app.querySelectorAll('[data-say]').forEach(b => b.onclick = () => speak(b.dataset.say));
  $app.querySelectorAll('.opt').forEach(b => b.onclick = () => {
    const key = b.dataset.key, oi = Number(b.dataset.opt);
    if (key[0] === 'r') {
      const i = Number(key.slice(1));
      VIEW.reviewAns[i] = oi;
      recordAnswer(VIEW.review[i], isCorrect(VIEW.review[i], oi)); save();
    } else VIEW.answers[Number(key.slice(1))] = oi;
    renderLesson();
  });
  $app.querySelectorAll('input[data-key]').forEach(inp => {
    inp.oninput = () => { VIEW.answers[Number(inp.dataset.key.slice(1))] = inp.value; updateSubmit(); };
    inp.onchange = () => {
      const key = inp.dataset.key;
      if (key[0] === 'r') { const i = Number(key.slice(1)); VIEW.reviewAns[i] = inp.value; recordAnswer(VIEW.review[i], isCorrect(VIEW.review[i], inp.value)); save(); renderLesson(); }
    };
  });
  const w = document.getElementById('writing');
  if (w) w.oninput = () => { P.writing[VIEW.lesson.id] = w.value; save(); };
  $app.querySelectorAll('[data-act]').forEach(b => b.onclick = () => act(b.dataset.act, b));
}
function updateSubmit() {
  const btn = $app.querySelector('[data-act=submit]');
  if (!btn) return;
  const n = Object.values(VIEW.answers).filter(v => v !== '' && v != null).length;
  btn.disabled = n < VIEW.questions.length;
  btn.textContent = `Nộp bài (${n}/${VIEW.questions.length})`;
}

function act(name, el) {
  const V = VIEW;
  if (name === 'next') { V.step = Math.min(V.step + 1, V.steps.length - 1); renderLesson(); window.scrollTo(0, 0); }
  else if (name === 'prev') { V.step = Math.max(V.step - 1, 0); renderLesson(); window.scrollTo(0, 0); }
  else if (name === 'submit') submitQuiz();
  else if (name === 'retry') { startLesson(V.lesson.id); }
  else if (name === 'copywrite') {
    const txt = `Nhờ Claude chữa bài viết.\nBài: ${V.lesson.id} – ${V.lesson.title}\nĐề: ${V.lesson.writing_prompt_vi || ''}\nBài của tôi:\n${P.writing[V.lesson.id] || ''}`;
    copyText(txt);
  }
  else if (name === 'anki') {
    const rows = (V.lesson.vocab || []).map(v => [v.en, `${v.vi}<br><i>${v.example || ''}</i>`].map(c => '"' + String(c).replace(/"/g, '""') + '"').join(','));
    download(`anki-${V.lesson.id}.csv`, rows.join('\n'), 'text/csv');
  }
  else if (name === 'report') {
    const note = window.prompt('Câu này sai ở đâu? (ghi chú ngắn)');
    if (note != null) { P.reports.push({ lesson: V.lesson.id, qid: el.dataset.qid, note, at: today() }); save(); toast('Đã ghi vào danh sách cần sửa'); }
  }
  else if (name === 'skip') { skipTopic(el.dataset.topic); renderLesson(); toast('Đã đánh dấu bỏ qua'); }
}

function submitQuiz() {
  const V = VIEW;
  let right = 0;
  V.questions.forEach((q, i) => { const ok = isCorrect(q, V.answers[i]); if (ok) right++; recordAnswer(q, ok); });
  const score = Math.round(right / V.questions.length * 100);
  V.score = score; V.submitted = true;
  if (V.quick) return finishQuick(score);
  const rec = P.lessons[V.lesson.id] || { status: 'open', best: 0, attempts: [] };
  if (!P.startedAt) P.startedAt = new Date().toISOString();
  rec.attempts.push(score);
  rec.best = Math.max(rec.best || 0, score);
  if (V.lesson.type === 'placement') { rec.status = 'done'; rec.doneAt = rec.doneAt || today(); }
  else if (score >= passMark(V.lesson) && rec.status !== 'done') { rec.status = 'done'; rec.doneAt = today(); }
  P.lessons[V.lesson.id] = rec;
  save();
  V.step = V.steps.indexOf('result');
  renderLesson(); window.scrollTo(0, 0);
}
function skipTopic(tid) {
  const t = findTopic(tid); if (!t) return;
  for (const l of t.topic.lessons) {
    if (l.type !== 'lesson') continue;
    const rec = P.lessons[l.id] || { status: 'open', best: 0, attempts: [] };
    if (rec.status !== 'done') { rec.status = 'skipped'; rec.doneAt = today(); }
    P.lessons[l.id] = rec;
  }
  save();
}

/* ---------- quick test to skip a topic ---------- */
async function startQuick(tid) {
  const t = findTopic(tid);
  if (!t) throw new Error('Không tìm thấy chủ đề ' + tid);
  if (!phaseUnlocked(t.phase)) throw new Error('Giai đoạn đang khoá');
  $app.innerHTML = '<p class="muted">Đang tạo bài kiểm tra nhanh…</p>';
  const pool = [];
  for (const l of t.topic.lessons) if (l.type === 'lesson') { const ls = await loadLesson(l.id); pool.push(...ls.quiz, ...(ls.quiz_alt || [])); }
  const questions = shuffle(pool).slice(0, 10);
  VIEW = { quick: tid, lesson: { id: tid, title: 'Kiểm tra nhanh: ' + t.topic.title, type: 'quick' }, steps: ['quiz', 'result'], step: 0, questions, answers: {}, submitted: false };
  renderLesson();
}
function finishQuick(score) {
  const V = VIEW;
  const ok = score >= PASS_QUICK;
  if (ok) skipTopic(V.quick);
  let h = `<div class="spread"><a href="#/roadmap" class="small">‹ Lộ trình</a><span class="code">${esc(V.quick)}</span></div>
    <h1>${esc(V.lesson.title)}</h1>
    <div class="card"><div class="spread"><span class="big">${score}%</span><span class="badge ${ok ? 'good' : 'bad'}">${ok ? 'Đã bỏ qua chủ đề' : 'Chưa đủ ' + PASS_QUICK + '%'}</span></div>
    <p>${ok ? 'Các bài trong chủ đề được tick với nhãn "Bỏ qua".' : 'Nên học các bài của chủ đề này. Câu sai đã vào sổ lỗi.'}</p></div><div class="card">`;
  V.questions.forEach((q, i) => { h += renderQuestion(q, 'q' + i, V.answers[i], true, i + 1); });
  h += `</div><a class="btn" href="#/roadmap">Về lộ trình</a>`;
  $app.innerHTML = h;
}

/* ---------- S5 error log ---------- */
function renderErrors() {
  const filter = VIEW.filter || 'open';
  const label = { tracking: ['Đang theo dõi', 'warn'], focus: ['Trọng điểm', 'bad'], fixed: ['Đã khắc phục', 'good'] };
  const rows = Object.entries(P.errors)
    .filter(([, e]) => filter === 'all' || (filter === 'open' ? e.status !== 'fixed' : e.status === filter))
    .sort((a, b) => b[1].count - a[1].count);
  let h = `<h1>Sổ lỗi</h1>
    <div class="row"><select id="flt">
      <option value="open">Chưa khắc phục</option><option value="focus">Trọng điểm</option>
      <option value="tracking">Đang theo dõi</option><option value="fixed">Đã khắc phục</option><option value="all">Tất cả</option>
    </select></div>`;
  if (!rows.length) h += `<div class="card muted">Chưa có lỗi nào trong mục này.</div>`;
  for (const [code, e] of rows) {
    const s = e.samples && e.samples[0];
    const [lab, cls] = label[e.status] || ['', 'mute'];
    h += `<div class="card"><div class="spread"><b>${esc(errLabel(code))}</b><span class="badge ${cls}">${lab}</span></div>
      <div class="small muted">Sai ${e.count} lần · đúng liên tiếp ${e.streakCorrect}/${FIXED_AT} · lần cuối ${esc(e.lastAt || '')}</div>`;
    if (s) h += `<div class="small" style="margin-top:6px">Ví dụ: ${esc(s.question)}<br>Đáp án đúng: <b>${esc(correctText(s))}</b></div>`;
    h += `</div>`;
  }
  h += `<button class="btn secondary" id="copyerr">Sao chép sổ lỗi để gửi Claude</button>`;
  $app.innerHTML = h;
  const sel = document.getElementById('flt'); sel.value = filter;
  sel.onchange = () => { VIEW.filter = sel.value; renderErrors(); };
  document.getElementById('copyerr').onclick = () => {
    const lines = Object.entries(P.errors).map(([c, e]) => `- ${errLabel(c)}: sai ${e.count} lần, trạng thái ${e.status}`);
    copyText('Sổ lỗi của tôi:\n' + lines.join('\n'));
  };
}

/* ---------- S6 settings ---------- */
function renderSettings() {
  let h = `<h1>Cài đặt</h1>
  <div class="card"><b>Sao lưu tiến độ</b>
    <p class="small muted">Tiến độ lưu trong trình duyệt của máy này. Xoá dữ liệu trình duyệt sẽ mất. Lần xuất gần nhất: ${esc(P.lastExport || 'chưa có')}.</p>
    <div class="row"><button class="btn" id="exp">Xuất file JSON</button>
    <label class="btn secondary">Nhập file JSON<input type="file" id="imp" accept="application/json" hidden></label></div></div>
  <div class="card"><label class="spread"><b>Đọc phát âm (Text-to-speech)</b><input type="checkbox" id="tts" ${P.settings.tts ? 'checked' : ''}></label></div>
  <div class="card"><b>Câu hỏi bị báo sai (${P.reports.length})</b>
    ${P.reports.map(r => `<div class="small">${esc(r.at)} · ${esc(r.qid)}: ${esc(r.note)}</div>`).join('') || '<div class="small muted">Chưa có.</div>'}
    ${P.reports.length ? '<div class="row" style="margin-top:8px"><button class="btn secondary" id="cprep">Sao chép để gửi Claude sửa</button><button class="btn ghost" id="clrep">Xoá danh sách</button></div>' : ''}</div>
  <div class="card"><b>Xoá toàn bộ dữ liệu</b><p class="small muted">Không thể hoàn tác. Nên xuất file trước.</p>
    <button class="btn danger" id="reset">Xoá dữ liệu</button></div>
  <p class="small muted">Nội dung phiên bản ${esc(INDEX.version)}</p>`;
  $app.innerHTML = h;
  document.getElementById('exp').onclick = () => {
    P.lastExport = new Date().toISOString(); save();
    download(`epm-progress-${today()}.json`, JSON.stringify(P, null, 2));
    renderSettings();
  };
  document.getElementById('imp').onchange = async ev => {
    const f = ev.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.version !== 1 || typeof data.lessons !== 'object') throw new Error('File không đúng định dạng');
      if (!confirm('Thay toàn bộ tiến độ hiện tại bằng file này?')) return;
      P = Object.assign(emptyProgress(), data); save(); toast('Đã nhập tiến độ'); renderSettings();
    } catch (e) { toast('Lỗi: ' + e.message); }
  };
  document.getElementById('tts').onchange = e => { P.settings.tts = e.target.checked; save(); };
  const cp = document.getElementById('cprep');
  if (cp) cp.onclick = () => copyText('Các câu hỏi cần sửa:\n' + P.reports.map(r => `- ${r.qid} (${r.lesson}): ${r.note}`).join('\n'));
  const cl = document.getElementById('clrep');
  if (cl) cl.onclick = () => { if (confirm('Xoá danh sách báo lỗi?')) { P.reports = []; save(); renderSettings(); } };
  document.getElementById('reset').onclick = () => {
    if (confirm('Xoá toàn bộ tiến độ và sổ lỗi?') && confirm('Chắc chắn? Không thể hoàn tác.')) { P = emptyProgress(); save(); toast('Đã xoá'); renderSettings(); }
  };
}

/* ---------- boot ---------- */
(async function boot() {
  try { await loadIndex(); }
  catch (e) { $app.innerHTML = '<div class="card">Không tải được nội dung. Kiểm tra kết nối rồi tải lại trang.</div>'; return; }
  window.addEventListener('hashchange', route);
  route();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
