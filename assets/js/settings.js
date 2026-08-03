/* SECTiN — settings */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    window.SectInitCommon();
    window.SectAuth.ready.then(function () {
      const me = window.SectAuth.current();
      if (!me) { location.href = 'login.html'; return; }
      renderSettings(me);
    });
  });

  function renderSettings(me) {
    const S = window.SectSettings.get();
    document.getElementById('accEmail').textContent = me.email;
    document.getElementById('accUser').textContent = '@' + me.username;

    // toggles
    document.querySelectorAll('.sg-item[data-toggle]').forEach(row => {
      const key = row.dataset.toggle;
      const tg = row.querySelector('.toggle');
      if (key === 'theme') tg.classList.toggle('on', (S.theme || 'dark') === 'dark');
      else if (S[key]) tg.classList.toggle('on', !!S[key]);
      tg.addEventListener('click', () => {
        if (key === 'theme') {
          const next = tg.classList.contains('on') ? 'light' : 'dark';
          tg.classList.toggle('on');
          window.SectSettings.set('theme', next);
          window.SectToast((next === 'dark' ? 'Dark' : 'Light') + ' mode — saved');
          return;
        }
        tg.classList.toggle('on');
        window.SectSettings.set(key, tg.classList.contains('on'));
        window.SectToast((tg.classList.contains('on') ? 'Enabled' : 'Disabled') + ' — saved');
      });
    });

    // font
    const fs = document.getElementById('fontSel');
    fs.value = window.SectSettings.get().font || 'Regular';
    fs.addEventListener('change', () => { window.SectSettings.set('font', fs.value); window.SectToast('Font size saved'); });

    // delete account
    const del = document.getElementById('deleteAccount');
    del.addEventListener('click', async () => {
      if (confirm('Delete your account and all local data?')) {
        try { await window.SectDeleteAccount(); } catch (e) { /* ignore */ }
        ['section_users', 'section_session', 'section_favorites', 'section_progress', 'section_settings', 'section_upvotes'].forEach(k => localStorage.removeItem(k));
        location.href = 'index.html';
      }
    });
  }
})();