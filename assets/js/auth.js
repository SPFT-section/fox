/* SECTiN — login / signup (backend) */
(function () {
  'use strict';
  window.SectInitCommon();

  const q = s => document.querySelector(s);
  let mode = 'login';

  window.SectAuth.ready.then(function () {
    if (window.SectAuth.current()) { location.href = 'profile.html'; return; }
    bind();
  });

  function bind() {
    const setMode = m => {
      mode = m;
      q('#authTitle').textContent = m === 'login' ? 'Welcome Back' : 'Create Account';
      q('#authSub').textContent = m === 'login' ? 'Log in to continue your reading.' : 'Join SECTiN to keep your library synced.';
      q('#submitBtn').textContent = m === 'login' ? 'Log In' : 'Create Account';
      q('#nameField').style.display = m === 'signup' ? '' : 'none';
      q('#helperRow').style.display = m === 'login' ? '' : 'none';
      q('#signupHint').innerHTML = m === 'login'
        ? 'Don\'t have an account? <a href="#" id="signupLink">Sign up</a>'
        : 'Already a member? <a href="#" id="signupLink">Log in</a>';
      q('#goLogin').style.borderColor = m === 'login' ? '#fff' : '#2a2a2a';
      q('#goSignup').style.borderColor = m === 'signup' ? '#fff' : '#2a2a2a';
      const sl = document.getElementById('signupLink');
      if (sl) sl.addEventListener('click', e => { e.preventDefault(); setMode(m === 'login' ? 'signup' : 'login'); });
    };

    q('#goLogin').addEventListener('click', e => { e.preventDefault(); setMode('login'); });
    q('#goSignup').addEventListener('click', e => { e.preventDefault(); setMode('signup'); });
    setMode('login');
    const su = document.getElementById('signupLink');
    if (su) su.addEventListener('click', e => { e.preventDefault(); setMode('signup'); });

    q('#authForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const email = q('#email').value.trim();
      const pw = q('#password').value;
      const btn = q('#submitBtn');
      btn.disabled = true;
      btn.textContent = 'Please wait…';
      const finish = () => { btn.disabled = false; btn.textContent = mode === 'login' ? 'Log In' : 'Create Account'; };

      let p;
      if (mode === 'signup') {
        const nm = q('#aName').value.trim();
        if (!nm) { msg('Username is required.'); finish(); return; }
        p = window.SectAuth.signup(nm, email, pw);
      } else {
        p = window.SectAuth.login(email, pw);
      }
      p.then(function (res) {
        if (res && res.ok) {
          window.SectToast(mode === 'signup' ? 'Account created — welcome to SECTiN!' : 'Welcome back!');
          setTimeout(() => location.href = 'index.html', 700);
          return;
        }
        finish();
        msg((res && res.error) || 'Something went wrong.');
      }).catch(function () { finish(); msg('Network error — is the server running?'); });
    });
  }

  function msg(t) {
    const m = document.getElementById('authMsg');
    m.textContent = t;
    m.style.color = '#ff7b7b';
    setTimeout(() => { m.textContent = ''; }, 3000);
  }
})();