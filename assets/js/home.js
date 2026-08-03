/* Fox — homepage */
(function () {
  'use strict';
  const S = window.Fox, U = window.SectUI;

  window.SectInitCommon();

  window.Fox.ready.then(function () {
    const novels = S.getNovels();

    // genre bar
    const gb = document.getElementById('genresBar');
    if (gb) {
      let html = '<a href="library.html" class="genre active">All</a>';
      S.GENRES.slice(0, 8).forEach(g => { html += `<a href="library.html?genre=${encodeURIComponent(g)}" class="genre">${U.esc(g)}</a>`; });
      gb.innerHTML = html;
    }

    // featured
    const fw = document.getElementById('featuredWrap');
    if (fw) {
      if (!novels.length) {
        fw.innerHTML = `<div class="featured"><div class="featured-info"><h1>No novels yet</h1>
          <p class="desc">Be the first to publish a story. Head to the Write page and start your light novel.</p>
          <div class="actions"><a href="write.html" class="btn btn-solid">WRITE A NOVEL</a></div></div></div>`;
      } else {
        const n = novels[0];
        fw.innerHTML = `<div class="featured">
          <a href="novel-detail.html?id=${n.id}">${U.cover(n, 'cover')}</a>
          <div class="featured-info">
            <span class="badge">FEATURED</span>
            <h1>${U.esc(n.title)}</h1>
            <span class="genre-tag">${n.genres.join(' · ')}</span>
            <p class="desc">${U.esc(n.desc)}</p>
            <div class="meta"><i class="fa-solid fa-book-open"></i> ${n.chapters} Chapters &nbsp;·&nbsp; <i class="fa-regular fa-eye"></i> ${S.fmtNum(n.views)} Views &nbsp;·&nbsp; by ${U.esc(n.author)}</div>
            <div class="actions">
              <a href="reader.html?id=${n.id}&c=1" class="btn">START READING</a>
              <button class="btn" id="featFav"><i class="fa-${window.SectFav.has(n.id)?'s':'r'}-fa-star"></i>&nbsp; Favorite</button>
            </div>
          </div>
        </div>`;
        const f = document.getElementById('featFav');
        if (f) f.addEventListener('click', () => { const on = window.SectFav.toggle(n.id); f.innerHTML = `<i class="fa-${on?'s':'r'}-fa-star"></i>&nbsp; Favorite`; window.SectToast(on ? 'Added to favorites' : 'Removed from favorites'); });
      }
    }

    // recent updates grid
    const rg = document.getElementById('recentGrid');
    if (rg) {
      if (!novels.length) rg.innerHTML = `<p class="empty-inline" style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:40px 0;"><i class="fa-regular fa-folder-open"></i>&nbsp; No stories published yet.</p>`;
      else {
        const sorted = novels.slice().sort((a, b) => a.updated - b.updated).slice(0, 5);
        rg.innerHTML = sorted.map(U.card).join('');
        bindFavs(rg);
      }
    }

    // top spenders
    const sp = document.getElementById('spenders');
    if (sp) {
      const names = ['Elysium_99', 'VoidWalker', 'Lumen_Reader', 'ShadeMorrow', 'OmniReader'];
      const vals = [5240, 4890, 4310, 3750, 3120];
      sp.innerHTML = names.map((nm, i) =>
        `<div class="spender"><span class="rank ${i < 3 ? 'top' : ''}">#${i + 1}</span><span class="name">${nm}</span><span class="tickets"><i class="fa-solid fa-ticket"></i> ${vals[i].toLocaleString()} Tickets</span></div>`).join('');
    }
  });

  // ad block dismiss
  const da = document.getElementById('dismissAd');
  const an = document.getElementById('adnotice');
  if (da) da.addEventListener('click', e => { e.preventDefault(); an.style.display = 'none'; });

  function bindFavs(root) {
    root.querySelectorAll('.card-fav').forEach(b => b.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      const on = window.SectFav.toggle(b.dataset.id);
      window.SectToast(on ? 'Added to favorites' : 'Removed from favorites');
    }));
  }
})();