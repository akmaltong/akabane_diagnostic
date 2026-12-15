// Вход администратора (Supabase Auth). Сессия хранится на устройстве, вводить пароль нужно один раз.
(function () {
  function overlay(sb, opts, resolve) {
    const o = document.createElement('div');
    o.id = 'akabane-login';
    o.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#0b0b12;color:#eeeef6;display:flex;align-items:center;justify-content:center;padding:20px;font-family:system-ui,Segoe UI,Arial,sans-serif';
    o.innerHTML = `<form style="width:100%;max-width:360px;background:#141421;border:1px solid #2a2a40;border-radius:18px;padding:22px">
      <div style="letter-spacing:.18em;color:#d8b35d;font-weight:900;font-size:13px">AKMAL TONG</div>
      <h2 style="margin:10px 0 4px;font-size:22px">Вход</h2>
      <div style="color:#9898b8;font-size:14px;margin-bottom:14px">${opts.why || 'Данные пациентов открываются только после входа.'}</div>
      <input name="email" type="email" autocomplete="username" placeholder="Email" required style="width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid #2a2a40;background:#0f0f18;color:#eeeef6;font-size:16px;margin-bottom:10px">
      <input name="password" type="password" autocomplete="current-password" placeholder="Пароль" required style="width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid #2a2a40;background:#0f0f18;color:#eeeef6;font-size:16px;margin-bottom:12px">
      <div data-err style="color:#e05252;font-size:14px;min-height:18px;margin-bottom:8px"></div>
      <button type="submit" style="width:100%;padding:13px;border:0;border-radius:10px;background:#7c6af7;color:#fff;font-weight:800;font-size:16px">Войти</button>
      ${opts.allowSkip ? '<button type="button" data-skip style="width:100%;margin-top:10px;padding:12px;border:0;border-radius:10px;background:#232337;color:#eeeef6;font-weight:700;font-size:15px">Работать без облака</button>' : ''}
    </form>`;
    const f = o.querySelector('form'), errBox = o.querySelector('[data-err]');
    f.onsubmit = async e => {
      e.preventDefault();
      errBox.textContent = 'Вхожу…';
      const { data, error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
      if (error) { errBox.textContent = /invalid/i.test(error.message) ? 'Неверный email или пароль' : error.message; return; }
      o.remove(); resolve(data.session);
    };
    const skip = o.querySelector('[data-skip]');
    if (skip) skip.onclick = () => { o.remove(); resolve(null); };
    (document.body || document.documentElement).appendChild(o);
  }
  window.akabaneAuth = async function (sb, opts = {}) {
    if (!sb) return null;
    try {
      const { data } = await sb.auth.getSession();
      if (data && data.session) return data.session;
    } catch (_) {}
    if (!document.body) await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true }));
    return new Promise(resolve => overlay(sb, opts, resolve));
  };
  window.akabaneSignOut = async function (sb) {
    try { await sb.auth.signOut(); } catch (_) {}
    location.reload();
  };
})();
