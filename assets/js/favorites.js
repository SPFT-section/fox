/* SECTiN — favorites */
(function () {
  'use strict';
  const S = window.SECTiN, U = window.SectUI;

  document.addEventListener('DOMContentLoaded', function () {
    window.SectInitCommon();
    window.SectAuth.ready.then(function () {
      if (!window.SectAuth.current()) { location.href = 'login.html'; return; }
      window.SECTiN.ready.then(render);
    });
  });

  function render() {
    const favs = window.SectFav.all().map(id => S.novelById(id)).filter(Boolean);
    const grid = document.getElementById('favGrid');
    const empty = document.getElementById('favEmpty');
    const count = document.getElementById('favCount');
    count.textContent = favs.length + ' saved ' + (favs.length === 1 ? 'title' : 'titles');

    if (!favs.length) { grid.innerHTML = ''; empty.style.display = ''; return; }
    empty.style.display = 'none';
    grid.innerHTML = favs.map(U.cardFav).join('');
    grid.querySelectorAll('[data-del]').forEach(x => x.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      const id = x.dataset.del;
      window.SectFav.toggle(id);
      window.SectToast('Removed from favorites');
      render();
    }));
    // star icons should show filled (these are already favorites)
    grid.querySelectorAll('.card-fav').forEach(b => {
      if (b) b.remove();
    });
  }
})();