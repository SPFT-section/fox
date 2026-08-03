/* Fox — novel detail */
(function () {
  'use strict';
  const S = window.Fox, U = window.SectUI;

  document.addEventListener('DOMContentLoaded', function () {
    window.SectInitCommon();
    const id = new URLSearchParams(location.search).get('id');
    if (!id) { window.location.href = 'library.html'; return; }
    window.Fox.getNovel(id).then(function (n) {
      if (!n) { window.location.href = 'library.html'; return; }
      renderDetail(n);
      renderChapters(n);
      renderRelated(n);
      bindFavs();
    });
  });

  function renderDetail(n) {
    const wrap = document.getElementById('detailWrap');
    const prog = window.SectProg.get(n.id);
    const next = prog ? Math.min(prog.chapter + 1, n.chapters) : 1;
    wrap.innerHTML = `
      <div class="cover-lg">${U.cover(n, 'cover-lg')}</div>
      <div class="detail-info">
        <span class="badge">${U.esc(n.status)}</span>
        <h1>${U.esc(n.title)}</h1>
        <div class="tags">${n.genres.map(g => `<span class="genre-tag">${U.esc(g)}</span>`).join('')}</div>
        <div class="stat-row">
          <div class="stat"><div class="num">${n.chapters}</div><div class="lbl"><i class="fa-solid fa-book-open"></i> Chapters</div></div>
          <div class="stat"><div class="num">${S.fmtNum(n.views)}</div><div class="lbl"><i class="fa-regular fa-eye"></i> Views</div></div>
          <div class="stat"><div class="num">${n.rating}</div><div class="lbl"><i class="fa-solid fa-star"></i> Rating</div></div>
        </div>
        <p class="desc">${U.esc(n.desc)}</p>
        <div class="detail-actions">
          <a href="reader.html?id=${n.id}&c=${next}" class="btn btn-solid"><i class="fa-solid fa-book-open"></i>&nbsp; ${prog ? 'Continue Reading' : 'Read First Chapter'}</a>
          <button class="btn" data-fav="${n.id}"><i class="fa-${window.SectFav.has(n.id)?'s':'r'}-fa-star"></i>&nbsp; Add to Favorites</button>
        </div>
      </div>`;
  }

  function renderChapters(n) {
    const list = document.getElementById('chapterList');
    const count = document.getElementById('chapterCount');
    const chapters = S.novelChapters(n);
    const prog = window.SectProg.get(n.id);
    count.textContent = n.chapters + ' chapter' + (n.chapters === 1 ? '' : 's');
    // show first 12 + note
    const show = chapters.slice(0, 12);
    list.innerHTML = show.map(c => {
      const read = prog && c.number <= prog.chapter;
      return `<a href="reader.html?id=${n.id}&c=${c.number}" class="chapter">
        <span class="c-title">Ch. ${c.number} — ${U.esc(S.chapterTitle(n, c.number))}</span>
        <span class="status ${read ? 'read' : 'unread'}">${read ? 'READ' : 'UNREAD'}</span>
      </a>`;
    }).join('');
  }

  function renderRelated(n) {
    const g = document.getElementById('relatedGrid');
    const related = S.getNovels().filter(x => x.id !== n.id && x.genres.some(r => n.genres.includes(r))).slice(0, 5);
    const fill = related.length ? related : S.getNovels().filter(x => x.id !== n.id).slice(0, 5);
    g.innerHTML = fill.map(U.card).join('');
    g.querySelectorAll('.card-fav').forEach(b => b.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      const on = window.SectFav.toggle(b.dataset.id);
      window.SectToast(on ? 'Added to favorites' : 'Removed from favorites');
    }));
  }

  function bindFavs() {
    const b = document.querySelector('[data-fav]');
    if (!b) return;
    b.addEventListener('click', e => {
      e.preventDefault();
      const on = window.SectFav.toggle(b.dataset.fav);
      b.innerHTML = `<i class="fa-${on ? 's' : 'r'}-fa-star"></i>&nbsp; ${on ? 'Added to Favorites' : 'Add to Favorites'}`;
      window.SectToast(on ? 'Added to favorites' : 'Removed from favorites');
    });
  }
})();