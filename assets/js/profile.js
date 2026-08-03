/* SECTiN — profile */
(function () {
  'use strict';
  const S = window.SECTiN, U = window.SectUI;

  document.addEventListener('DOMContentLoaded', function () {
    window.SectInitCommon();
    window.SectAuth.ready.then(function () {
      const me = window.SectAuth.current();
      if (!me) { location.href = 'login.html'; return; }
      window.SECTiN.ready.then(function () { render(me); });
    });
  });

  function render(me) {
    document.getElementById('pName').textContent = me.display || me.username;
    document.getElementById('pHandle').textContent = '@' + me.username;
    if (me.bio) document.getElementById('pBio').textContent = me.bio;

    const stats = window.SectProg.stats();
    document.getElementById('statNovels').textContent = stats.novels;
    document.getElementById('statChapters').textContent = stats.chapters.toLocaleString();
    document.getElementById('statTickets').textContent = window.SectTickets.myTotal().toLocaleString();

    const grid = document.getElementById('recentGrid');
    const empty = document.getElementById('recentEmpty');
    const hist = window.SectProg.list().slice(0, 5);
    if (!hist.length) { grid.style.display = 'none'; empty.style.display = ''; return; }
    const cards = hist.map(h => {
      const n = S.novelById(h.novelId);
      if (!n) return '';
      return `<a href="novel-detail.html?id=${n.id}" class="novel-card">
        ${U.cover(n)}
        <h3>${U.esc(n.title)}</h3><span class="genre-tag">${U.esc(n.genres[0])}</span>
        <div class="n-meta"><span>${h.status}</span><span class="time">${h.chapter}/${h.total}</span></div>
      </a>`;
    }).join('');
    grid.innerHTML = cards;
  }
})();