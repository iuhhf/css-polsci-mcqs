/* CSS Political Science MCQ Dojo: no build step, no dependencies. */
/* startApp is called by auth.js once a user has signed in; store = {name, data, save(data)} */
window.startApp = function (store) {
  'use strict';
  const D = window.MCQ;
  const Q = D.q;
  const byId = Object.fromEntries(Q.map(q => [q.id, q]));
  const T = D.topics;
  const app = document.getElementById('app');
  document.getElementById('asof').textContent = D.asof;

  /* ---------- storage ---------- */
  let S = store.data || {};
  S.st = S.st || {};          // id -> {c, w, last}
  S.papers = S.papers || {};  // "I-2025" -> best score
  S.mocks = S.mocks || [];    // [{d, p, s, n}]
  const save = () => store.save(S);
  function record(id, ok) {
    const r = S.st[id] || (S.st[id] = { c: 0, w: 0 });
    ok ? r.c++ : r.w++; r.last = ok ? 1 : 0; save();
  }
  const wrongIds = () => Object.keys(S.st).filter(id => S.st[id].last === 0 && byId[id]);
  function topicAcc(t) {
    let c = 0, n = 0;
    for (const q of Q) if (q.t === t && S.st[q.id]) { n++; if (S.st[q.id].last) c++; }
    return { c, n };
  }

  /* ---------- helpers ---------- */
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const L = 'ABCDE';
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const paperName = p => p === 'I' ? 'Paper I' : 'Paper II';
  const years = p => [...new Set(Q.filter(q => q.p === p && q.y).map(q => q.y))].sort((a, b) => b - a);
  const set = (html) => { app.innerHTML = html; app.focus({ preventScroll: true }); window.scrollTo(0, 0); };
  function tags(q) {
    let h = `<span class="tag">${paperName(q.p)}</span>`;
    h += q.y ? `<span class="tag tag-y">CSS ${q.y}</span>` : `<span class="tag tag-x">Practice</span>`;
    if (q.r && q.r.length > 1) h += `<span class="tag tag-r">Asked ${q.r.length}× · ${q.r.join(', ')}</span>`;
    h += `<span class="tag tag-d">${esc(T[q.t] ? T[q.t].name : q.t)}</span>`;
    return h;
  }

  /* ---------- quiz engine ---------- */
  let quiz = null;
  function startQuiz(opts) {
    if (quiz && quiz.tick) clearInterval(quiz.tick);
    quiz = Object.assign({ i: 0, picks: {}, done: false, mode: 'learn' }, opts);
    if (!quiz.ids.length) { set(`<div class="empty">No questions here yet.</div>`); return; }
    if (quiz.minutes) {
      quiz.end = Date.now() + quiz.minutes * 60000;
      quiz.tick = setInterval(() => {
        const el = document.getElementById('timer'); if (!el) return;
        const left = Math.max(0, quiz.end - Date.now());
        el.textContent = fmt(left); el.classList.toggle('low', left < 5 * 60000);
        if (left <= 0) finish();
      }, 500);
    }
    drawQuiz();
  }
  const fmt = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  function drawQuiz() {
    const z = quiz, q = byId[z.ids[z.i]], pick = z.picks[q.id];
    const reveal = z.done || (z.mode === 'learn' && pick !== undefined);
    const dots = z.ids.map((id, k) => {
      let c = k === z.i ? 'cur ' : '';
      const p = z.picks[id];
      if (p !== undefined) c += (z.done || z.mode === 'learn') ? (p === byId[id].a ? 'r' : 'w') : 'ans';
      return `<button class="${c}" data-go="${k}" aria-label="Question ${k + 1}">${k + 1}</button>`;
    }).join('');
    const opts = q.o.map((o, k) => {
      let c = 'opt';
      if (reveal) { if (k === q.a) c += ' right'; else if (k === pick) c += ' wrong'; }
      else if (k === pick) c += ' pick';
      return `<button class="${c}" data-pick="${k}" ${reveal ? 'disabled' : ''}><span class="k">${L[k]}</span><span>${esc(o)}</span></button>`;
    }).join('');
    const expl = reveal ? `<div class="expl"><b>Answer: ${L[q.a]}. ${esc(q.o[q.a])}</b><br>${esc(q.e || '')}${q.d ? `<span class="dated">Update: ${esc(q.d)}</span>` : ''}</div>` : '';
    const answered = Object.keys(z.picks).length;
    set(`
      <div class="qhead">
        <div><h2 style="margin:0">${esc(z.title)}</h2><span class="muted small">${z.mode === 'exam' && !z.done ? 'Exam mode: answers are shown after you submit' : z.done ? 'Review' : 'Learn mode: the answer appears as soon as you choose'}</span></div>
        ${z.minutes && !z.done ? `<span class="timer" id="timer">${fmt(z.end - Date.now())}</span>` : ''}
      </div>
      ${z.done ? scoreBox() : ''}
      <div class="dots">${dots}</div>
      <article class="q">
        <div class="meta">${tags(q)}</div>
        <div class="stem"><span class="num">Q${z.i + 1}.</span>${esc(q.q)}</div>
        <div class="opts">${opts}</div>
        ${expl}
      </article>
      <div class="qnav">
        <button class="btn ghost" data-nav="-1" ${z.i === 0 ? 'disabled' : ''}>← Previous</button>
        <span class="muted small" style="align-self:center">${answered}/${z.ids.length} answered</span>
        ${z.i < z.ids.length - 1 ? `<button class="btn" data-nav="1">Next →</button>` :
          (!z.done ? `<button class="btn gold" data-finish>${z.mode === 'exam' ? 'Submit test' : 'Finish'}</button>` : `<a class="btn" href="${z.back || '#/'}">Done</a>`)}
      </div>
      ${!z.done && z.mode === 'exam' && z.i < z.ids.length - 1 ? `<p class="center"><button class="btn ghost small" data-finish>Submit now</button></p>` : ''}
    `);
  }
  function scoreBox() {
    const z = quiz; let c = 0;
    z.ids.forEach(id => { if (z.picks[id] === byId[id].a) c++; });
    const pct = Math.round(100 * c / z.ids.length);
    const msg = pct >= 80 ? 'Excellent: exam-ready on this set.' : pct >= 60 ? 'Good. Review the red ones once more.' : 'Keep going. Your mistakes are saved under "My mistakes".';
    return `<div class="score"><div class="n">${c} / ${z.ids.length}</div><div>${pct}% · ${msg}</div></div>`;
  }
  function finish() {
    const z = quiz; if (z.done) return;
    if (z.tick) clearInterval(z.tick);
    if (z.mode === 'exam') z.ids.forEach(id => { if (z.picks[id] !== undefined) record(id, z.picks[id] === byId[id].a); else record(id, false); });
    let c = 0; z.ids.forEach(id => { if (z.picks[id] === byId[id].a) c++; });
    if (z.key) { S.papers[z.key] = Math.max(S.papers[z.key] || 0, c); }
    if (z.mock) S.mocks.unshift({ d: new Date().toISOString().slice(0, 10), p: z.mock, s: c, n: z.ids.length });
    S.mocks = S.mocks.slice(0, 30); save();
    z.done = true; z.i = 0; drawQuiz();
  }
  app.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !quiz) return;
    if (b.dataset.pick !== undefined) {
      const q = byId[quiz.ids[quiz.i]], k = +b.dataset.pick;
      if (quiz.done || (quiz.mode === 'learn' && quiz.picks[q.id] !== undefined)) return;
      quiz.picks[q.id] = k;
      if (quiz.mode === 'learn') record(q.id, k === q.a);
      drawQuiz();
      if (quiz.mode === 'exam' && quiz.i < quiz.ids.length - 1) setTimeout(() => { quiz.i++; drawQuiz(); }, 220);
    } else if (b.dataset.nav) { quiz.i = Math.min(quiz.ids.length - 1, Math.max(0, quiz.i + +b.dataset.nav)); drawQuiz(); }
    else if (b.dataset.go) { quiz.i = +b.dataset.go; drawQuiz(); }
    else if (b.dataset.finish !== undefined) {
      const left = quiz.ids.length - Object.keys(quiz.picks).length;
      if (quiz.mode === 'exam' && left > 0 && !confirm(`${left} question(s) unanswered. Submit anyway?`)) return;
      finish();
    }
  });
  document.addEventListener('keydown', e => {
    if (!quiz || !location.hash.startsWith('#/q') || e.target.tagName === 'INPUT') return;
    const k = e.key.toUpperCase();
    if ('ABCDE'.includes(k) && k.length === 1) { const b = app.querySelector(`[data-pick="${L.indexOf(k)}"]`); if (b && !b.disabled) b.click(); }
    else if (e.key === 'ArrowRight') { const b = app.querySelector('[data-nav="1"]'); b && b.click(); }
    else if (e.key === 'ArrowLeft') { const b = app.querySelector('[data-nav="-1"]'); b && !b.disabled && b.click(); }
  });

  /* ---------- views ---------- */
  function home() {
    const past = Q.filter(q => q.y).length, prac = Q.length - past;
    const seen = Object.keys(S.st).length, right = Object.values(S.st).filter(r => r.last).length;
    set(`
      <section class="hero">
        <h1>Salam, ${esc(store.name)}!</h1>
        <p>Every FPSC Political Science MCQ from 2000 to 2026, with each answer checked again and explained. Also includes original practice questions on topics the past papers have missed, and timed 20-question mock tests just like Part-I.</p>
        <div class="stats">
          <div class="stat"><b>${past}</b><span>past-paper MCQs</span></div>
          <div class="stat"><b>${prac}</b><span>practice MCQs</span></div>
          <div class="stat"><b>${D.groups}</b><span>repeated questions</span></div>
          <div class="stat"><b>${seen ? Math.round(100 * right / seen) + '%' : '·'}</b><span>your accuracy (${seen} tried)</span></div>
        </div>
      </section>
      <div class="grid">
        <a class="card" href="#/past"><div class="big">📜</div><h3>Past papers by year</h3><p>Try each year's 20 MCQs exactly as FPSC set them, for Paper I and Paper II.</p></a>
        <a class="card" href="#/topics"><div class="big">🧭</div><h3>Topic-wise practice</h3><p>Western and Muslim thinkers, the Islamic state, Pakistan's constitution, the USA, the UK, and more.</p></a>
        <a class="card" href="#/mock"><div class="big">⏱️</div><h3>Mock test</h3><p>20 random MCQs and a 30-minute timer, with a score and full review at the end.</p></a>
        <a class="card" href="#/repeated"><div class="big">🔁</div><h3>Repeated MCQs</h3><p>Questions FPSC has asked in more than one year. Learn these first.</p></a>
        <a class="card" href="#/review"><div class="big">🎯</div><h3>My mistakes</h3><p>${wrongIds().length} question(s) you last got wrong, ready to try again.</p></a>
        <a class="card" href="#/browse"><div class="big">🔎</div><h3>Search &amp; revise</h3><p>Search for a thinker, book, article or country and see the answers straight away.</p></a>
      </div>
      ${S.mocks.length ? `<div class="section"><h2>Recent mock tests</h2><div class="row">${S.mocks.slice(0, 8).map(m => `<span class="pill">${m.d} · ${paperName(m.p) || 'Mixed'} · ${m.s}/${m.n}</span>`).join('')}</div></div>` : ''}
    `);
  }

  function pastView(p) {
    p = p || 'I';
    const ys = years(p);
    set(`
      <h1>Past papers</h1>
      <p class="muted">Each year has the 20 MCQs from that FPSC paper. Choose <b>Learn</b> to see answers as you go, or <b>Exam</b> to get a score at the end. A green border means you have attempted that year.</p>
      <div class="row" style="margin:14px 0">
        <a class="pill ${p === 'I' ? 'on' : ''}" href="#/past/I">Paper I</a>
        <a class="pill ${p === 'II' ? 'on' : ''}" href="#/past/II">Paper II</a>
        <label class="chk" style="margin-left:auto"><input type="checkbox" id="exammode"> Exam mode (30 min timer)</label>
      </div>
      <div class="years">${ys.map(y => {
        const n = Q.filter(q => q.p === p && q.y === y).length, best = S.papers[`${p}-${y}`];
        return `<a href="#/q/year/${p}/${y}" data-year class="${best !== undefined ? 'done' : ''}">${y}<small>${best !== undefined ? `best ${best}/${n}` : `${n} Qs`}</small></a>`;
      }).join('')}</div>
      <p class="muted small" style="margin-top:14px">A few years show fewer than 20 questions because the surviving copies of those papers are incomplete.</p>
    `);
    const cb = document.getElementById('exammode');
    cb.checked = sessionStorage.getItem('exam') === '1';
    cb.onchange = () => sessionStorage.setItem('exam', cb.checked ? '1' : '0');
  }

  function topicsView() {
    const sec = p => Object.entries(T).filter(([, v]) => v.paper === p).map(([k, v]) => {
      const all = Q.filter(q => q.t === k), past = all.filter(q => q.y).length;
      if (!all.length) return '';
      const a = topicAcc(k);
      return `<a class="card" href="#/q/topic/${k}">
        <div class="topicrow"><h3>${esc(v.name)}</h3><span class="tag">${all.length}</span></div>
        <p>${past} past · ${all.length - past} practice${a.n ? ` · ${Math.round(100 * a.c / a.n)}% right` : ''}</p>
        <div class="bar"><i style="width:${Math.round(100 * a.n / all.length)}%"></i></div></a>`;
    }).join('');
    set(`<h1>Topic-wise practice</h1>
      <p class="muted">Questions are shuffled each time. The bar shows how much of each topic you have tried.</p>
      <div class="section"><h2>Paper I: Political theory and thought</h2><div class="grid">${sec('I')}</div></div>
      <div class="section"><h2>Paper II: Comparative politics and Pakistan</h2><div class="grid">${sec('II')}</div></div>`);
  }

  function mockView() {
    set(`<h1>Mock test</h1>
      <p class="muted">This works like CSS Part-I: <b>20 MCQs in 30 minutes</b>, with no answers shown until you submit. Questions are drawn at random from past papers and practice questions, with extra weight on repeated questions.</p>
      <div class="grid" style="margin-top:16px">
        <a class="card" href="#/q/mock/I"><div class="big">Ⅰ</div><h3>Paper I mock</h3><p>Political theory, Western and Muslim thought, ideologies, systems.</p></a>
        <a class="card" href="#/q/mock/II"><div class="big">Ⅱ</div><h3>Paper II mock</h3><p>Comparative politics, Pakistan, foreign policy, international organisations.</p></a>
        <a class="card" href="#/q/mock/X"><div class="big">∞</div><h3>Mixed marathon</h3><p>50 MCQs from both papers in 75 minutes.</p></a>
      </div>`);
  }

  function repeatedView() {
    const reps = Q.filter(q => q.y && q.r && q.r.length > 1 && q.y === Math.max(...q.r));
    reps.sort((a, b) => b.r.length - a.r.length || b.y - a.y);
    const rows = reps.slice(0, 400).map(q => `<li><b>${esc(q.q)}</b> → ${esc(q.o[q.a])} <span class="muted small">(${q.r.join(', ')})</span></li>`).join('');
    set(`<h1>Repeated MCQs</h1>
      <p class="muted">FPSC has asked ${reps.length} questions in more than one year. Practise them all, or read the quick list below.</p>
      <div class="row" style="margin:12px 0 18px"><a class="btn" href="#/q/repeated/I">Practise Paper I repeats</a><a class="btn" href="#/q/repeated/II">Practise Paper II repeats</a></div>
      <ol class="small" style="padding-left:1.2em">${rows}</ol>`);
  }

  function reviewView() {
    const w = wrongIds();
    set(`<h1>My mistakes</h1>
      ${w.length ? `<p class="muted">${w.length} question(s) you got wrong on your last try. Get one right and it drops off this list.</p>
      <div class="row" style="margin:12px 0"><a class="btn" href="#/q/wrong">Retry all mistakes</a>
      <button class="btn ghost" id="reset">Reset all progress</button></div>
      ${w.slice(0, 200).map(id => { const q = byId[id]; return `<div class="q"><div class="meta">${tags(q)}</div><div class="stem">${esc(q.q)}</div><div class="expl"><b>${L[q.a]}. ${esc(q.o[q.a])}</b><br>${esc(q.e || '')}</div></div>`; }).join('')}`
      : `<div class="empty">No mistakes saved yet. Attempt some questions and any you get wrong will appear here.</div>
         <p class="center" style="margin-top:14px"><button class="btn ghost" id="reset">Reset all progress</button></p>`}`);
    document.getElementById('reset').onclick = () => { if (confirm('Clear all saved progress for this account?')) { S = { st: {}, papers: {}, mocks: [] }; save(); reviewView(); } };
  }

  function browseView() {
    set(`<h1>Search &amp; revise</h1>
      <div class="row" style="margin-bottom:12px">
        <input type="search" id="s" placeholder="Search a thinker, book, article, country… e.g. Leviathan, Article 6, Ibn Khaldun" autofocus style="flex:1;min-width:220px">
        <select id="f" style="width:auto"><option value="">Both papers</option><option value="I">Paper I</option><option value="II">Paper II</option></select>
      </div>
      <div id="res" class="muted">Type at least 2 letters.</div>`);
    const s = document.getElementById('s'), f = document.getElementById('f'), res = document.getElementById('res');
    const go = () => {
      const t = s.value.trim().toLowerCase(); if (t.length < 2) { res.innerHTML = 'Type at least 2 letters.'; return; }
      const hits = Q.filter(q => (!f.value || q.p === f.value) && (q.q + ' ' + q.o.join(' ') + ' ' + (q.e || '')).toLowerCase().includes(t));
      res.innerHTML = `<p class="muted">${hits.length} result(s)${hits.length > 150 ? ', showing first 150' : ''}</p>` + hits.slice(0, 150).map(q =>
        `<div class="q"><div class="meta">${tags(q)}</div><div class="stem">${esc(q.q)}</div>
         <div class="small muted">${q.o.map((o, k) => `${L[k]}. ${esc(o)}`).join(' &nbsp;·&nbsp; ')}</div>
         <div class="expl"><b>${L[q.a]}. ${esc(q.o[q.a])}</b><br>${esc(q.e || '')}${q.d ? `<span class="dated">Update: ${esc(q.d)}</span>` : ''}</div></div>`).join('');
    };
    let to; s.oninput = () => { clearTimeout(to); to = setTimeout(go, 150); }; f.onchange = go;
  }

  function weightedPick(pool, n) {
    // repeated questions count double
    const bag = []; pool.forEach(q => { bag.push(q); if (q.r && q.r.length > 1) bag.push(q); });
    const out = new Set(); const sh = shuffle(bag);
    for (const q of sh) { out.add(q.id); if (out.size >= n) break; }
    return [...out];
  }

  function runQuiz(parts) {
    const [kind, a, b] = parts; const exam = sessionStorage.getItem('exam') === '1';
    if (kind === 'year') {
      const ids = Q.filter(q => q.p === a && q.y === +b).map(q => q.id);
      startQuiz({ ids, title: `${paperName(a)} · CSS ${b}`, mode: exam ? 'exam' : 'learn', minutes: exam ? 30 : 0, key: `${a}-${b}`, back: `#/past/${a}` });
    } else if (kind === 'topic') {
      startQuiz({ ids: shuffle(Q.filter(q => q.t === a).map(q => q.id)), title: T[a] ? T[a].name : a, back: '#/topics' });
    } else if (kind === 'mock') {
      const pool = a === 'X' ? Q : Q.filter(q => q.p === a), n = a === 'X' ? 50 : 20;
      startQuiz({ ids: weightedPick(pool, n), title: a === 'X' ? 'Mixed marathon' : `${paperName(a)} mock test`, mode: 'exam', minutes: a === 'X' ? 75 : 30, mock: a, back: '#/mock' });
    } else if (kind === 'repeated') {
      const ids = Q.filter(q => q.p === a && q.y && q.r && q.r.length > 1 && q.y === Math.max(...q.r)).map(q => q.id);
      startQuiz({ ids: shuffle(ids), title: `${paperName(a)} · repeated MCQs`, back: '#/repeated' });
    } else if (kind === 'wrong') {
      startQuiz({ ids: shuffle(wrongIds()), title: 'My mistakes', back: '#/review' });
    } else home();
  }

  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const parts = h.split('/').filter(Boolean);
    document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', h && a.getAttribute('href') === '#/' + parts[0]));
    if (quiz && quiz.tick && parts[0] !== 'q') { clearInterval(quiz.tick); quiz = null; }
    switch (parts[0]) {
      case 'past': return pastView(parts[1]);
      case 'topics': return topicsView();
      case 'mock': return mockView();
      case 'repeated': return repeatedView();
      case 'review': return reviewView();
      case 'browse': return browseView();
      case 'q': return runQuiz(parts.slice(1));
      default: return home();
    }
  }
  if (window.__route) window.removeEventListener('hashchange', window.__route);
  window.__route = route;
  window.addEventListener('hashchange', route);
  window.addEventListener('beforeunload', e => { if (quiz && quiz.minutes && !quiz.done) { e.preventDefault(); e.returnValue = ''; } });
  route();
};
