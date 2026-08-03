/* SECTiN — history */
(function () {
  'use strict';
  const S = window.SECTiN, U = window.SectUI;
  const PER = 10;
  let filter = 'all', page = 1;

  document.addEventListener('DOMContentLoaded', function () {
    window.SectInitCommon();
    window.SectAuth.ready.then(function () {
      if (!window.SectAuth.current()) { location.href = 'login.html'; return; }
      window.SECTiN.ready.then(function () {
        bind();
        render();
      });
    });
  });

  function bind() {
    document.querySelectorAll('#histFilters .genre').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      document.querySelectorAll('#histFilters .genre').forEach(x => x.classList.remove('active'));
      a.classList.add('active');
      filter = a.dataset.f; page = 1; render();
    }));
  }

  function render() {
    const hist = window.SectProg.list().filter(h => filter === 'all' || h.status === filter);
    document.getElementById('histCount').textContent = hist.length + ' entries';
    const list = document.getElementById('histList');
    const empty = document.getElementById('histEmpty');
    const pager = document.getElementById('histPager');
    const max = Math.max(1, Math.ceil(hist.length / PER));
    page = Math.min(page, max);

    if (!hist.length) { list.innerHTML = ''; empty.style.display = ''; pager.innerHTML = ''; return; }
    empty.style.display = 'none';
    list.innerHTML = hist.slice((page - 1) * PER, page * PER).map((h, i) => {
      const n = S.novelById(h.novelId);
      if (!n) return '';
      const cls = { Reading: 'reading', Completed: 'completed', Paused: 'paused' }[h.status] || '';
      return `<a class="history-item" href="reader.html?id=${n.id}&c=${h.chapter}">
        <span class="c-idx" style="color:var(--text-muted);font-size:14px;font-weight:800;">${(page - 1) * PER + i + 1}</span>
        ${U.cover(n, 'h-cov')}
        <div class="h-info">
          <h3>${U.esc(n.title)}</h3>
          <p>Last read: Ch. ${h.chapter} — ${U.esc(S.chapterTitle(n, h.chapter))}</p>
        </div>
        <div class="h-progress">Ch. ${h.chapter} / ${h.total}</div>
        <span class="h-status ${cls}">${h.status.toUpperCase()}</span>
      </a>`;
    }).join('');
    pager.innerHTML = pagerHtml(max);
    pager.querySelectorAll('.page[data-p]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      const np = parseInt(a.dataset.p, 10);
      if (np >= 1 && np <= max) { page = np; render(); }
    }));
  }

  function pagerHtml(max) {
    if (max <= 1) return '';
    let h = `<a href="#" class="page" data-p="${page - 1}" ${page === 1 ? 'style="pointer-events:none;opacity:.4"' : ''}><i class="fa-solid fa-chevron-left"></i></a>`;
    for (let i = 1; i <= max; i++) h += `<a href="#" class="page ${i === page ? 'active' : ''}" data-p="${i}">${i}</a>`;
    h += `<a href="#" class="page" data-p="${page + 1}" ${page === max ? 'style="pointer-events:none;opacity:.4"' : ''}><i class="fa-solid fa-chevron-right"></i></a>`;
    return h;
  }
})();