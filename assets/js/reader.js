/* SECTiN — reader */
(function () {
  'use strict';
  const S = window.SECTiN, U = window.SectUI;

  let novel = null, chapter = 1;

  document.addEventListener('DOMContentLoaded', function () {
    window.SectInitCommon(true);
    const q = new URLSearchParams(location.search);
    const id = q.get('id');
    if (!id) { window.location.href = 'library.html'; return; }
    window.SECTiN.getNovel(id).then(function (n) {
      if (!n) { window.location.href = 'library.html'; return; }
      novel = n;
      chapter = Math.min(parseInt(q.get('c') || '1', 10) || 1, novel.chapters || 1);

      render();
      applyFont();

      const sel = document.getElementById('chapterSelect');
      const chapters = S.novelChapters(novel);
      sel.innerHTML = chapters.map(c =>
        `<option value="${c.number}" ${c.number === chapter ? 'selected' : ''}>Ch. ${c.number} — ${U.esc(S.chapterTitle(novel, c.number))}</option>`).join('');
      sel.addEventListener('change', () => { chapter = +sel.value; location.hash = ''; render(); });

      document.getElementById('prevBtn').addEventListener('click', e => { e.preventDefault(); go(chapter - 1); });
      document.getElementById('nextBtn').addEventListener('click', e => { e.preventDefault(); go(chapter + 1); });
      document.getElementById('backToNovel').href = 'novel-detail.html?id=' + novel.id;
      document.getElementById('fontSel').addEventListener('change', e => {
        window.SectSettings.set('font', e.target.value); applyFont();
      });

      if (window.SectSettings.get().autoscroll) enableAutoScroll();
    });
  });

  function render() {
    document.querySelectorAll('#readerTop, #readerBody').forEach(el => el.innerHTML = '');
    const title = `Ch. ${chapter} — ${S.chapterTitle(novel, chapter)}`;
    document.getElementById('readerTop').innerHTML =
      `<div class="lbl">SECTiN · MACHINE TRANSLATION</div>
       <h1>${U.esc(novel.title)}</h1><h2>${U.esc(title)}</h2>`;
    const paras = S.chapterBody(novel, chapter);
    document.getElementById('readerBody').innerHTML = paras.length ? U.renderBody(paras.join('\n\n'))
      : '<p style="color:var(--text-muted)">This chapter has no content yet.</p>';
    const total = Math.max(novel.chapters || 1, 1);
    document.getElementById('progressFill').style.width = (chapter / total * 100).toFixed(1) + '%';
    document.getElementById('pageInfo').textContent = `Ch. ${chapter} / ${total}`;
    document.getElementById('nextBtn').style.pointerEvents = chapter >= total ? 'none' : '';
    document.getElementById('nextBtn').style.opacity = chapter >= total ? 0.4 : 1;

    window.SectProg.set(novel.id, chapter, total);
    history.replaceState(null, '', `reader.html?id=${novel.id}&c=${chapter}`);

    // sync select
    const sel = document.getElementById('chapterSelect');
    if (sel) sel.value = chapter;
    if (window.scrollTo) window.scrollTo(0, 0);
  }

  function go(c) {
    if (c < 1) c = 1;
    if (c > novel.chapters) c = novel.chapters;
    chapter = c; render();
  }

  function applyFont() {
    const f = window.SectSettings.get().font;
    const sizes = { Small: '15px', Regular: '17px', Large: '20px' };
    document.getElementById('readerBody').style.fontSize = sizes[f] || '17px';
    const fs = document.getElementById('fontSel');
    if (fs) fs.value = f;
  }

  function enableAutoScroll() {
    // lightweight auto-scroll using passive scroll
    window.addEventListener('scroll', function () {
      const d = document.documentElement;
      if (d.scrollTop + d.clientHeight >= document.body.offsetHeight - 40) go(chapter + 1);
    });
  }
})();