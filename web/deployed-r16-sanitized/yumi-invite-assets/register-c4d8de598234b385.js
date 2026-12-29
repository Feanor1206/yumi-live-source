'use strict';

(() => {
  const form = document.querySelector('#invite-register');
  const fields = document.querySelector('#invite-fields');
  const button = document.querySelector('#invite-submit');
  const status = document.querySelector('#invite-status');
  if (!(form && fields && button && status)) return;
  const vi = document.documentElement.lang === 'vi';
  const text = vi ? {
    idle: 'Tạo tài khoản', pending: 'Đang tạo tài khoản…',
    invalid: 'Kiểm tra lại thông tin. Mật khẩu cần ít nhất 12 ký tự.',
    invitation: 'Mã mời đã hết hạn hoặc không khớp email.',
    used: 'Không thể dùng mã mời này. Nếu đã có tài khoản, hãy đăng nhập.',
    limited: 'Bạn thử nhiều lần rồi. Chờ một chút rồi thử lại nhé.',
    fail: 'Yumi chưa tạo được tài khoản. Thử lại sau nhé.',
  } : {
    idle: 'Create account', pending: 'Creating account…',
    invalid: 'Check your details. The password needs at least 12 characters.',
    invitation: 'The invitation has expired or does not match this email.',
    used: 'This invitation cannot be used. If you already have an account, sign in.',
    limited: 'Too many attempts. Wait a moment, then try again.',
    fail: 'Yumi could not create the account. Try again shortly.',
  };
  const messages = {400: text.invalid, 403: text.invitation, 409: text.used, 422: text.invalid, 429: text.limited};
  let busy = false;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || !form.reportValidity()) return;
    const fd = new FormData(form);
    const get = (key) => String(fd.get(key) || '');
    let timezone = 'Asia/Ho_Chi_Minh';
    try {
      timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || timezone;
    } catch {}
    const data = {
      email: get('email').trim(), display_name: get('name').trim(),
      password: get('password'), invite_code: get('invite').trim(),
      ui_lang: vi ? 'vi' : 'en', timezone,
    };
    busy = true;
    button.disabled = true;
    button.textContent = text.pending;
    status.textContent = '';
    form.setAttribute('aria-busy', 'true');
    try {
      const response = await fetch('/api/identity/v1/auth/register', {
        method: 'POST', mode: 'same-origin', credentials: 'same-origin',
        cache: 'no-store', redirect: 'error',
        headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data),
      });
      if (response.status === 201) {
        form.reset();
        window.location.assign(vi ? '/vi/onboarding' : '/en/onboarding');
        return;
      }
      status.textContent = messages[response.status] || text.fail;
    } catch {
      status.textContent = text.fail;
    } finally {
      data.password = '';
      data.invite_code = '';
      form.removeAttribute('aria-busy');
      button.textContent = text.idle;
      button.disabled = false;
      busy = false;
    }
  });
  fields.disabled = false;
})();