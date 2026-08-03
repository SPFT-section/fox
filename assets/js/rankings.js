/* SECTiN — rankings */
(function () {
  'use strict';
  const S = window.SECTiN, U = window.SectUI;

  document.addEventListener('DOMContentLoaded', function () {
    window.SectInitCommon();
    const list = document.getElementById('rankList');
    const tabs = document.querySelectorAll('#rankTabs .tab');

    function render(tab) {
      const mult = { daily: 1, weekly: 7, monthly: 30, alltime: 200 }[tab] || 1;
      const ranked = S.getNovels().slice().sort((a, b) => (b.tickets * rand(b.id) * mult) - (a.tickets * rand(a.id) * mult));
      list.innerHTML = ranked.map((n, i) => `
        <div class="rank-item ${i < 3 ? 'top' : ''}">
          <span class="r-num">#${i + 1}</span>
          <div>
            <a href="novel-detail.html?id=${n.id}" class="r-cov-wrap">${U.cover(n, 'r-cov')}</a><a href="novel-detail.html?id=${n.id}"><span class="r-title">${U.esc(n.title)}</span></a>
            <div class="r-genre">${n.genres.join(' · ')}</div>
          </div>
          <span class="r-tickets">${Math.round(n.tickets * (1 + (i % 5) * 0.12)).toLocaleString()}</span>
        </div>`).join('');
    }

    function rand(id) { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 100) / 100; }

    tabs.forEach(t => t.addEventListener('click', e => {
      e.preventDefault();
      tabs.forEach(x => x.classList.remove('active'));
      t.classList.add('active');
      render(t.dataset.tab);
    }));
    window.SECTiN.ready.then(function () { render('daily'); });
  });
})();