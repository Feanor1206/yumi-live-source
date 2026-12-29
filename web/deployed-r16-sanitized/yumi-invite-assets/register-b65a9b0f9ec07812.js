'use strict';

(() => {
  const form = document.querySelector('#invite-register');
  const fields = form?.querySelector('#invite-fields');
  const button = form?.querySelector('#invite-submit');
  const status = form?.querySelector('#invite-status');
  if (!(form && fields && button && status)) return;
  const vi = document.documentElement.lang === 'vi';
  const text = vi ? {
    idle: 'Tạo tài khoản', pending: 'Đang tạo tài khoản.',
    name: 'Tên hiển thị cần từ 1 đến 40 ký tự.',
    password: 'Mật khẩu cần từ 12 đến 128 ký tự.',
    invite: 'Nhập mã mời đã được gửi cho bạn.',
    invalid: 'Kiểm tra lại email, tên hiển thị và mật khẩu.',
    invitation: 'Mã mời không hợp lệ. Hãy dùng đúng email trong lời mời hoặc xin mã mới nếu mã đã hết hạn.',
    used: 'Email này đã có tài khoản. Hãy chọn Đăng nhập.',
    limited: 'Bạn đã thử quá nhiều lần. Hãy đợi một lúc rồi thử lại.',
    fail: 'Yumi chưa xác nhận được tài khoản. Nếu vừa gửi biểu mẫu, hãy thử đăng nhập trước khi đăng ký lại.',
  } : {
    idle: 'Create account', pending: 'Creating account.',
    name: 'Enter a display name of 1 to 40 characters.',
    password: 'Use a password of 12 to 128 characters.',
    invite: 'Enter the invitation code you received.',
    invalid: 'Check your email, display name and password.',
    invitation: 'This invitation is invalid. Use the email from your invitation, or ask for a new code if it expired.',
    used: 'This email already has an account. Choose Sign in.',
    limited: 'Too many attempts. Wait a moment, then try again.',
    fail: 'Yumi could not confirm your account. If you just submitted the form, try signing in before you register again.',
  };
  const messages = {400: text.invalid, 403: text.invitation, 409: text.used, 422: text.invalid, 429: text.limited};
  let busy = false, succeeded = false;
  const length = (value) => Array.from(value).length;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || succeeded || !form.reportValidity()) return;
    const fd = new FormData(form);
    const get = (key) => String(fd.get(key) || '');
    let timezone = 'Asia/Ho_Chi_Minh';
    try {
      timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || timezone;
      if (timezone === 'UTC' || timezone === 'GMT') timezone = 'Etc/UTC';
    } catch {}
    const data = {
      email: get('email').trim(), display_name: get('name').trim(),
      password: get('password'), invite_code: get('invite').trim(),
      ui_lang: vi ? 'vi' : 'en', timezone,
    };
    const reject = (name, message) => {
      status.textContent = message;
      form.elements.namedItem(name)?.focus();
    };
    if (!data.display_name || length(data.display_name) > 40) return reject('name', text.name);
    if (length(data.password) < 12 || length(data.password) > 128) return reject('password', text.password);
    if (!data.invite_code) return reject('invite', text.invite);

    busy = true;
    button.disabled = true;
    button.textContent = text.pending;
    status.textContent = '';
    form.setAttribute('aria-busy', 'true');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch('/api/identity/v1/auth/register', {
        method: 'POST', mode: 'same-origin', credentials: 'same-origin',
        cache: 'no-store', redirect: 'error', signal: controller.signal,
        headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data),
      });
      if (response.status === 201) {
        succeeded = true;
        form.reset();
        window.location.assign(vi ? '/vi/onboarding' : '/en/onboarding');
        return;
      }
      status.textContent = messages[response.status] || text.fail;
    } catch {
      status.textContent = text.fail;
    } finally {
      clearTimeout(timer);
      data.password = '';
      data.invite_code = '';
      form.removeAttribute('aria-busy');
      if (!succeeded) {
        button.textContent = text.idle;
        button.disabled = false;
      }
      busy = false;
    }
  });
  fields.disabled = false;
})();
