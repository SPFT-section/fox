/* Fox — shared UI helpers */
(function () {
  'use strict';
  const S = window.Fox;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function cover(n, cls) {
    const t = n.genres[0] || 'Fantasy';
    const a = n.title.split(' ').map(w => w[0]).join('').slice(0, 3).toUpperCase();
    return `<div class="${cls || 'n-cover'}" style="background:var(--cover-grad);color:var(--cover-ink,#f0f0f0);display:flex;align-items:center;justify-content:center;font-weight:800;letter-spacing:2px;font-size:24px">${esc(a)}</div>`;
  }

  function card(n) {
    const fav = window.SectFav.has(n.id);
    const p = window.SectProg ? window.SectProg.get(n.id) : null;
    const t = p ? (p.chapter + '/' + p.total) : 'Ch. ' + n.chapters;
    return `<a href="novel-detail.html?id=${esc(n.id)}" class="novel-card">
      ${cover(n)}
      <h3>${esc(n.title)}</h3>
      <span class="genre-tag">${esc(n.genres[0])}</span>
      <div class="n-meta"><span><i class="fa-solid fa-book-open"></i>${esc(t)}</span>
        <span class="time"><i class="fa-regular fa-clock"></i> ${esc(S.timeAgo(n.updated))}</span></div>
      ${fav ? '' : `<button class="card-fav" data-id="${esc(n.id)}" title="Toggle favorite"><i class="fa${fav?'s':'r'}-fa-star"></i></button>`}
    </a>`;
  }

  function cardFav(n) {
    return `<div class="novel-card fav-card">
      <a href="novel-detail.html?id=${esc(n.id)}" class="fav-remove" data-del="${esc(n.id)}" title="Remove"><i class="fa-solid fa-xmark"></i></a>
      <a href="novel-detail.html?id=${esc(n.id)}">${cover(n)}</a>
      <a href="novel-detail.html?id=${esc(n.id)}"><h3>${esc(n.title)}</h3></a>
      <span class="genre-tag">${esc(n.genres[0])}</span>
      <div class="n-meta"><span><i class="fa-solid fa-book-open"></i>Ch. ${n.chapters}</span><span class="time"><i class="fa-regular fa-eye"></i>${esc(S.fmtNum(n.views))} views</span></div>
    </div>`;
  }

  /* Render a chapter body (blank-line paragraphs) to safe HTML, with image
     support: a line that is exactly ![alt](url) becomes an <img> figure. */
  function imgSrc(raw) {
    const s = String(raw).trim();
    if (s[0] === '/') return s;                                   // site-relative /uploads/...
    if (/^(https?:)?\/\//.test(s)) return s;                    // http(s)://...
    if (/^data:image\//.test(s)) return s;                       // inline image (static mode)
    return null;
  }

  function renderBody(text) {
    const blocks = String(text == null ? '' : text).split(/\n\s*\n/);
    const html = [];
    for (const raw of blocks) {
      const line = raw.trim();
      const m = line.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      if (m) {
        const src = imgSrc(m[2]);
        const cap = esc(m[1] || '');
        html.push(src ? `<figure class="fig"><img src="${esc(src)}" alt="${cap}" loading="lazy">${cap ? `<figcaption>${cap}</figcaption>` : ''}</figure>`
                      : `<p>${esc(line)}</p>`);
      } else if (line) {
        html.push(`<p>${esc(line)}</p>`);
      }
    }
    return html.join('');
  }

  window.SectUI = { esc, cover, card, cardFav, renderBody, imgSrc };

  /* shared: set active nav, render auth chip in topbar */
  function initCommon() {
    renderAuth();
    window.SectAuth.ready.then(function () { renderAuth(); });
    document.addEventListener('click', function (e) {
      const b = e.target.closest ? e.target.closest('.theme-toggle') : null;
      if (!b) return;
      const next = window.SectSettings.get().theme === 'dark' ? 'light' : 'dark';
      window.SectSettings.set('theme', next);
      window.SectToast(next === 'dark' ? 'Dark mode' : 'Light mode');
    });
  }

  function themeBtn() {
    const dark = window.SectSettings.get().theme !== 'light';
    return `<button class="theme-toggle" type="button" title="Toggle dark / light" aria-label="Toggle theme"><i class="fa-solid ${dark ? 'fa-sun' : 'fa-moon'}"></i></button>`;
  }

  function renderAuth() {
    const ta = document.querySelector('.top-actions');
    if (!ta) return;
    const me = window.SectAuth.current();
    const tb = themeBtn();
    if (me) {
      ta.innerHTML = tb + `<span class="lang">EN</span>
        <a href="write.html" class="btn btn-sm">Write</a>
        <span class="tickets-chip" title="Your tickets"><i class="fa-solid fa-ticket"></i> ${S.fmtNum(window.SectTickets.myTotal())}</span>
        <a href="profile.html"><span class="avatar-xs" title="` + me.username + `">${esc((me.username || '?')[0].toUpperCase())}</span></a>
        <a href="#" class="btn btn-sm" id="logoutBtn">Logout</a>`;
      const lo = ta.querySelector('#logoutBtn');
      if (lo) lo.addEventListener('click', e => { e.preventDefault(); window.SectAuth.logout(); });
    } else {
      ta.innerHTML = tb + `<span class="lang">EN</span><a href="login.html" class="btn btn-sm"><i class="fa-solid fa-right-to-bracket"></i>&nbsp;Login</a>`;
    }
  }

  window.SectInitCommon = initCommon;

  /* toast */
  function toast(msg) {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(window._SectToastT);
    window._SectToastT = setTimeout(() => t.classList.remove('show'), 2200);
  }
  window.SectToast = toast;
})();