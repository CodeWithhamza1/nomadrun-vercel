import { config } from '../account/config.js';
import { deviceAccount, forgetDevice, forgetPush } from '../account/device.js';
import { session } from '../account/session.js';

/* /delete-account: the same two steps as in the game, for someone who no longer has it */
const $ = (id) => document.getElementById(id);
const ask = $('nrsw-remove-ask');
const confirm = $('nrsw-remove-confirm');
const again = $('nrsw-remove-again');
const WRITE = 'You can also write to us, as described below.';
const WORDS = {
  email_address_invalid: 'Check the email address.',
  validation_failed: 'Check the email address.',
  otp_expired: 'That code is wrong or too old.',
  mail_wait: 'A code was sent a moment ago. Look in your email, or wait before asking again.',
  mail_full: 'No more emails can be sent today. Try again tomorrow. ' + WRITE,
  mail_down: 'The email could not be sent. Try again in a minute. ' + WRITE,
  over_request_rate_limit: 'Too many tries. Wait a few minutes, then try again.',
  confirm_first: 'That code was entered too long ago. Ask for a new one.',
  signed_out: 'That code no longer works. Ask for a new one.',
  offline: 'No connection. Check the internet and try again.'
};
let email = '';
let proof = null; // what Supabase answers to the right code

const say = (form, text) => (form.querySelector('.nrsw-remove-problem').textContent = text);

function submit(form, step) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const button = form.querySelector('[type=submit]');
    if (button.disabled) return;
    const label = button.textContent;
    button.disabled = true;
    button.textContent = button.dataset.busy;
    say(form, '');
    try {
      await step(new FormData(form));
    } catch (e) {
      say(form, e.text || WORDS[e.code] || 'Something went wrong on the server. Try again soon. ' + WRITE);
    }
    button.disabled = false;
    button.textContent = label;
  });
}
const wrong = (text) => Object.assign(new Error(text), { text });

let tick = 0;
function pause(seconds) {
  const until = Date.now() + seconds * 1000;
  clearInterval(tick);
  const show = () => {
    const left = Math.ceil((until - Date.now()) / 1000);
    again.disabled = left > 0;
    again.textContent = left > 0 ? `Send a new code in ${left} s` : 'Send a new code';
    if (left <= 0) clearInterval(tick);
  };
  tick = setInterval(show, 1000);
  show();
}
function showCode(on) {
  $('nrsw-remove-codefield').hidden = !on;
  if (on) confirm.elements.code.value = '';
}

submit(ask, async (v) => {
  if (!config.on) throw wrong('Accounts are not set up here. ' + WRITE);
  email = v.get('email').trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw wrong('Enter your email address.');
  await session.forDelete(email);
  proof = null;
  $('nrsw-remove-mail').textContent = email;
  ask.hidden = true;
  confirm.hidden = false;
  showCode(true);
  pause(55);
  confirm.elements.code.focus();
});

submit(confirm, async (v) => {
  const code = v.get('code').replace(/\D/g, '');
  if (!proof && !/^\d{6,10}$/.test(code)) throw wrong('Enter the code from the email.');
  /* a code works once, so if the deletion itself fails only that is tried again */
  proof ||= await session.redeem(email, code);
  showCode(false);
  try {
    await session.remove(proof.access_token);
  } catch (e) {
    if (e.code === 'confirm_first' || e.code === 'signed_out') {
      proof = null;
      showCode(true);
    }
    throw e;
  }
  if (proof.user && deviceAccount() === proof.user.id) {
    forgetDevice();
    forgetPush().catch(() => {});
  }
  proof = null;
  clearInterval(tick);
  confirm.hidden = true;
  $('nrsw-remove-done').hidden = false;
});

again.addEventListener('click', async () => {
  say(confirm, '');
  pause(55);
  try {
    await session.forDelete(email);
    proof = null;
    showCode(true);
  } catch (e) {
    pause(e.seconds || 0);
    say(confirm, WORDS[e.code] || 'Something went wrong on the server. Try again soon. ' + WRITE);
  }
});
$('nrsw-remove-back').addEventListener('click', () => {
  say(ask, '');
  confirm.hidden = true;
  ask.hidden = false;
  ask.elements.email.focus();
});
