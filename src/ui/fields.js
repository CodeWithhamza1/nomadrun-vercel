/* What every form in the game shares: a message under the field it is about, names checked while they are typed, and room for the
   on-screen keyboard. The sheet itself never changes its size for the keyboard, so nothing behind it can show through: only its
   inside gets longer, and the field in use is brought above the keys. */
const CALM = matchMedia('(prefers-reduced-motion: reduce)');
const NAME_RULE = '3 to 16 letters, numbers or _';

/* the nearest name that would be accepted, or '' */
export function nameFrom(text) {
  const s = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s.-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 16);
  return s.replace(/_/g, '').length >= 3 ? s : '';
}
/* what is wrong with a name, and a name to use instead. null: nothing is wrong */
export function nameFault(text) {
  const use = nameFrom(text);
  if (!text.trim()) return { text: 'Choose a username.' };
  if (/\s/.test(text)) return { text: 'Username cannot contain spaces.', use };
  if (/[^A-Za-z0-9_]/.test(text)) return { text: 'Use only letters, numbers and _ in a username.', use };
  if (text.length < 3) return { text: `Username needs at least 3 characters, ${3 - text.length} more.` };
  if (text.length > 16) return { text: 'Username can have 16 characters at most.', use };
  return null;
}
export const fault = {
  username: nameFault,
  country: (v) => (v ? null : { text: 'Choose a country.' }),
  email(v) {
    const t = v.trim();
    if (!t) return { text: 'Enter your email address.' };
    if (/\s/.test(t)) return { text: 'An email address has no spaces.' };
    if (!t.includes('@')) return { text: 'This email address has no @ sign.' };
    return /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(t) ? null : { text: 'Check the email address, it is not complete.' };
  },
  code: (v) =>
    /^\d{6,10}$/.test(v.replace(/\D/g, '')) ? null : { text: v ? 'The code has at least 6 digits.' : 'Enter the code from the email.' },
  password: (v) => (v ? null : { text: 'Enter your password.' }),
  fresh(v) {
    if (v.length >= 8) return null;
    return { text: v ? `Password needs at least 8 characters, ${8 - v.length} more.` : 'Choose a password with at least 8 characters.' };
  }
};

/* the line under a field. state: '' a hint, 'free' good news, 'bad' an error */
function line(input) {
  const field = input.closest('.nrsw-acctfield');
  let e = field.querySelector('.nrnf-note');
  if (!e) {
    e = field.querySelector('.nrsw-accthint') || field.appendChild(document.createElement('small'));
    e.classList.add('nrnf-note');
    e.id = 'nrnf-' + input.form.dataset.acct + '-' + input.name;
    e.setAttribute('role', 'status');
    input.setAttribute('aria-describedby', e.id);
  }
  return e;
}
export function note(input, text = '', state = '', use = '') {
  const e = line(input);
  if (e.dataset.state !== state || e.dataset.text !== text + use) {
    e.dataset.state = state;
    e.dataset.text = text + use;
    e.textContent = text;
    if (use) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'nrnf-use';
      b.textContent = use;
      b.addEventListener('click', (q) => {
        q.preventDefault();
        input.value = use;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
      });
      e.append(' Try ', b, '.');
    }
  }
  if (state === 'bad') input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}
export const clearNotes = (form) => {
  for (const i of form.querySelectorAll('.nrsw-acctfield input,.nrsw-acctfield select')) note(i, i.name === 'username' ? NAME_RULE : '');
};
/* true: the field is fine */
export function check(input) {
  const f = fault[input.name],
    w = f && f(input.value);
  if (w) note(input, w.text, 'bad', w.use);
  else if (input.getAttribute('aria-invalid')) note(input);
  return !w;
}
const fieldsOf = (form) =>
  [...form.querySelectorAll('.nrsw-acctfield input,.nrsw-acctfield select')].filter(
    (i) => !i.disabled && !i.readOnly && !i.closest('[hidden]')
  );
/* every mistake at once, each under its own field, and the first of them in view */
export function checkAll(form) {
  const bad = fieldsOf(form).filter((i) => !check(i));
  if (bad[0]) point(bad[0]);
  return !bad.length;
}
export function point(input) {
  input.focus({ preventScroll: true });
  reveal(input);
}
export function watch(form) {
  for (const i of form.querySelectorAll('.nrsw-acctfield input,.nrsw-acctfield select')) {
    line(i);
    if (i.name === 'username') continue; // ui/account-sheet.js asks the server about it as well
    /* nobody is told off while still typing: a field is judged when he leaves it, and from then on with every letter */
    i.addEventListener('input', () => i.getAttribute('aria-invalid') && check(i));
    i.addEventListener('change', () => i.value && check(i));
  }
}

/* ---- the keyboard ---- */
const view = window.visualViewport;
/* how much of the screen the keyboard covers, counted from the bottom of the page */
const covered = () => (view ? Math.max(0, Math.round(innerHeight - view.height - view.offsetTop)) : 0);
let box = null,
  room = 0;
const scroller = (e) => e.closest('.nrsw-scroll,.nrrc-box');
export function reveal(input) {
  const s = scroller(input);
  if (!s) return;
  const field = input.closest('.nrsw-acctfield') || input,
    f = field.getBoundingClientRect(),
    b = s.getBoundingClientRect(),
    top = Math.max(b.top, view ? view.offsetTop : 0) + 14,
    end = Math.min(b.bottom, view ? view.offsetTop + view.height : innerHeight) - 14,
    by = f.bottom > end ? Math.min(f.bottom - end, f.top - top) : f.top < top ? f.top - top : 0;
  if (Math.abs(by) > 1) s.scrollBy({ top: by, behavior: CALM.matches ? 'auto' : 'smooth' });
}
function settle() {
  const e = document.activeElement,
    typing = e && /^(INPUT|SELECT)$/.test(e.tagName),
    next = typing ? scroller(e) : null,
    h = next ? covered() : 0;
  if (box && box !== next) box.style.paddingBottom = box.dataset.keys = '';
  if (next && (next !== box || h !== room)) {
    next.dataset.keys = h > 60 ? '1' : '';
    next.style.paddingBottom = h > 60 ? h + 22 + 'px' : '';
  }
  box = next;
  room = h;
  if (next && h > 60) reveal(e);
}
export function watchKeyboard() {
  let t = 0;
  const soon = (ms) => {
    clearTimeout(t);
    t = setTimeout(settle, ms);
  };
  if (view) {
    view.addEventListener('resize', () => soon(40));
    view.addEventListener('scroll', () => soon(80));
  }
  document.addEventListener('focusin', () => soon(60));
  document.addEventListener('focusout', () => soon(160));
}
