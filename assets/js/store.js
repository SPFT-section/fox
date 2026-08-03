/* Fox — data store + app state (localStorage) */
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

  /* ---------------- mode: server vs static (GitHub Pages) ---------------- */
  const LOCAL_KEY = 'section_local';
  let MODE = null;

  function detectMode() {
    if (MODE) return Promise.resolve(MODE);
    return new Promise(function (resolve) {
      let settled = false;
      function set(m) { if (!settled) { settled = true; MODE = m; resolve(m); } }
      const t = setTimeout(() => set('local'), 1500);
      const finish = () => clearTimeout(t);
      try {
        fetch('/api/me', { credentials: 'same-origin' }).then(function (r) {
          finish();
          r.json().then(function (d) {
            set(d && typeof d.ok === 'boolean' ? 'server' : 'local');
          }, () => set('local'));
        }, () => { finish(); set('local'); });
      } catch (e) { finish(); set('local'); }
    });
  }
  window.SectMode = () => MODE || detectMode();

  /* ---------------- local (static) store ---------------- */
  function localData() {
    let d = read(LOCAL_KEY, null);
    if (!d || !d.users) { d = seedLocal(); write(LOCAL_KEY, d); }
    return d;
  }
  function saveLocal(d) { write(LOCAL_KEY, d); }
  function curLocal(d) {
    const name = d.session;
    return name && d.users[name] ? d.users[name] : null;
  }
  function userById(d, uid) {
    for (const k in d.users) if (d.users[k].id === uid) return d.users[k];
    return null;
  }
  function localClean(n, d) {
    const author = userById(d, n.author_id);
    return {
      id: n.id, title: n.title, jp: n.jp, genres: n.genres || [],
      tags: n.tags || [], desc: n.desc || '', cover: n.cover || '',
      status: n.status || 'draft', views: n.views || 0, rating: n.rating || 0,
      tickets: n.tickets || 0, author: author ? author.display : 'Unknown',
      author_id: n.author_id, chapters: (n.chapters || []).length,
      chapterTitles: (n.chapters || []).map(c => ({ number: c.number, title: c.title })),
      created: n.created, updated: n.updated,
    };
  }
  function localDetail(n, d) {
    const o = localClean(n, d);
    o.chapters = (n.chapters || []).map(c => ({ number: c.number, title: c.title, body: c.body }));
    return o;
  }
  function localPayload(user, d) {
    return {
      ok: true,
      user: { username: user.username, display: user.display, email: user.email, bio: user.bio || '' },
      favorites: read(LS.favorites, []),
      history: read(LS.progress, {}),
      settings: read(LS.settings, {}),
    };
  }
  function slugifyL(s) {
    let out = [];
    for (const ch of String(s || '').toLowerCase()) {
      if (/[a-z0-9]/.test(ch)) out.push(ch);
      else if (/[\s\-_]/.test(ch)) out.push('-');
    }
    return (out.join('').replace(/-+/g, '-').replace(/^-+|-+$/g, '')) || 'novel';
  }
  function localUid(d) { const n = d.nextAid || 1; d.nextAid = n + 1; return n; }

  function localFetch(url, body, method) {
    const d = localData();
    const me = curLocal(d);
    const path = String(url).split('?')[0];
    method = method || (body === undefined ? 'GET' : 'POST');

    // ---- auth ----
    if (path === '/api/register') {
      const username = String((body && body.username) || '').trim().toLowerCase();
      const email = String((body && body.email) || '').trim().toLowerCase();
      const password = body && body.password ? body.password : '';
      if (!username || !email || !password) return Promise.resolve({ ok: false, error: 'All fields are required.' });
      if (d.users[username] || Object.values(d.users).some(u => u.email === email))
        return Promise.resolve({ ok: false, error: 'Username or email already exists.' });
      const user = { id: localUid(d), username, email, password, display: username[0].toUpperCase() + username.slice(1), bio: '' };
      d.users[username] = user; d.session = username; saveLocal(d);
      return Promise.resolve(localPayload(user, d));
    }
    if (path === '/api/login') {
      const ident = String((body && body.identifier) || '').trim().toLowerCase();
      const password = body && body.password ? body.password : '';
      const user = d.users[ident] || Object.values(d.users).find(u => u.email === ident);
      if (!user) return Promise.resolve({ ok: false, error: 'User not found.' });
      if (user.password !== password) return Promise.resolve({ ok: false, error: 'Incorrect password.' });
      d.session = user.username; saveLocal(d);
      return Promise.resolve(localPayload(user, d));
    }
    if (path === '/api/logout') {
      d.session = null; saveLocal(d);
      return Promise.resolve({ ok: true });
    }
    if (path === '/api/me') {
      return me ? Promise.resolve(localPayload(me, d))
        : Promise.resolve({ ok: false, error: 'Not logged in.' });
    }
    if (path === '/api/sync') {
      if (body && Array.isArray(body.favorites)) write(LS.favorites, body.favorites);
      if (body && body.history) write(LS.progress, body.history);
      if (body && body.settings) write(LS.settings, Object.assign({ theme: 'dark', font: 'Regular', autoscroll: false, history: true }, body.settings));
      return Promise.resolve({ ok: true });
    }
    if (path === '/api/account') {
      if (me) {
        const uid = me.id;
        d.novels = d.novels.filter(n => n.author_id !== uid);
        delete d.users[me.username]; d.session = null; saveLocal(d);
        localStorage.removeItem(LS.session);
      }
      return Promise.resolve({ ok: true });
    }

    // ---- novels ----
    const myMatch = path.match(/^\/api\/novels\/([^/]+)\/chapters\/(\d+)$/);
    const chMatch = path.match(/^\/api\/novels\/([^/]+)\/chapters$/);
    const nidMatch = path.match(/^\/api\/novels\/([^/]+)$/);
    const pub = () => d.novels.filter(n => n.status === 'published').map(n => localClean(n, d));
    const findOwn = nid => me && d.novels.find(n => n.id === nid && n.author_id === me.id);

    if (path === '/api/novels') {
      if (!method || method === 'GET') return Promise.resolve({ ok: true, novels: pub() });
      if (!me) return Promise.resolve({ ok: false, error: 'Not logged in.' });
      const title = String((body && body.title) || '').trim();
      if (!title) return Promise.resolve({ ok: false, error: 'Title is required.' });
      let nid = slugifyL(title), base = nid, i = 1;
      while (d.novels.some(n => n.id === nid)) { nid = base + '-' + (i++); }
      const now = Date.now();
      const n = {
        id: nid, author_id: me.id, title, jp: (body && body.jp) || '', genres: (body && body.genres) || [],
        tags: (body && body.tags) || [], desc: (body && body.desc) || '', cover: (body && body.cover) || '',
        status: (body && body.status) || 'draft', views: 0, rating: 0, tickets: 0, created: now, updated: now,
        chapters: [],
      };
      d.novels.push(n); saveLocal(d);
      return Promise.resolve({ ok: true, novel: localClean(n, d) });
    }
    if (path === '/api/mynovels') {
      if (!me) return Promise.resolve({ ok: false, error: 'Not logged in.' });
      return Promise.resolve({ ok: true, novels: d.novels.filter(n => n.author_id === me.id).map(n => localClean(n, d)) });
    }
    if (nidMatch) {
      const nid = decodeURIComponent(nidMatch[1]);
      const n = d.novels.find(x => x.id === nid);
      if (!n) return Promise.resolve({ ok: false, error: 'Novel not found.' });
      if (n.status !== 'published' && (!me || me.id !== n.author_id))
        return Promise.resolve({ ok: false, error: 'Not found.' });
      if (!method || method === 'GET') return Promise.resolve({ ok: true, novel: localDetail(n, d) });
      if (!me || me.id !== n.author_id) return Promise.resolve({ ok: false, error: 'Not your novel.' });
      if (method === 'DELETE') {
        d.novels = d.novels.filter(x => x.id !== nid); saveLocal(d);
        return Promise.resolve({ ok: true });
      }
      if (body && body.title !== undefined) n.title = String(body.title).trim() || n.title;
      if (body && body.jp !== undefined) n.jp = body.jp;
      if (body && body.genres !== undefined) n.genres = body.genres;
      if (body && body.tags !== undefined) n.tags = body.tags;
      if (body && body.desc !== undefined) n.desc = body.desc;
      if (body && body.cover !== undefined) n.cover = body.cover;
      if (body && body.status !== undefined) n.status = body.status;
      n.updated = Date.now(); saveLocal(d);
      return Promise.resolve({ ok: true, novel: localClean(n, d) });
    }
    if (chMatch) {
      const nid = decodeURIComponent(chMatch[1]);
      const n = d.novels.find(x => x.id === nid);
      if (!n) return Promise.resolve({ ok: false, error: 'Novel not found.' });
      if (!me || me.id !== n.author_id) return Promise.resolve({ ok: false, error: 'Not your novel.' });
      const num = (n.chapters.reduce((a, c) => Math.max(a, c.number), 0)) + 1;
      n.chapters.push({ number: num, title: String((body && body.title) || ('Chapter ' + num)), body: (body && body.body) || '' });
      n.updated = Date.now(); saveLocal(d);
      return Promise.resolve({ ok: true, chapter: { number: num, title: n.chapters[n.chapters.length - 1].title } });
    }
    if (myMatch) {
      const nid = decodeURIComponent(myMatch[1]);
      const num = parseInt(myMatch[2], 10);
      const n = d.novels.find(x => x.id === nid);
      if (!n) return Promise.resolve({ ok: false, error: 'Novel not found.' });
      if (!me || me.id !== n.author_id) return Promise.resolve({ ok: false, error: 'Not your novel.' });
      const c = n.chapters.find(x => x.number === num);
      if (!c) return Promise.resolve({ ok: false, error: 'Chapter not found.' });
      if (method === 'DELETE') {
        n.chapters = n.chapters.filter(x => x.number !== num); saveLocal(d);
        return Promise.resolve({ ok: true });
      }
      if (body && body.title !== undefined) c.title = body.title;
      if (body && body.body !== undefined) c.body = body.body;
      n.updated = Date.now(); saveLocal(d);
      return Promise.resolve({ ok: true, chapter: { number: num, title: c.title } });
    }
    if (path === '/api/upload') return Promise.resolve({ ok: false, error: 'Upload unavailable here.' });
    return Promise.resolve({ ok: false, error: 'Not found.' });
  }

  /* Upload an image file in either mode; local mode returns a data: URL. */
  window.SectUploadFile = function (file) {
    return detectMode().then(function (m) {
      if (m !== 'server') {
        return new Promise(function (resolve, reject) {
          const r = new FileReader();
          r.onload = () => resolve({ ok: true, url: r.result });
          r.onerror = () => reject(new Error('read failed'));
          r.readAsDataURL(file);
        });
      }
      const fd = new FormData();
      fd.append('image', file);
      return fetch('/api/upload', { method: 'POST', body: fd, credentials: 'same-origin' }).then(r => r.json());
    });
  };

  function seedLocal() {
    const users = { demo: { id: 1, username: 'demo', email: 'demo@example.com', password: 'demo123', display: 'Demo', bio: 'Sample author.' } };
    const now = Date.now(), H = 3600e3;
    const mk = (t, g, jp, desc, views, status, ch) => {
      const chapters = (ch || []).map((c, i) => ({ number: i + 1, title: c.t, body: c.b }));
      return {
        id: slugifyL(t), author_id: 1, title: t, jp: jp || '', genres: g, tags: [],
        desc: desc, cover: '', status: status || 'published', views, rating: Math.min(5, (views % 50) / 10 + 3).toFixed(1), tickets: (views % 200) * 5,
        created: now - views * H, updated: now - views * H, chapters,
      };
    };
    const sample = [
      mk('Blade of the Fallen Star', ['Fantasy', 'Action'], '堕ちた星の刃', 'A lone swordswoman hunts the star that cursed her village.',
        4200, 'published', [
          { t: 'The Star That Fell', b: 'The night sky split open.\n\n![A falling star over the mountains](https://picsum.photos/seed/blade/720/405)\n\nAria had watched the sky all her life, waiting for a sign.' },
          { t: 'The Village Curse', b: 'By morning, the crater was already cold.\n\nBut the village was not.' },
        ]),
      mk('Neon Requiem', ['Sci-fi', 'Drama'], 'ネオン・レクイエム', 'A synth in a dead city dreams of a song that was never written.',
        2800, 'published', [
          { t: 'Static Bloom', b: 'The marquees flickered in slow unison.\n\n![A neon city street](https://picsum.photos/seed/neon/720/405)\n\nUnit Seven traced the wires that ran through its heart like veins.' },
        ]),
      mk('The Apothecary of Summer', ['Urban Life', 'Drama'], '夏の薬師', 'In a tiny apothecary, a girl brews teas that taste like memories.',
        1500, 'published', [
          { t: 'Lemon Verbena', b: 'The shop had no sign, and yet everyone found it.\n\n![A quiet tea shop window](https://picsum.photos/seed/tea/720/405)\n\nRain slid down the glass as Yui crushed the leaves.' },
        ]),
      mk('Mecha Hearts', ['Mecha', 'Shounen'], 'メカ・ハーツ', 'Two rival pilots share the last prototype frame that runs on human emotion.',
        6100, 'published', [
          { t: 'Cold Start', b: 'The hangar smelled of ozone and regret.\n\n![A giant mech silhouette](https://picsum.photos/seed/mecha/720/405)\n\nKai settled into the cockpit as the reactor hummed awake.' },
          { t: 'Synchronization', b: 'Sora\'s heartbeat bled into the machine\'s core, and for a moment the whole hangar felt it too.' },
        ]),
      mk('Letters to the Deep', ['Adventure', 'Supernatural'], '深海への手紙', 'A postal worker discovers letters addressed to a sunken city.',
        980, 'published', [
          { t: 'Postmark: Meridian', b: 'The drowned bell tower still rang, once a day, at noon.\n\n![Ocean depths with a faint light](https://picsum.photos/seed/deep/720/405)\n\nElian sorted the mail the way his father had taught him.' },
        ]),
      mk('Paper Lanterns', ['Fan-Fiction', 'Urban Life'], '紙灯籠', 'Between festivals, a lantern painter keeps one lantern alight that no one claims.',
        340, 'draft', [
          { t: 'Unlit', b: 'Yuna counted the lanterns: forty-eight, and one she never lit.' },
        ]),
    ];
    return { users, session: null, novels: sample, nextAid: 2 };
  }

  /* ---------------- backend --------------- */
  function serverFetch(url, body, method) {
    return fetch(url, {
      method: method || (body === undefined ? 'GET' : 'POST'),
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then(r => r.json().catch(() => ({ ok: false })));
  }
  function apiFetch(url, body, method) {
    return detectMode().then(function (m) {
      return m === 'server' ? serverFetch(url, body, method) : localFetch(url, body, method);
    });
  }
  window.SectApi = apiFetch;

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
  window.Fox = {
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
      if (Array.isArray(novel.chapters)) return novel.chapters.map(function (c) {
        return { novelId: novel.id, number: c.number, title: c.title };
      });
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
  window.Fox.ready = window.Fox.loadNovels();
  window.Fox.myNovels = function myNovels() { return apiFetch('/api/mynovels'); };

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
    set(k, v) {
      const s = this.get(); s[k] = v; write(LS.settings, s);
      if (k === 'theme') {
        document.documentElement.dataset.theme = v;
        const dark = v !== 'light';
        document.querySelectorAll('.theme-toggle i').forEach(ic => { ic.className = 'fa-solid ' + (dark ? 'fa-sun' : 'fa-moon'); });
      }
      queueSync();
    },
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