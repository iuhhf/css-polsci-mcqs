/* CSS MCQ Dojo: multi-subject. No build step, no dependencies.
   startApp(store) is called by auth.js once a user has signed in; store = {name, data, save(data)}. */
window.startApp = function (store) {
  'use strict';
  const SUBJ = window.SUBJECTS;                       // registry from data/subjects.js
  const SK = Object.fromEntries(SUBJ.list.map(s => [s.key, s]));
  const app = document.getElementById('app');
  const subnav = document.getElementById('subnav');
  document.getElementById('asof').textContent = SUBJ.asof;

  /* ---------- storage (one record per user, question ids are unique across subjects) ---------- */
  let S = store.data || {};
  S.st = S.st || {}; S.papers = S.papers || {}; S.mocks = S.mocks || []; S.lang = S.lang || 'both';
  const save = () => store.save(S);
  function record(id, ok) { const r = S.st[id] || (S.st[id] = { c: 0, w: 0 }); ok ? r.c++ : r.w++; r.last = ok ? 1 : 0; save(); }

  /* ---------- subject data loading ---------- */
  window.MCQDATA = window.MCQDATA || {};
  const loading = {};
  function load(key) {
    if (window.MCQDATA[key]) return Promise.resolve(window.MCQDATA[key]);
    if (loading[key]) return loading[key];
    return (loading[key] = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = `data/${key}.js?v=${SUBJ.v}`;
      s.onload = () => window.MCQDATA[key] ? res(window.MCQDATA[key]) : rej(new Error('bad data'));
      s.onerror = () => { delete loading[key]; rej(new Error('Could not load this subject')); };
      document.head.appendChild(s);
    }));
  }
  let cur = null, D = null, Q = [], byId = {}, T = {};
  function use(key, data) {
    cur = key; D = data; Q = D.q; T = D.topics || {};
    byId = Object.fromEntries(Q.map(q => [q.id, q]));
  }

  /* ---------- helpers ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const AR = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
  const tx = s => AR.test(s || '') ? `<span class="ns" dir="auto">${esc(s)}</span>` : esc(s);   // Urdu/Punjabi in Nastaliq
  const ur = s => s ? `<div class="ur ns" dir="rtl" lang="ur">${esc(s)}</div>` : '';
  const L = 'ABCDE';
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const set = html => { app.innerHTML = html; app.focus({ preventScroll: true }); window.scrollTo(0, 0); };
  const base = () => `#/s/${cur}`;
  const showEn = () => !D.urdu || S.lang !== 'ur';
  const showUr = () => !!D.urdu && S.lang !== 'en';
  const wrongIds = () => Object.keys(S.st).filter(id => S.st[id].last === 0 && byId[id]);
  function topicAcc(t) { let c = 0, n = 0; for (const q of Q) if (q.t === t && S.st[q.id]) { n++; if (S.st[q.id].last) c++; } return { c, n }; }
  function subjAcc(test) { let c = 0, n = 0; for (const id in S.st) if (test(id)) { n++; if (S.st[id].last) c++; } return { c, n }; }
  const yearsOf = p => [...new Set(Q.filter(q => q.y && (!p || q.p === p)).map(q => q.y))].sort((a, b) => b - a);
  function tags(q) {
    let h = '';
    if (q.p) h += `<span class="tag">Paper ${q.p}</span>`;
    h += q.y ? `<span class="tag tag-y">CSS ${q.y}</span>` : `<span class="tag tag-x">Practice</span>`;
    if (q.r && q.r.length > 1) h += `<span class="tag tag-r">Asked ${q.r.length}× · ${q.r.join(', ')}</span>`;
    if (T[q.t]) h += `<span class="tag tag-d">${tx(T[q.t].name)}</span>`;
    return h;
  }
  function langToggle() {
    if (!D.urdu) return '';
    const b = (v, l) => `<button class="pill ${S.lang === v ? 'on' : ''}" data-lang="${v}">${l}</button>`;
    return `<div class="row langs" style="margin:8px 0"><span class="muted small">Language:</span>${b('en', 'English')}${b('both', 'English + <span class="ns">اردو</span>')}${b('ur', '<span class="ns">اردو</span>')}</div>`;
  }
  app.addEventListener('click', e => {
    const b = e.target.closest('[data-lang]'); if (!b) return;
    S.lang = b.dataset.lang; save();
    if (quiz && location.hash.includes('/q/')) drawQuiz(); else route();
  });

  /* ---------- navigation ---------- */
  function drawSubnav(active) {
    if (!cur) { subnav.innerHTML = ''; subnav.hidden = true; return; }
    const s = SK[cur], items = [['', 'Home'], ['past', 'Past papers'], ['topics', 'Topics'], ['mock', 'Mock test'], ['repeated', 'Repeated'], ['syllabus', 'Syllabus'], ['review', 'My mistakes'], ['browse', 'Search']]
      .filter(([k]) => s.mcq || k === 'syllabus');
    subnav.hidden = false;
    subnav.innerHTML = `<div class="subhead"><a href="#/" class="back">← All subjects</a><b>${s.icon} ${esc(s.name)}</b></div>
      <div class="tabs2">${items.map(([k, l]) => `<a href="${base()}${k ? '/' + k : ''}" class="${active === k ? 'on' : ''}">${l}</a>`).join('')}</div>`;
  }

  /* ---------- quiz engine ---------- */
  let quiz = null;
  const fmt = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function startQuiz(o) {
    if (quiz && quiz.tick) clearInterval(quiz.tick);
    quiz = Object.assign({ i: 0, picks: {}, done: false, mode: 'learn' }, o);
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
  function optText(q, k) {
    let h = '';
    if (showEn()) h += `<span>${tx(q.o[k])}</span>`;
    if (showUr() && q.ou && q.ou[k]) h += ur(q.ou[k]);
    return h || `<span>${tx(q.o[k])}</span>`;
  }
  function drawQuiz() {
    const z = quiz, q = byId[z.ids[z.i]], pick = z.picks[q.id];
    const reveal = z.done || (z.mode === 'learn' && pick !== undefined);
    const dots = z.ids.map((id, k) => {
      let c = k === z.i ? 'cur ' : ''; const p = z.picks[id];
      if (p !== undefined) c += (z.done || z.mode === 'learn') ? (p === byId[id].a ? 'r' : 'w') : 'ans';
      return `<button class="${c}" data-go="${k}" aria-label="Question ${k + 1}">${k + 1}</button>`;
    }).join('');
    const opts = q.o.map((o, k) => {
      let c = 'opt';
      if (reveal) { if (k === q.a) c += ' right'; else if (k === pick) c += ' wrong'; } else if (k === pick) c += ' pick';
      return `<button class="${c}" data-pick="${k}" ${reveal ? 'disabled' : ''}><span class="k">${L[k]}</span><span class="ot">${optText(q, k)}</span></button>`;
    }).join('');
    const stem = ((showEn() || !q.qu) ? `<div>${tx(q.q)}</div>` : '') + (showUr() ? ur(q.qu) : '');
    const expl = reveal ? `<div class="expl"><b>Answer: ${L[q.a]}. ${tx(q.o[q.a])}</b>${(showEn() || !q.eu) && q.e ? `<br>${tx(q.e)}` : ''}${showUr() ? ur(q.eu) : ''}${q.d ? `<span class="dated">Update: ${esc(q.d)}</span>` : ''}</div>` : '';
    const answered = Object.keys(z.picks).length;
    set(`
      <div class="qhead">
        <div><h2 style="margin:0">${esc(z.title)}</h2><span class="muted small">${z.mode === 'exam' && !z.done ? 'Exam mode: answers are shown after you submit' : z.done ? 'Review' : 'Learn mode: the answer appears as soon as you choose'}</span></div>
        ${z.minutes && !z.done ? `<span class="timer" id="timer">${fmt(z.end - Date.now())}</span>` : ''}
      </div>
      ${langToggle()}
      ${z.done ? scoreBox() : ''}
      <div class="dots">${dots}</div>
      <article class="q">
        <div class="meta">${tags(q)}</div>
        <div class="stem"><span class="num">Q${z.i + 1}.</span>${stem}</div>
        <div class="opts">${opts}</div>
        ${expl}
      </article>
      <div class="qnav">
        <button class="btn ghost" data-nav="-1" ${z.i === 0 ? 'disabled' : ''}>← Previous</button>
        <span class="muted small" style="align-self:center">${answered}/${z.ids.length} answered</span>
        ${z.i < z.ids.length - 1 ? `<button class="btn" data-nav="1">Next →</button>` :
          (!z.done ? `<button class="btn gold" data-finish>${z.mode === 'exam' ? 'Submit test' : 'Finish'}</button>` : `<a class="btn" href="${z.back || base()}">Done</a>`)}
      </div>
      ${!z.done && z.mode === 'exam' && z.i < z.ids.length - 1 ? `<p class="center"><button class="btn ghost small" data-finish>Submit now</button></p>` : ''}`);
  }
  function scoreBox() {
    const z = quiz; let c = 0; z.ids.forEach(id => { if (z.picks[id] === byId[id].a) c++; });
    const pct = Math.round(100 * c / z.ids.length);
    const msg = pct >= 80 ? 'Excellent: exam-ready on this set.' : pct >= 60 ? 'Good. Review the red ones once more.' : 'Keep going. Your mistakes are saved under "My mistakes".';
    return `<div class="score"><div class="n">${c} / ${z.ids.length}</div><div>${pct}% · ${msg}</div></div>`;
  }
  function finish() {
    const z = quiz; if (z.done) return;
    if (z.tick) clearInterval(z.tick);
    if (z.mode === 'exam') z.ids.forEach(id => record(id, z.picks[id] === byId[id].a));
    let c = 0; z.ids.forEach(id => { if (z.picks[id] === byId[id].a) c++; });
    if (z.key) S.papers[z.key] = Math.max(S.papers[z.key] || 0, c);
    if (z.mock) S.mocks.unshift({ d: new Date().toISOString().slice(0, 10), s: cur, p: z.mock, sc: c, n: z.ids.length });
    S.mocks = S.mocks.slice(0, 40); save();
    z.done = true; z.i = 0; drawQuiz();
  }
  app.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !quiz || !location.hash.includes('/q/')) return;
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
    if (!quiz || !location.hash.includes('/q/') || e.target.tagName === 'INPUT') return;
    const k = e.key.toUpperCase();
    if (k.length === 1 && 'ABCDE'.includes(k)) { const b = app.querySelector(`[data-pick="${L.indexOf(k)}"]`); if (b && !b.disabled) b.click(); }
    else if (e.key === 'ArrowRight') { const b = app.querySelector('[data-nav="1"]'); b && b.click(); }
    else if (e.key === 'ArrowLeft') { const b = app.querySelector('[data-nav="-1"]'); b && !b.disabled && b.click(); }
  });

  /* ---------- hub: all subjects ---------- */
  function hub() {
    cur = null; drawSubnav();
    const seen = Object.keys(S.st).length, right = Object.values(S.st).filter(r => r.last).length;
    const card = s => {
      const a = subjAcc(id => id.startsWith(s.prefix));
      const tot = s.past + s.practice;
      return `<a class="card subj" href="#/s/${s.key}"><div class="big">${s.icon}</div><h3>${esc(s.name)}</h3>
        <p>${s.mcq ? `${s.past} past · ${s.practice} practice MCQs` : 'Syllabus and essay topics, ranked by how often they are asked'}${s.years ? ` · ${s.years}` : ''}</p>
        ${s.mcq ? `<div class="bar"><i style="width:${tot ? Math.min(100, Math.round(100 * a.n / tot)) : 0}%"></i></div>` : ''}
        ${a.n ? `<p class="small">${Math.round(100 * a.c / a.n)}% right · ${a.n} tried</p>` : ''}</a>`;
    };
    const grp = g => SUBJ.list.filter(s => s.group === g).map(card).join('');
    set(`<section class="hero">
        <h1>Salam, ${esc(store.name)}!</h1>
        <p>CSS past-paper MCQs from FPSC papers, with every answer checked again and explained. There are also original practice questions, timed mock tests, and each subject's syllabus ranked by how often each topic has been asked.</p>
        <div class="stats">
          <div class="stat"><b>${SUBJ.total.toLocaleString()}</b><span>MCQs in all</span></div>
          <div class="stat"><b>${SUBJ.list.length}</b><span>subjects</span></div>
          <div class="stat"><b>${seen ? Math.round(100 * right / seen) + '%' : '–'}</b><span>your accuracy (${seen} tried)</span></div>
        </div></section>
      <div class="section"><a class="btn gold" href="#/syllabus">📋 Syllabus and most-asked topics for every subject</a></div>
      <div class="section"><h2>Compulsory subjects</h2><div class="grid">${grp('Compulsory')}</div></div>
      <div class="section"><h2>Optional subjects</h2><div class="grid">${grp('Optional')}</div></div>`);
  }
  function syllabusIndex() {
    cur = null; drawSubnav();
    const grp = g => SUBJ.list.filter(s => s.group === g).map(s => `<a class="card" href="#/s/${s.key}/syllabus"><div class="big">${s.icon}</div><h3>${esc(s.name)}</h3><p>${s.topSyl ? 'Most asked: ' + tx(s.topSyl) : esc(s.group)}</p></a>`).join('');
    set(`<h1>Syllabus &amp; topic frequency</h1>
      <p class="muted">Each subject's official FPSC syllabus, with every topic ranked by how often it has appeared in past papers, counting both MCQs and descriptive questions.</p>
      <div class="section"><h2>Compulsory</h2><div class="grid">${grp('Compulsory')}</div></div>
      <div class="section"><h2>Optional</h2><div class="grid">${grp('Optional')}</div></div>`);
  }

  /* ---------- subject pages ---------- */
  function subjectHome() {
    const s = SK[cur];
    if (!s.mcq) return syllabusView();
    const past = Q.filter(q => q.y).length, reps = repeatedList().length;
    const a = subjAcc(id => !!byId[id]);
    set(`<section class="hero"><h1>${s.icon} ${esc(s.name)}</h1>
        <p>${esc(D.format || '')}</p>
        <div class="stats">
          <div class="stat"><b>${past}</b><span>past-paper MCQs</span></div>
          <div class="stat"><b>${Q.length - past}</b><span>practice MCQs</span></div>
          <div class="stat"><b>${reps}</b><span>repeated questions</span></div>
          <div class="stat"><b>${a.n ? Math.round(100 * a.c / a.n) + '%' : '–'}</b><span>your accuracy (${a.n} tried)</span></div>
        </div></section>
      ${langToggle()}
      <div class="grid">
        ${past ? `<a class="card" href="${base()}/past"><div class="big">📜</div><h3>Past papers by year</h3><p>${yearsOf().length} year(s) of FPSC MCQs, exactly as they were set.</p></a>` : ''}
        <a class="card" href="${base()}/topics"><div class="big">🧭</div><h3>Topic-wise practice</h3><p>Practise one syllabus area at a time and track your accuracy.</p></a>
        <a class="card" href="${base()}/mock"><div class="big">⏱️</div><h3>Mock test</h3><p>20 MCQs in 30 minutes, with a score and full review at the end.</p></a>
        ${reps ? `<a class="card" href="${base()}/repeated"><div class="big">🔁</div><h3>Repeated MCQs</h3><p>Asked in more than one year. Learn these first.</p></a>` : ''}
        <a class="card" href="${base()}/syllabus"><div class="big">📋</div><h3>Syllabus by frequency</h3><p>Topics ranked by how often FPSC asks them.</p></a>
        <a class="card" href="${base()}/review"><div class="big">🎯</div><h3>My mistakes</h3><p>${wrongIds().length} question(s) you last got wrong.</p></a>
        <a class="card" href="${base()}/browse"><div class="big">🔎</div><h3>Search &amp; revise</h3><p>Find any question and see its answer straight away.</p></a>
      </div>`);
  }

  function pastView(p) {
    const papers = D.papers || null;
    if (papers && !papers.includes(p)) p = papers[0];
    if (!papers) p = null;
    const ys = yearsOf(p);
    set(`<h1>Past papers</h1>
      <p class="muted">Each year shows the MCQs from that FPSC paper. <b>Learn</b> shows each answer as you go; <b>Exam</b> gives you a score at the end. A green border means you have attempted that year.</p>
      <div class="row" style="margin:14px 0">
        ${papers ? papers.map(x => `<a class="pill ${p === x ? 'on' : ''}" href="${base()}/past/${x}">Paper ${x}</a>`).join('') : ''}
        <label class="chk" style="margin-left:auto"><input type="checkbox" id="exammode"> Exam mode (30 min timer)</label>
      </div>
      <div class="years">${ys.map(y => {
        const n = Q.filter(q => q.y === y && (!p || q.p === p)).length, key = `${cur}:${p || ''}-${y}`, best = S.papers[key];
        return `<a href="${base()}/q/year/${p || '-'}/${y}" class="${best !== undefined ? 'done' : ''}">${y}<small>${best !== undefined ? `best ${best}/${n}` : `${n} Qs`}</small></a>`;
      }).join('')}</div>
      ${ys.length ? '' : '<div class="empty">No past-paper MCQs are available for this subject yet. Use the practice topics instead.</div>'}
      <p class="muted small" style="margin-top:14px">${esc(D.gaps || 'Some years show fewer than 20 questions because the surviving copies of those papers are incomplete.')}</p>`);
    const cb = document.getElementById('exammode');
    cb.checked = sessionStorage.getItem('exam') === '1';
    cb.onchange = () => sessionStorage.setItem('exam', cb.checked ? '1' : '0');
  }

  function topicsView() {
    const groups = {};
    Object.entries(T).forEach(([k, v]) => { (groups[v.group || ''] = groups[v.group || ''] || []).push([k, v]); });
    const sec = list => list.map(([k, v]) => {
      const all = Q.filter(q => q.t === k), past = all.filter(q => q.y).length; if (!all.length) return '';
      const a = topicAcc(k);
      return `<a class="card" href="${base()}/q/topic/${k}">
        <div class="topicrow"><h3>${tx(v.name)}</h3><span class="tag">${all.length}</span></div>
        <p>${past} past · ${all.length - past} practice${a.n ? ` · ${Math.round(100 * a.c / a.n)}% right` : ''}</p>
        <div class="bar"><i style="width:${Math.round(100 * a.n / all.length)}%"></i></div></a>`;
    }).join('');
    set(`<h1>Topic-wise practice</h1><p class="muted">Questions are shuffled each time. The bar shows how much of each topic you have tried.</p>
      ${Object.entries(groups).map(([g, list]) => `<div class="section">${g ? `<h2>${esc(g)}</h2>` : ''}<div class="grid">${sec(list)}</div></div>`).join('')}`);
  }

  function mockView() {
    const papers = D.papers;
    set(`<h1>Mock test</h1>
      <p class="muted">This works like CSS Part-I: <b>20 MCQs in 30 minutes</b>, with no answers shown until you submit. Questions are drawn at random from past papers and practice questions, with extra weight on repeated ones.</p>
      <div class="grid" style="margin-top:16px">
        ${papers ? papers.map(p => `<a class="card" href="${base()}/q/mock/${p}"><div class="big">${p === 'I' ? 'Ⅰ' : 'Ⅱ'}</div><h3>Paper ${p} mock</h3><p>20 MCQs · 30 minutes</p></a>`).join('')
        : `<a class="card" href="${base()}/q/mock/-"><div class="big">⏱️</div><h3>20-MCQ mock</h3><p>20 MCQs · 30 minutes</p></a>`}
        <a class="card" href="${base()}/q/mock/X"><div class="big">∞</div><h3>Marathon</h3><p>50 MCQs in 75 minutes.</p></a>
      </div>`);
  }

  function repeatedList() { return Q.filter(q => q.y && q.r && q.r.length > 1 && q.y === Math.max(...q.r)); }
  function repeatedView() {
    const reps = repeatedList().sort((a, b) => b.r.length - a.r.length || b.y - a.y);
    set(`<h1>Repeated MCQs</h1>
      <p class="muted">FPSC has asked ${reps.length} questions in this subject in more than one year.</p>
      ${reps.length ? `<p><a class="btn" href="${base()}/q/repeated">Practise all repeated MCQs</a></p>
      <ol class="small" style="padding-left:1.2em">${reps.map(q => `<li><b>${tx(q.q)}</b> → ${tx(q.o[q.a])} <span class="muted small">(${q.r.join(', ')})</span></li>`).join('')}</ol>` : '<div class="empty">No repeated MCQs found for this subject.</div>'}`);
  }

  function reviewView() {
    const w = wrongIds();
    set(`<h1>My mistakes</h1>
      ${w.length ? `<p class="muted">${w.length} question(s) you got wrong on your last try. Get one right and it drops off this list.</p>
      <div class="row" style="margin:12px 0"><a class="btn" href="${base()}/q/wrong">Retry all mistakes</a></div>
      ${w.slice(0, 200).map(id => { const q = byId[id]; return `<div class="q"><div class="meta">${tags(q)}</div><div class="stem">${tx(q.q)}</div><div class="expl"><b>${L[q.a]}. ${tx(q.o[q.a])}</b><br>${tx(q.e)}</div></div>`; }).join('')}`
      : `<div class="empty">No mistakes saved for this subject yet.</div>`}
      <p class="center" style="margin-top:18px"><button class="btn ghost small" id="reset">Reset all my progress (all subjects)</button></p>`);
    document.getElementById('reset').onclick = () => { if (confirm('Clear all saved progress for this account?')) { S.st = {}; S.papers = {}; S.mocks = []; save(); reviewView(); } };
  }

  function browseView() {
    set(`<h1>Search &amp; revise</h1>
      <input type="search" id="s" placeholder="Type a word, name, year or article…" autofocus>
      <div id="res" class="muted" style="margin-top:12px">Type at least 2 letters.</div>`);
    const s = document.getElementById('s'), res = document.getElementById('res');
    let to; s.oninput = () => { clearTimeout(to); to = setTimeout(() => {
      const t = s.value.trim().toLowerCase(); if (t.length < 2) { res.innerHTML = 'Type at least 2 letters.'; return; }
      const hits = Q.filter(q => (q.q + ' ' + q.o.join(' ') + ' ' + (q.e || '') + ' ' + (q.qu || '')).toLowerCase().includes(t));
      res.innerHTML = `<p class="muted">${hits.length} result(s)${hits.length > 150 ? ', showing first 150' : ''}</p>` + hits.slice(0, 150).map(q =>
        `<div class="q"><div class="meta">${tags(q)}</div><div class="stem">${tx(q.q)}</div>${showUr() ? ur(q.qu) : ''}
         <div class="small muted">${q.o.map((o, k) => `${L[k]}. ${tx(o)}`).join(' &nbsp;·&nbsp; ')}</div>
         <div class="expl"><b>${L[q.a]}. ${tx(q.o[q.a])}</b><br>${tx(q.e)}${q.d ? `<span class="dated">Update: ${esc(q.d)}</span>` : ''}</div></div>`).join('');
    }, 150); };
  }

  function syllabusView() {
    const sy = D.syllabus, s = SK[cur];
    if (!sy) { set('<div class="empty">Syllabus coming soon.</div>'); return; }
    const score = t => (t.mcq_count || 0) + 3 * ((t.desc_years || []).length);
    const all = [];
    sy.sections.forEach(sec => (sec.topics || []).forEach(t => all.push(Object.assign({ sec }, t))));
    const ranked = all.filter(t => score(t) > 0).sort((a, b) => score(b) - score(a));
    const max = ranked.length ? score(ranked[0]) : 1;
    const pri = t => { const r = score(t) / max; return r >= 0.5 ? ['High', 'tag-y'] : r >= 0.2 ? ['Medium', 'tag-r'] : ['Low', '']; };
    const secScore = sec => (sec.topics || []).reduce((a, t) => a + score(t), 0);
    const secs = sy.sections.slice().sort((a, b) => secScore(b) - secScore(a));
    const yrs = ys => ys && ys.length ? `<span class="yrs">${ys.slice().sort().join(' · ')}</span>` : '';
    set(`<h1>${s.icon} ${esc(s.name)}: syllabus by frequency</h1>
      <p class="muted">${esc(sy.format || '')}${sy.marks ? ` · ${sy.marks} marks` : ''}</p>
      <p class="muted small">Score = MCQs asked + 3 × descriptive questions asked. Descriptive questions carry far more marks, so they count more.</p>
      ${sy.high_yield && sy.high_yield.length ? `<div class="q"><h2>🔥 Most-asked themes</h2><ul>${sy.high_yield.map(h => `<li>${tx(h)}</li>`).join('')}</ul></div>` : ''}
      ${ranked.length ? `<div class="section"><h2>Top topics, ranked</h2><div class="tablewrap">
        <table class="rank"><thead><tr><th>#</th><th>Topic</th><th>MCQs</th><th>Descriptive</th><th>Priority</th></tr></thead><tbody>
        ${ranked.slice(0, 30).map((t, i) => { const [p, c] = pri(t); return `<tr><td>${i + 1}</td><td><b>${tx(t.name)}</b><br><span class="muted small">${tx(t.sec.title)}</span></td><td>${t.mcq_count || 0}</td><td>${(t.desc_years || []).length}${t.desc_years && t.desc_years.length ? `<br>${yrs(t.desc_years)}` : ''}</td><td><span class="tag ${c}">${p}</span></td></tr>`; }).join('')}
        </tbody></table></div></div>` : ''}
      <div class="section"><h2>Full official syllabus (most-asked sections first)</h2>
      ${secs.map(sec => `<details class="q syl"><summary><b>${tx(sec.title)}</b>${sec.title_ur ? ` <span class="ns" dir="rtl">${esc(sec.title_ur)}</span>` : ''} <span class="tag">${secScore(sec) ? `score ${secScore(sec)}` : 'not asked yet'}</span>
        ${s.mcq && Q.some(q => q.t === sec.id) ? ` <a class="small" href="${base()}/q/topic/${sec.id}">practise →</a>` : ''}</summary>
        <ul>${(sec.topics || []).slice().sort((a, b) => score(b) - score(a)).map(t => `<li><b>${tx(t.name)}</b>${t.detail ? ` <span class="muted">${tx(t.detail)}</span>` : ''}
          <div class="small">${t.mcq_count ? `<span class="tag">${t.mcq_count} MCQs</span> ` : ''}${t.desc_years && t.desc_years.length ? `<span class="tag tag-d">${t.desc_years.length}× descriptive</span> ${yrs(t.desc_years)}` : ''}</div></li>`).join('')}</ul></details>`).join('')}
      </div>
      ${sy.books && sy.books.length ? `<div class="section"><h2>Recommended books (official list)</h2><ul class="small">${sy.books.map(b => `<li>${tx(b)}</li>`).join('')}</ul></div>` : ''}
      ${sy.notes ? `<p class="muted small">${tx(sy.notes)}</p>` : ''}`);
  }

  function weightedPick(pool, n) {
    const bag = []; pool.forEach(q => { bag.push(q); if (q.r && q.r.length > 1) bag.push(q); });
    const out = new Set(); for (const q of shuffle(bag)) { out.add(q.id); if (out.size >= n) break; }
    return [...out];
  }
  function runQuiz(parts) {
    const [kind, a, b] = parts; const exam = sessionStorage.getItem('exam') === '1';
    const p = a === '-' || a === 'X' ? null : a;
    if (kind === 'year') {
      startQuiz({ ids: Q.filter(q => q.y === +b && (!p || q.p === p)).map(q => q.id), title: `${SK[cur].name}${p ? ' · Paper ' + p : ''} · CSS ${b}`, mode: exam ? 'exam' : 'learn', minutes: exam ? 30 : 0, key: `${cur}:${p || ''}-${b}`, back: `${base()}/past${p ? '/' + p : ''}` });
    } else if (kind === 'topic') {
      startQuiz({ ids: shuffle(Q.filter(q => q.t === a).map(q => q.id)), title: T[a] ? T[a].name : a, back: `${base()}/topics` });
    } else if (kind === 'mock') {
      const pool = p ? Q.filter(q => q.p === p) : Q, n = a === 'X' ? 50 : 20;
      startQuiz({ ids: weightedPick(pool, n), title: a === 'X' ? `${SK[cur].name} marathon` : `${SK[cur].name}${p ? ' Paper ' + p : ''} mock test`, mode: 'exam', minutes: a === 'X' ? 75 : 30, mock: a, back: `${base()}/mock` });
    } else if (kind === 'repeated') {
      startQuiz({ ids: shuffle(repeatedList().map(q => q.id)), title: 'Repeated MCQs', back: `${base()}/repeated` });
    } else if (kind === 'wrong') {
      startQuiz({ ids: shuffle(wrongIds()), title: 'My mistakes', back: `${base()}/review` });
    } else subjectHome();
  }

  /* ---------- router ---------- */
  const LEGACY = { past: 1, topics: 1, mock: 1, repeated: 1, review: 1, browse: 1, q: 1 };
  async function route() {
    const h = location.hash.replace(/^#\/?/, ''); const parts = h.split('/').filter(Boolean);
    if (LEGACY[parts[0]]) { location.replace('#/s/polsci/' + h); return; }          // old Political Science links
    if (quiz && quiz.tick && !h.includes('/q/')) { clearInterval(quiz.tick); quiz = null; }
    if (parts[0] === 'syllabus') return syllabusIndex();
    if (parts[0] !== 's' || !SK[parts[1]]) return hub();
    const key = parts[1], view = parts[2] || '';
    if (cur !== key || !D) {
      set('<p class="loading">Loading…</p>');
      try { use(key, await load(key)); } catch (e) { cur = null; set(`<div class="empty">${esc(e.message)}. Check your connection and reload.</div>`); return; }
      if (location.hash.replace(/^#\/?/, '') !== h) return;      // navigated away while loading
    }
    drawSubnav(view === 'q' ? '' : view);
    switch (view) {
      case 'past': return pastView(parts[3]);
      case 'topics': return topicsView();
      case 'mock': return mockView();
      case 'repeated': return repeatedView();
      case 'review': return reviewView();
      case 'browse': return browseView();
      case 'syllabus': return syllabusView();
      case 'q': return runQuiz(parts.slice(3));
      default: return subjectHome();
    }
  }
  if (window.__route) window.removeEventListener('hashchange', window.__route);
  window.__route = route;
  window.addEventListener('hashchange', route);
  window.addEventListener('beforeunload', e => { if (quiz && quiz.minutes && !quiz.done) { e.preventDefault(); e.returnValue = ''; } });
  route();
};
