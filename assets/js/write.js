/* Fox — write / manage novels */
(function () {
  'use strict';
  const S = window.Fox, U = window.SectUI;

  let currentId = null;       // novel being edited
  let editingChapter = null;  // {number,title,body} being edited, null = new chapter

  document.addEventListener('DOMContentLoaded', function () {
    window.SectInitCommon();
    window.SectAuth.ready.then(function () {
      if (!window.SectAuth.current()) { location.href = 'login.html'; return; }
      renderGenreChips();
      bind();
      loadList();
    });
  });

  function bind() {
    document.getElementById('newNovelBtn').addEventListener('click', openNew);
    document.getElementById('backToList').addEventListener('click', e => { e.preventDefault(); showView('list'); });
    document.getElementById('saveNovelBtn').addEventListener('click', saveNovel);
    document.getElementById('addChapterBtn').addEventListener('click', function () { openChapter(); });
    document.getElementById('saveChapterBtn').addEventListener('click', saveChapter);
    document.getElementById('cancelChapterBtn').addEventListener('click', closeChapter);
    document.getElementById('insImgBtn').addEventListener('click', () => document.getElementById('insImgFile').click());
    document.getElementById('insImgFile').addEventListener('change', onImagePick);
    document.getElementById('previewToggle').addEventListener('click', togglePreview);
    document.getElementById('fChBody').addEventListener('input', renderLivePreview);
    document.getElementById('fGenres').addEventListener('click', e => {
      const b = e.target.closest('.genre');
      if (b) b.classList.toggle('active');
    });
    document.getElementById('fCoverFile').addEventListener('change', onCoverPick);
    document.getElementById('coverRemove').addEventListener('click', clearCover);
  }

  function renderGenreChips(selected) {
    const wrap = document.getElementById('fGenres');
    const sel = selected || [];
    wrap.innerHTML = S.GENRES.map(g =>
      `<span class="genre ${sel.includes(g) ? 'active' : ''}" data-genre="${U.esc(g)}">${U.esc(g)}</span>`).join('');
  }

  function selectedGenres() {
    return Array.prototype.map.call(document.querySelectorAll('#fGenres .genre.active'), b => b.dataset.genre);
  }

  function fieldVal(id) { const el = document.getElementById(id); return el && el.value != null ? el.value.trim() : ''; }
  function setField(id, v) { const el = document.getElementById(id); if (el) el.value = v == null ? '' : v; }

  /* ---------- views ---------- */
  function showView(v) {
    document.getElementById('writerHome').style.display = v === 'list' ? '' : 'none';
    document.getElementById('editorView').style.display = v === 'editor' ? '' : 'none';
    if (v === 'list') loadList();
  }

  /* ---------- list ---------- */
  function loadList() {
    S.myNovels().then(function (d) {
      const grid = document.getElementById('myNovelGrid');
      const empty = document.getElementById('myNovelEmpty');
      const items = d && d.ok && d.novels ? d.novels : [];
      if (!items.length) { grid.innerHTML = ''; empty.style.display = ''; return; }
      empty.style.display = 'none';
      grid.innerHTML = items.map(n => `
        <div class="novel-card" style="gap:12px;">
          <a href="novel-detail.html?id=${encodeURIComponent(n.id)}">${U.cover(n)}</a>
          <h3>${U.esc(n.title)}</h3>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <span class="genre-tag">${n.chapters} ch</span>
            <span class="genre-tag" style="border-color:${n.status === 'published' ? 'var(--brd-hover)' : 'var(--brd)'};">${n.status.toUpperCase()}</span>
          </div>
          <div class="n-meta"><span>${U.esc(n.genres[0] || '—')}</span><span>${U.esc(n.status)}</span></div>
          <div class="sg-actions">
            <button class="btn btn-sm" data-edit="${encodeURIComponent(n.id)}">Edit</button>
            <button class="btn btn-sm" data-toggle="${encodeURIComponent(n.id)}">${n.status === 'published' ? 'Unpublish' : 'Publish'}</button>
            <button class="btn btn-sm danger" data-del="${encodeURIComponent(n.id)}">Delete</button>
          </div>
        </div>`).join('');
      grid.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openEditor(b.dataset.edit)));
      grid.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', () => togglePublish(b.dataset.toggle)));
      grid.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => delNovel(b.dataset.del)));
    });
  }

  function togglePublish(id) {
    S.getNovel(id).then(function (n) {
      const next = n && n.status === 'published' ? 'draft' : 'published';
      return apiPutNovel(id, { status: next });
    }).then(function () { window.SectToast('Visibility updated.'); loadList(); });
  }

  function delNovel(id) {
    if (!confirm('Delete this novel and all its chapters?')) return;
    window.SectApi('/api/novels/' + encodeURIComponent(id), undefined, 'DELETE').then(function () {
      window.SectToast('Novel deleted.'); loadList();
    });
  }

  /* ---------- create / edit novel ---------- */
  function openNew() {
    currentId = null;
    document.getElementById('editorTitle').textContent = 'New Novel';
    setField('fTitle', ''); setField('fJp', ''); setField('fTags', '');
    setField('fDesc', ''); setField('fCover', ''); setField('fStatus', 'draft');
    renderGenreChips();
    updateCover();
    closeChapter();
    renderChapters([]);
    showView('editor');
  }

  function openEditor(id) {
    S.getNovel(id).then(function (n) {
      if (!n) { window.SectToast('Could not load that novel.'); return; }
      currentId = n.id;
      document.getElementById('editorTitle').textContent = 'Editing — ' + n.title;
      setField('fTitle', n.title); setField('fJp', n.jp); setField('fTags', n.tags.join(', '));
      setField('fDesc', n.desc); setField('fCover', n.cover); setField('fStatus', n.status || 'draft');
      renderGenreChips(n.genres);
      renderChapters(n.chapters ? n.chapters.map(c => ({ number: c.number, title: c.title, body: c.body })) : []);
      closeChapterView();
      showView('editor');
    });
  }

  function saveNovel() {
    const body = {
      title: fieldVal('fTitle'),
      jp: fieldVal('fJp'),
      genres: selectedGenres(),
      tags: fieldVal('fTags').split(',').map(t => t.trim()).filter(Boolean),
      desc: fieldVal('fDesc'),
      cover: fieldVal('fCover'),
      status: fieldVal('fStatus'),
    };
    if (!body.title) { window.SectToast('Title is required.'); return; }
    const url = currentId ? '/api/novels/' + encodeURIComponent(currentId) : '/api/novels';
    window.SectApi(url, body).then(function (d) {
      if (d && d.ok) { window.SectToast('Novel saved.'); if (!currentId && d.novel) currentId = d.novel.id; loadList(); }
      else window.SectToast((d && d.error) || 'Could not save novel.');
    });
  }

  /* ---------- chapters ---------- */
  function renderChapters(chapters) {
    const list = document.getElementById('chapterList');
    const empty = document.getElementById('chapterEmpty');
    if (!chapters.length) { list.innerHTML = ''; empty.style.display = ''; return; }
    empty.style.display = 'none';
    list.innerHTML = chapters.map(c => `
      <div class="chapter" style="grid-template-columns:1fr auto auto auto;gap:14px;">
        <span class="c-title">Ch. ${c.number} — ${U.esc(c.title || 'Untitled')}</span>
        <button class="btn btn-sm" data-ech="${c.number}">Edit</button>
        <a class="btn btn-sm" href="reader.html?id=${encodeURIComponent(currentId)}&c=${c.number}" target="_blank">Read</a>
        <button class="btn btn-sm danger" data-dch="${c.number}">Del</button>
      </div>`).join('');
    list.querySelectorAll('[data-ech]').forEach(b => b.addEventListener('click', () => {
      const c = chapters.find(x => x.number === +b.dataset.ech);
      openChapter(c);
    }));
    list.querySelectorAll('[data-dch]').forEach(b => b.addEventListener('click', () => delChapter(+b.dataset.dch)));
  }

  function openChapter(c) {
    editingChapter = c ? { number: c.number } : null;
    setField('fChTitle', c ? (c.title || '') : '');
    setField('fChBody', c ? (c.body || '') : '');
    document.getElementById('chapterEditorHead').textContent = c ? 'Editing Chapter ' + c.number : 'New Chapter';
    document.getElementById('chapterEditor').style.display = '';
    document.getElementById('addChapterBtn').style.display = 'none';
    var blank = document.getElementById('wsBlank'); if (blank) blank.style.display = 'none';
  }

  function closeChapterView() {
    editingChapter = null;
    document.getElementById('chapterEditor').style.display = 'none';
    const ab = document.getElementById('addChapterBtn'); if (ab) ab.style.display = '';
  }

  function closeChapter() {
    closeChapterView();
    var blank = document.getElementById('wsBlank'); if (blank) blank.style.display = '';
  }

  function saveChapter() {
    if (!currentId) return;
    const body = { title: fieldVal('fChTitle'), body: document.getElementById('fChBody').value };
    const base = '/api/novels/' + encodeURIComponent(currentId) + '/chapters';
    const url = editingChapter ? base + '/' + editingChapter.number : base;
    window.SectApi(url, body).then(function (d) {
      if (d && d.ok) { window.SectToast('Chapter saved.'); closeChapterView(); reloadChapters(); }
      else window.SectToast((d && d.error) || 'Could not save chapter.');
    });
  }

  function delChapter(num) {
    if (!confirm('Delete this chapter?')) return;
    window.SectApi('/api/novels/' + encodeURIComponent(currentId) + '/chapters/' + num, undefined, 'DELETE').then(function (d) {
      if (d && d.ok) { window.SectToast('Chapter deleted.'); reloadChapters(); }
    });
  }

  function reloadChapters() {
    S.getNovel(currentId).then(function (n) {
      if (n) renderChapters(n.chapters ? n.chapters.map(c => ({ number: c.number, title: c.title, body: c.body })) : []);
    });
  }

  function updateCover() {
    const url = fieldVal('fCover');
    const box = document.getElementById('coverPreview');
    const img = document.getElementById('coverPreviewImg');
    if (!url) { box.style.display = 'none'; img.removeAttribute('src'); return; }
    img.src = url;
    box.style.display = '';
  }

  function clearCover() {
    const input = document.getElementById('fCoverFile');
    if (input) input.value = '';
    setField('fCover', '');
    updateCover();
  }

  function onCoverPick() {
    const input = document.getElementById('fCoverFile');
    if (!input.files || !input.files[0]) return;
    window.SectUploadFile(input.files[0]).then(function (d) {
      if (d && d.ok) {
        setField('fCover', d.url);
        updateCover();
        window.SectToast('Cover image set.');
      } else {
        window.SectToast((d && d.error) || 'Upload failed.');
      }
    }).catch(function () { window.SectToast('Upload failed.'); })
      .then(function () { if (input) input.value = ''; });
  }

  window.apiPutNovel = function (id, body) { return window.SectApi('/api/novels/' + encodeURIComponent(id), body); };

  /* ---------- image insert + live preview ---------- */
  function insertAtCursor(tx, text) {
    const before = tx.value.slice(0, tx.selectionStart);
    const after = tx.value.slice(tx.selectionEnd);
    const pre = before === '' ? '' : (/[\n][\n]$/.test(before) ? '' : '\n\n');
    const post = after === '' ? '' : (/^[\n]/.test(after) ? '' : '\n\n');
    const pos = before.length + pre.length + text.length;
    tx.value = before + pre + text + post + after;
    tx.focus(); tx.setSelectionRange(pos, pos);
    tx.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function onImagePick() {
    const input = document.getElementById('insImgFile');
    if (!input.files || !input.files[0]) return;
    const btn = document.getElementById('insImgBtn');
    if (btn) btn.disabled = true;
    window.SectUploadFile(input.files[0]).then(function (d) {
      if (d && d.ok) {
        const tx = document.getElementById('fChBody');
        insertImageMarker(tx, d.url);
        window.SectToast('Image inserted.');
        renderLivePreview();
      } else {
        window.SectToast((d && d.error) || 'Upload failed.');
      }
    }).catch(function () { window.SectToast('Upload failed.'); })
      .then(function () { if (btn) btn.disabled = false; input.value = ''; });
  }

  function insertImageMarker(tx, url, alt) {
    alt = alt || (tx.value && tx.value.split(/\s/).slice(0, 6).join(' ') || 'image');
    insertAtCursor(tx, '![' + alt + '](' + url + ')');
  }

  function renderLivePreview() {
    const wrap = document.getElementById('fChPreview');
    if (!wrap) return;
    const body = document.getElementById('fChBody').value;
    wrap.innerHTML = U.renderBody(body);
  }

  function togglePreview() {
    const wrap = document.getElementById('fChPreview');
    const on = wrap.style.display !== 'none';
    wrap.style.display = on ? 'none' : '';
    if (!on) renderLivePreview();
    const btn = document.getElementById('previewToggle');
    if (btn) btn.classList.toggle('active', !on);
  }
})();