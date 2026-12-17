/* Sign-in gate. Nobody can use the site until they sign in or create an account.
   - Firebase mode (window.FIREBASE set): email/password or Google accounts; progress stored in Firestore under users/{uid}.
   - Device mode (default): username + password accounts stored in this browser (password hashed with PBKDF2); progress kept per user. */
(function () {
  'use strict';
  const app = document.getElementById('app');
  const who = document.getElementById('who');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ONLINE = !!(window.FIREBASE && window.FIREBASE.apiKey);

  function lock(on) { document.body.classList.toggle('locked', on); }
  function showUser(name, logout) {
    who.innerHTML = `<span class="me" title="Signed in">👤 ${esc(name)}</span><button class="btn ghost small" id="logout">Log out</button>`;
    document.getElementById('logout').onclick = logout;
  }
  function begin(store) {
    lock(false);
    if (!location.hash || location.hash === '#/login') location.hash = '#/';
    window.startApp(store);
  }

  /* ---------- shared login form ---------- */
  function form(opts) {
    let mode = 'login';
    const draw = (msg, err) => {
      lock(true);
      // keep what the person already typed when the form is redrawn (e.g. to show an error)
      const keep = {}; const of = document.getElementById('af');
      if (of) new FormData(of).forEach((v, k) => { keep[k] = v; });
      app.innerHTML = `
      <section class="auth">
        <img src="assets/icon.svg" alt="" class="auth-logo">
        <h1>${mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
        <p class="muted">${mode === 'login' ? 'Log in to continue. Your progress, mistakes and mock-test scores are saved to your own account.' : 'Make a free account so your progress is saved separately from everyone else\'s.'}</p>
        <div class="tabs"><button data-m="login" class="${mode === 'login' ? 'on' : ''}">Log in</button><button data-m="signup" class="${mode === 'signup' ? 'on' : ''}">Sign up</button></div>
        <form id="af" novalidate>
          ${mode === 'signup' ? `<label>Your name<input name="name" autocomplete="name" required maxlength="40" placeholder="e.g. Ayesha"></label>` : ''}
          <label>${opts.idLabel}<input name="id" type="${opts.idType}" autocomplete="${opts.idType === 'email' ? 'email' : 'username'}" autocapitalize="none" autocorrect="off" spellcheck="false" required maxlength="60" placeholder="${opts.idType === 'email' ? 'you@example.com' : 'e.g. ayesha123'}">${opts.idType !== 'email' && mode === 'signup' ? '<small class="hint">Pick a short login name, like ayesha123. Use letters and numbers; spaces become _.</small>' : ''}</label>
          <label>Password${mode === 'signup' ? ' <small class="hint">(any password, at least 6 characters)</small>' : ''}<input name="pw" type="password" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" required minlength="6"></label>
          ${mode === 'signup' ? `<label>Confirm password<input name="pw2" type="password" autocomplete="new-password" required minlength="6"></label>` : ''}
          <div class="msg ${err ? 'err' : ''}" role="status">${msg ? esc(msg) : ''}</div>
          <button class="btn gold wide" type="submit">${mode === 'login' ? 'Log in' : 'Create account'}</button>
        </form>
        ${opts.google ? `<div class="or">or</div><button class="btn ghost wide" id="g">Continue with Google</button>` : ''}
        ${mode === 'login' && opts.reset ? `<p class="small center"><a href="#" id="fp">Forgot password?</a></p>` : ''}
        <p class="small muted center">${opts.note}</p>
      </section>`;
      const nf = document.getElementById('af');
      Object.entries(keep).forEach(([k, v]) => { const el = nf.querySelector(`[name="${k}"]`); if (el) el.value = v; });
      app.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; draw(); });
      const f = document.getElementById('af');
      f.onsubmit = async e => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(f));
        v.id = (v.id || '').trim(); v.name = (v.name || '').trim();
        if (!v.id || !v.pw) return draw('Please fill in every field.', true);
        if (v.pw.length < 6) return draw('Password must be at least 6 characters.', true);
        if (mode === 'signup') {
          if (!v.name) return draw('Please enter your name.', true);
          if (v.pw !== v.pw2) return draw('The two passwords do not match.', true);
        }
        const btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Please wait…';
        try { await (mode === 'login' ? opts.login(v) : opts.signup(v)); }
        catch (x) { draw(x.message || String(x), true); }
      };
      const g = document.getElementById('g'); if (g) g.onclick = async () => { try { await opts.google(); } catch (x) { draw(x.message, true); } };
      const fp = document.getElementById('fp'); if (fp) fp.onclick = async e => {
        e.preventDefault(); const id = f.querySelector('[name=id]').value.trim();
        if (!id) return draw('Type your email above first, then click "Forgot password?".', true);
        try { await opts.reset(id); draw('A password-reset link has been sent to ' + id + '.'); } catch (x) { draw(x.message, true); }
      };
    };
    draw();
  }

  /* ---------- device accounts ---------- */
  const UK = 'csspolsci.users', SK = 'csspolsci.session';
  const enc = new TextEncoder();
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  async function hash(pw, salt) {
    const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 150000, hash: 'SHA-256' }, key, 256));
  }
  const norm = id => id.trim().toLowerCase().replace(/\s+/g, '_');
  const users = () => { try { return JSON.parse(localStorage.getItem(UK)) || {}; } catch (e) { return {}; } };
  function deviceStore(u, name) {
    const k = 'csspolsci.data.' + u;
    let data = {}; try { data = JSON.parse(localStorage.getItem(k)) || {}; } catch (e) {}
    return { name, data, save: d => { try { localStorage.setItem(k, JSON.stringify(d)); } catch (e) {} } };
  }
  function deviceEnter(u) {
    const rec = users()[u];
    sessionStorage.setItem(SK, u); localStorage.setItem(SK, u);
    showUser(rec.name, () => { localStorage.removeItem(SK); sessionStorage.removeItem(SK); location.hash = '#/login'; location.reload(); });
    begin(deviceStore(u, rec.name));
  }
  function deviceMode() {
    if (!(window.crypto && crypto.subtle)) {
      app.innerHTML = '<div class="empty">Your browser blocks secure sign-in on this page. Open the site over https (for example on GitHub Pages) or in a recent browser.</div>';
      return;
    }
    const cur = localStorage.getItem(SK);
    if (cur && users()[cur]) return deviceEnter(cur);
    form({
      idLabel: 'Username', idType: 'text', google: null, reset: null,
      note: 'These accounts are saved on this device only. Each person who uses this browser gets their own separate progress.',
      async login(v) {
        const u = norm(v.id), rec = users()[u];
        if (!rec || rec.hash !== await hash(v.pw, rec.salt)) throw new Error('Wrong username or password.');
        deviceEnter(u);
      },
      async signup(v) {
        const u = norm(v.id);
        if (!/^[a-z0-9_.-]{3,30}$/.test(u)) throw new Error('Username must be 3–30 characters, using only letters, numbers, dot (.), dash (-) or underscore (_). Example: ayesha123');
        const all = users(); if (all[u]) throw new Error('That username is taken on this device. Choose another or log in.');
        const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
        all[u] = { name: v.name, salt, hash: await hash(v.pw, salt), created: new Date().toISOString() };
        localStorage.setItem(UK, JSON.stringify(all));
        // carry over progress made before accounts existed (first account only)
        const old = localStorage.getItem('csspolsci.v1');
        if (old && Object.keys(all).length === 1) { localStorage.setItem('csspolsci.data.' + u, old); localStorage.removeItem('csspolsci.v1'); }
        deviceEnter(u);
      }
    });
  }

  /* ---------- Firebase accounts ---------- */
  async function onlineMode() {
    app.innerHTML = '<p class="loading">Connecting…</p>';
    const V = '10.12.2', base = `https://www.gstatic.com/firebasejs/${V}/`;
    let A, F, fa;
    try {
      const [m1, m2, m3] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
      fa = m1; A = m2; F = m3;
    } catch (e) {
      app.innerHTML = '<div class="empty">Could not reach the login service. Check your internet connection and reload.</div>'; return;
    }
    const fbApp = fa.initializeApp(window.FIREBASE);
    const auth = A.getAuth(fbApp), db = F.getFirestore(fbApp);
    const nice = e => {
      const c = (e && e.code) || '';
      const m = {
        'auth/invalid-credential': 'Wrong email or password.', 'auth/wrong-password': 'Wrong email or password.', 'auth/user-not-found': 'No account with that email. Sign up first.',
        'auth/email-already-in-use': 'An account with this email already exists. Log in instead.', 'auth/invalid-email': 'That email address is not valid.',
        'auth/weak-password': 'Password must be at least 6 characters.', 'auth/too-many-requests': 'Too many attempts. Wait a minute and try again.',
        'auth/popup-closed-by-user': 'Google sign-in was closed before finishing.', 'auth/network-request-failed': 'Network error. Check your connection.'
      };
      return new Error(m[c] || (e && e.message) || 'Something went wrong.');
    };
    let started = false;
    A.onAuthStateChanged(auth, async user => {
      if (!user) {
        if (started) { location.reload(); return; }
        form({
          idLabel: 'Email', idType: 'email', note: 'Your progress is saved to your account, so it follows you on any phone or computer.',
          async login(v) { try { await A.signInWithEmailAndPassword(auth, v.id, v.pw); } catch (e) { throw nice(e); } },
          async signup(v) {
            try { const c = await A.createUserWithEmailAndPassword(auth, v.id, v.pw); await A.updateProfile(c.user, { displayName: v.name }); }
            catch (e) { throw nice(e); }
          },
          async google() { try { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); } catch (e) { throw nice(e); } },
          async reset(email) { try { await A.sendPasswordResetEmail(auth, email); } catch (e) { throw nice(e); } }
        });
        return;
      }
      if (started) return;
      started = true;
      app.innerHTML = '<p class="loading">Loading your progress…</p>';
      const ref = F.doc(db, 'users', user.uid);
      let data = {};
      try { const snap = await F.getDoc(ref); if (snap.exists() && snap.data().progress) data = JSON.parse(snap.data().progress); } catch (e) { console.warn(e); }
      let timer = null, pending = null;
      const flush = () => { if (!pending) return; const p = pending; pending = null; F.setDoc(ref, { progress: p, name: user.displayName || '', updated: F.serverTimestamp() }, { merge: true }).catch(console.warn); };
      window.addEventListener('pagehide', flush);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
      const name = user.displayName || (user.email || 'You').split('@')[0];
      showUser(name, async () => { flush(); await A.signOut(auth); location.hash = '#/login'; location.reload(); });
      begin({ name, data, save: d => { pending = JSON.stringify(d); clearTimeout(timer); timer = setTimeout(flush, 1500); } });
    });
  }

  ONLINE ? onlineMode() : deviceMode();
})();
