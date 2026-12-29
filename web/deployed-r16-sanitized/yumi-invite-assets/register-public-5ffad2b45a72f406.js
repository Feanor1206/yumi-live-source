'use strict';

(() => {
  const form = document.querySelector('#register-form');
  const fields = form?.querySelector('#register-fields');
  const button = form?.querySelector('#register-submit');
  const status = form?.querySelector('#register-status');
  if (!(form && fields && button && status)) return;
  const vi = document.documentElement.lang === 'vi';
  const text = vi ? {
    idle: 'Tạo tài khoản', pending: 'Đang tạo tài khoản.',
    username: 'Tên đăng nhập cần từ 3 đến 24 ký tự, bắt đầu bằng chữ cái Latin hoặc chữ số; các ký tự sau có thể có dấu gạch dưới.',
    name: 'Tên hiển thị cần từ 1 đến 40 ký tự.',
    password: 'Mật khẩu cần từ 12 đến 128 ký tự.',
    invalid: 'Kiểm tra lại tên đăng nhập, tên hiển thị và mật khẩu.',
    unavailable: 'Hiện chưa thể tạo tài khoản. Vui lòng thử lại sau.',
    used: 'Chưa thể dùng tên đăng nhập này. Thử tên khác hoặc đăng nhập nếu bạn đã có tài khoản.',
    limited: 'Bạn đã thử quá nhiều lần. Hãy đợi một lúc rồi thử lại.',
    fail: 'Yumi chưa xác nhận được tài khoản. Nếu vừa gửi biểu mẫu, hãy thử đăng nhập trước khi đăng ký lại.',
  } : {
    idle: 'Create account', pending: 'Creating account.',
    username: 'Choose 3 to 24 characters, starting with a Latin letter or digit. Underscores may follow.',
    name: 'Enter a display name of 1 to 40 characters.',
    password: 'Use a password of 12 to 128 characters.',
    invalid: 'Check your username, display name and password.',
    unavailable: 'Account creation is temporarily unavailable. Please try again later.',
    used: 'This username is unavailable. Try another name or sign in if you already have an account.',
    limited: 'Too many attempts. Wait a moment, then try again.',
    fail: 'Yumi could not confirm your account. If you just submitted the form, try signing in before you register again.',
  };
  const messages = {400: text.invalid, 403: text.unavailable, 409: text.used, 422: text.invalid, 429: text.limited, 503: text.unavailable};
  let busy = false, succeeded = false;
  const length = (value) => Array.from(value).length;
  const nameInput = form.elements.namedItem('name');
  const passwordInput = form.elements.namedItem('password');
  const validName = value => value.trim().length > 0 && !value.includes('\0')
    && length(value.trim()) <= Number(nameInput.dataset.maxCodepoints);
  const validPassword = value => !value.includes('\0')
    && length(value) >= Number(passwordInput.dataset.minCodepoints)
    && length(value) <= Number(passwordInput.dataset.maxCodepoints);

  // HTML maxlength is UTF-16; the server counts Unicode code points.
  // Keep the larger physical ceiling for supplementary characters but enforce
  // the precise API bounds on input, change and submit.
  const syncTextBounds = () => {
    nameInput.setCustomValidity(nameInput.value && !validName(nameInput.value) ? text.name : '');
    passwordInput.setCustomValidity(passwordInput.value && !validPassword(passwordInput.value) ? text.password : '');
  };
  form.addEventListener('input', () => {
    syncTextBounds();
    if ([text.username, text.name, text.password].includes(status.textContent)) status.textContent = '';
  });
  form.addEventListener('change', syncTextBounds);
  form.addEventListener('invalid', event => {
    const invalidField = event.target.name;
    if (invalidField === 'username') status.textContent = text.username;
    else if (invalidField === 'name') status.textContent = text.name;
    else if (invalidField === 'password') status.textContent = text.password;
  }, true);
  syncTextBounds();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || succeeded) return;
    syncTextBounds();
    if (!form.reportValidity()) return;
    const fd = new FormData(form);
    const get = (key) => String(fd.get(key) || '');
    let timezone = 'Asia/Ho_Chi_Minh';
    try {
      timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || timezone;
      if (timezone === 'UTC' || timezone === 'GMT') timezone = 'Etc/UTC';
    } catch {}
    const data = {
      username: get('username').trim().toLowerCase(), display_name: get('name').trim(),
      password: get('password'), ui_lang: vi ? 'vi' : 'en', timezone,
    };
    const reject = (name, message) => {
      status.textContent = message;
      form.elements.namedItem(name)?.focus();
    };
    if (!/^[a-z0-9][a-z0-9_]{2,23}$/.test(data.username)) return reject('username', text.username);
    if (!validName(data.display_name)) return reject('name', text.name);
    if (!validPassword(data.password)) return reject('password', text.password);

    busy = true;
    button.disabled = true;
    button.textContent = text.pending;
    status.textContent = '';
    form.setAttribute('aria-busy', 'true');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      // Coordinate with the app's existing same-origin cookie writers (login, refresh, logout).
      // The 15-second deadline above covers lock wait, dispatch and full response body delivery.
      const submitOnce = async () => {
        controller.signal.throwIfAborted();
        const response = await fetch('/api/identity/v1/auth/register-public', {
          method: 'POST', mode: 'same-origin', credentials: 'same-origin',
          cache: 'no-store', redirect: 'error', signal: controller.signal,
          headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data),
        });
        // Drain the bounded identity response before releasing the cookie-writer lock.
        // No token is parsed, retained, written to storage or exposed to the UI.
        await response.arrayBuffer();
        controller.signal.throwIfAborted();
        return response.status;
      };
      const result = await (navigator.locks?.request
        ? navigator.locks.request('yumi:auth-cookie:v1', {signal: controller.signal}, submitOnce)
        : submitOnce());
      if (result === 201) {
        succeeded = true;
        form.reset();
        window.location.assign(vi ? '/vi/onboarding' : '/en/onboarding');
        return;
      }
      status.textContent = messages[result] || text.fail;
    } catch {
      status.textContent = text.fail;
    } finally {
      clearTimeout(timer);
      data.password = '';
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
