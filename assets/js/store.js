/* SECTiN — data store + app state (localStorage) */
(function () {
  'use strict';

  const LS = {
    users: 'section_users',
    session: 'section_session',
    favorites: 'section_favorites',
    progress: 'section_progress',
    settings: 'section_settings',
    upvotes: 'section_upvotes',
  };

  function read(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  }
  function write(key, val) { localStorage.setItem(key, JSON.stringify(val)); }

/* ---------------- Catalog ---------------- */
  const GENRES = ['Action', 'Adventure', 'Drama', 'Fan-Fiction', 'Fantasy', 'Mature',
    'Mecha', 'Military', 'Sci-fi', 'Shounen', 'Supernatural', 'Urban Life'];

  const db = { novels: [], byId: {} };

  function applyCatalog(items) {
    db.novels = items || [];
    db.byId = {};
    db.novels.forEach(function (n) { db.byId[n.id] = n; });
  }

  /* ---------------- public store ---------------- */
  window.SECTiN = {
    GENRES,
    db,
    loadNovels() {
      return apiFetch('/api/novels').then(function (d) {
        applyCatalog(d && d.ok && d.novels ? d.novels : []);
        return db;
      });
    },
    ready: null,
    getNovels() { return db.novels; },
    novelById(id) { return (id && db.byId[id]) || null; },
    getNovel(id) {
      return apiFetch('/api/novels/' + encodeURIComponent(id)).then(function (d) {
        if (d && d.ok && d.novel) {
          const n = d.novel;
          db.byId[n.id] = n;
          if (!db.novels.some(function (x) { return x.id === n.id; })) db.novels.push(n);
          return n;
        }
        return null;
      });
    },
    novelChapters(novel) {
      const arr = [];
      const n = novel.chapters || 0;
      for (let i = 1; i <= n; i++) arr.push({ novelId: novel.id, number: i });
      return arr;
    },
    chapterTitle(novel, num) {
      if (novel && Array.isArray(novel.chapterTitles)) {
        const t = novel.chapterTitles.find(function (c) { return c.number === num; });
        if (t && t.title) return t.title;
      }
      if (novel && Array.isArray(novel.chapters)) {
        const c = novel.chapters.find(function (c) { return c.number === num; });
        if (c && c.title) return c.title;
      }
      return 'Chapter ' + num;
    },
    chapterBody(novel, num) {
      if (novel && Array.isArray(novel.chapters)) {
        const c = novel.chapters.find(function (c) { return c.number === num; });
        if (c) return String(c.body || '').split(/\n+/).filter(Boolean);
      }
      return [];
    },
    fmtNum(n) { return n >= 1000000 ? (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M'
      : n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K' : '' + n; },
    timeAgo(h) { return h < 24 ? h + 'h' : h < 720 ? Math.round(h / 24) + 'd' : Math.round(h / 720) + 'mo'; },
  };
  window.SECTiN.ready = window.SECTiN.loadNovels();
  window.SECTiN.myNovels = function myNovels() { return apiFetch('/api/mynovels'); };

  /* ---------------- backend --------------- */
  function apiFetch(url, body, method) {
    return fetch(url, {
      method: method || (body === undefined ? 'GET' : 'POST'),
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then(r => r.json().catch(() => ({ ok: false })));
  }
  window.SectApi = apiFetch;

  function applyServer(d) {
    // d: {user, favorites, history, settings}
    const u = d.user;
    write(LS.session, u.username);
    const users = read(LS.users, {});
    users[u.username] = { username: u.username, display: u.display, email: u.email, bio: u.bio, server: 1 };
    write(LS.users, users);
    if (array(d.favorites)) write(LS.favorites, d.favorites);
    if (d.history) write(LS.progress, d.history);
    if (d.settings) write(LS.settings, Object.assign({ theme: 'dark', font: 'Regular', autoscroll: false, history: true }, d.settings));
    return u;
  }
  function array(v) { return Array.isArray(v); }

  /* ---------------- auth (server-backed) ---------------- */
  const Auth = {
    users: () => read(LS.users, {}),
    current: () => { const s = read(LS.session, null); return s ? (Auth.users()[s] || null) : null; },
    ready: new Promise(function (resolve) { window.SectResolveReady = resolve; }),
    login(identifier, password) {
      return apiFetch('/api/login', { identifier: identifier, password: password }).then(d => {
        if (d.ok) { applyServer(d); } return d;
      });
    },
    signup(username, email, password) {
      return apiFetch('/api/register', { username: username, email: email, password: password }).then(d => {
        if (d.ok) { applyServer(d); } return d;
      });
    },
    logout() {
      return apiFetch('/api/logout', {}).then(() => {
        localStorage.removeItem(LS.session);
        write(LS.users, {});
        window.location.reload();
      });
    },
    verify() {
      // restore server session if it exists (a server cookie is present)
      return apiFetch('/api/me').then(d => {
        if (d.ok) applyServer(d);
        else if (read(LS.session, null) && read(LS.users, {})[read(LS.session, null)] &&
                 read(LS.users, {})[read(LS.session, null)].server) {
          localStorage.removeItem(LS.session);
        }
        if (window.SectResolveReady) { window.SectResolveReady(); window.SectResolveReady = null; }
        return d;
      }, function () {
        if (window.SectResolveReady) { window.SectResolveReady(); window.SectResolveReady = null; }
      });
    },
  };
  window.SectAuth = Auth;
  Auth.verify();

  window.SectDeleteAccount = function () {
    return apiFetch('/api/account', { _: 1 }).then(function (d) {
      if (d && d.ok) {
        localStorage.removeItem(LS.session);
        ['section_users', 'section_favorites', 'section_progress', 'section_settings', 'section_upvotes'].forEach(k => localStorage.removeItem(k));
      }
      return d;
    });
  };

  function firstUp(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* ---------------- favorites ---------------- */
  const Favs = {
    all: () => read(LS.favorites, []),
    has(id) { return this.all().includes(id); },
    toggle(id) { const a = this.all(); const i = a.indexOf(id); if (i >= 0) a.splice(i, 1); else a.push(id); write(LS.favorites, a); queueSync(); return !this.has(id); },
  };
  window.SectFav = Favs;

  /* ---------------- reading progress / history ---------------- */
  const Prog = {
    all: () => read(LS.progress, {}),
    set(novelId, chapterNumber, total) {
      const p = this.all();
      const status = chapterNumber >= total ? 'Completed' : 'Reading';
      p[novelId] = { novelId, chapter: chapterNumber, total, at: Date.now(), status };
      write(LS.progress, p);
      queueSync();
    },
    list() { return Object.values(this.all()).sort((a, b) => b.at - a.at); },
    get(id) { return this.all()[id] || null; },
    stats() { let chapters = 0; this.list().forEach(h => chapters += h.chapter); return { novels: this.list().length, chapters }; },
  };
  window.SectProg = Prog;

  /* ---------------- settings ---------------- */
  const S = {
    get: () => read(LS.settings, { theme: 'dark', font: 'Regular', autoscroll: false, history: true }),
    applyTheme() { document.documentElement.dataset.theme = this.get().theme; return this.get().theme; },
    set(k, v) { const s = this.get(); s[k] = v; write(LS.settings, s); if (k === 'theme') document.documentElement.dataset.theme = v; queueSync(); },
  };
  window.SectSettings = S;
  S.applyTheme();

  let _syncT = null;
  function queueSync() {
    const me = Auth.current();
    if (!me || !me.server) return;
    clearTimeout(_syncT);
    _syncT = setTimeout(() => { const st = S.get(), fa = Favs.all(), pg = Prog.all();
      apiFetch('/api/sync', { favorites: fa, history: pg, settings: st }); }, 400);
  }

  window.SectTickets = {
    earned() { return read(LS.upvotes, {}); },
    award(novelId, upvote) { const m = read(LS.upvotes, {}); m[novelId] = upvote; write(LS.upvotes, m); },
    myTotal() { const m = read(LS.upvotes, {}); return Object.values(m).reduce((a, b) => a + (b ? 50 : 0), 0) + 480; },
  };
})();