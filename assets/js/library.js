/* SECTiN — library: search + filter + sort + pagination */
(function () {
  'use strict';
  const S = window.SECTiN, U = window.SectUI;
  const PER = 8;
  let q = '', genre = '', sort = 'updated', page = 1;

  document.addEventListener('DOMContentLoaded', function () {
    window.SectInitCommon();

    const qs = new URLSearchParams(location.search);
    genre = qs.get('genre') || '';
    const gg = document.getElementById('libGenre');
    gg.innerHTML = '<option value="">All Genres</option>' +
      S.GENRES.map(g => `<option ${g === genre ? 'selected' : ''}>${U.esc(g)}</option>`).join('');

    document.getElementById('libSearch').addEventListener('input', e => { q = e.target.value.toLowerCase(); page = 1; render(); });
    gg.addEventListener('change', e => { genre = e.target.value; page = 1; render(); });
    document.getElementById('libSort').addEventListener('change', e => { sort = e.target.value; page = 1; render(); });
    if (genre) document.getElementById('libSearch').value = q;

    window.SECTiN.ready.then(render);
  });

  function filtered() {
    let list = S.getNovels().filter(n =>
      (!genre || n.genres.includes(genre)) &&
      (!q || (n.title + ' ' + n.author + ' ' + n.genres.join(' ')).toLowerCase().includes(q)));
    const az = (a, b) => a.title.localeCompare(b.title);
    switch (sort) {
      case 'updated': list.sort((a, b) => a.updated - b.updated); break;
      case 'rating': list.sort((a, b) => b.rating - a.rating || az(a, b)); break;
      case 'views': list.sort((a, b) => b.views - a.views); break;
      case 'az': list.sort(az); break;
    }
    return list;
  }

  function render() {
    const list = filtered();
    document.getElementById('libCount').textContent = list.length + ' titles';
    const grid = document.getElementById('libGrid');
    const empty = document.getElementById('libEmpty');
    const max = Math.max(1, Math.ceil(list.length / PER));
    page = Math.min(page, max);

    if (!list.length) { grid.innerHTML = ''; empty.style.display = ''; }
    else {
      empty.style.display = 'none';
      grid.innerHTML = list.slice((page - 1) * PER, page * PER).map(U.card).join('');
      grid.querySelectorAll('.card-fav').forEach(b => b.addEventListener('click', e => {
        e.preventDefault(); e.stopPropagation();
        const on = window.SectFav.toggle(b.dataset.id);
        window.SectToast(on ? 'Added to favorites' : 'Removed from favorites');
      }));
    }
    renderPager(max);
  }

  function renderPager(max) {
    const p = document.getElementById('libPager');
    if (max <= 1) { p.innerHTML = ''; return; }
    let html = `<a href="#" class="page ${page === 1 ? '' : ''}" data-p="${page - 1}" ${page === 1 ? 'style="pointer-events:none;opacity:.4"' : ''}><i class="fa-solid fa-chevron-left"></i></a>`;
    for (let i = 1; i <= max; i++)
      html += `<a href="#" class="page ${i === page ? 'active' : ''}" data-p="${i}">${i}</a>`;
    html += `<a href="#" class="page" data-p="${page + 1}" ${page === max ? 'style="pointer-events:none;opacity:.4"' : ''}><i class="fa-solid fa-chevron-right"></i></a>`;
    p.innerHTML = html;
    p.querySelectorAll('.page[data-p]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      const np = parseInt(a.dataset.p, 10);
      if (np >= 1 && np <= max) { page = np; render(); }
    }));
  }
})();