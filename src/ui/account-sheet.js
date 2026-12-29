import { rpc } from '../account/api.js';
import { session } from '../account/session.js';
import { audio } from '../audio/audio.js';
import { TOUCH } from '../core/device.js';
import { $ } from '../core/helpers.js';
import { countryName, fillCountries } from '../data/countries.js';
import { cloud } from '../player/cloud.js';
import { profile } from '../player/profile.js';
import { trove } from '../player/trove.js';

/* a code request survives the phone closing the game while the player looks at their email */
const STEP_KEY = 'nomads-run.step.v1';
const STEP_LIFE = 3600e3;
const AGAIN = 55; // seconds between two emails, a little more than the server asks for

const MESSAGES = {
  invalid_credentials: 'That email and password do not match.',
  email_exists: 'This email already has an account. Sign in instead.',
  user_already_exists: 'This email already has an account. Sign in instead.',
  email_address_invalid: 'Check the email address.',
  validation_failed: 'Check the email address.',
  weak_password: 'Choose a longer or less common password.',
  otp_expired: 'That code is wrong or too old.',
  mail_wait: 'A code was sent a moment ago. Look in your email, or wait before asking again.',
  mail_full: 'No more emails can be sent today. Try again tomorrow.',
  mail_setup: 'Emails are not set up yet. Try again later.',
  mail_down: 'The email could not be sent. Try again in a minute.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes, then try again.',
  signup_disabled: 'New accounts are closed for now.',
  user_banned: 'This account is blocked.',
  offline: 'No connection. Your progress is safe on this device.',
  slow: 'Too many saves in a row. Try again in a minute.',
  other_account: 'This device still holds progress of another account. Sign out of that one first.',
  taken: 'That name is taken.',
  blocked: 'That name can not be used.',
  bad: 'Use 3 to 16 letters, numbers or _',
  country: 'Choose a country.',
  confirm_first: 'That code was entered too long ago. Ask for a new one.',
  signed_out: 'That code no longer works. Ask for a new one.'
};
const words = (e) => MESSAGES[e.code] || 'Something went wrong on the server. Try again soon.';
/* screens that ask for the code from an email */
const WITH_CODE = ['code', 'reset', 'byecode'];
const NAME_OK = /^[A-Za-z0-9_]{3,16}$/;

export const accountUi = {
  acct: { view: 'in', email: '', proof: null, fresh: '', again: 0, tick: 0, gone: false },

  initAccount() {
    if (!cloud.on) return;
    $('nrsw-menutop').hidden = false;
    for (const s of document.querySelectorAll('.nrsw-acctland')) fillCountries(s);
    for (const b of document.querySelectorAll('[data-go]'))
      b.addEventListener('click', () => {
        audio.play('tap');
        this.accountView(b.dataset.go);
      });
    for (const b of document.querySelectorAll('.nrsw-acctshow'))
      b.addEventListener('click', () => {
        const input = b.previousElementSibling;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        b.textContent = show ? 'Hide' : 'Show';
        b.setAttribute('aria-pressed', show);
      });
    for (const form of document.querySelectorAll('form[data-acct]'))
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        audio.play('tap');
        this.submitAccount(form);
      });
    for (const b of document.querySelectorAll('[data-resend]')) b.addEventListener('click', () => this.resendCode(b.closest('form')));
    for (const input of document.querySelectorAll('[data-username]')) input.addEventListener('input', () => this.checkName(input));
    $('nrsw-acctsave').addEventListener('click', () => {
      audio.play('tap');
      this.saveNow();
    });
    $('nrsw-syncnow').addEventListener('click', () => {
      audio.play('tap');
      if (!cloud.signedIn || cloud.expired) this.openSheet('account');
      else this.saveNow();
    });
    $('nrsw-acctout').addEventListener('click', () => {
      audio.play('tap');
      this.leaveAccount();
    });
    $('nrsw-acctother').addEventListener('click', () => {
      audio.play('tap');
      this.leaveAccount();
    });
    $('nrsw-byedone').addEventListener('click', () => this.closeSheet());
    /* signed in, an account is deleted right here; everyone else gets the page that works without the game */
    const bye = $('nrsw-setdelete');
    bye.hidden = false;
    bye.addEventListener('click', (e) => {
      if (!cloud.signedIn || cloud.expired) return;
      e.preventDefault();
      this.openSheet('account');
      this.accountView('bye');
    });
    /* keep the form above the on-screen keyboard */
    if (window.visualViewport)
      visualViewport.addEventListener('resize', () => {
        if (this.sheet !== $('nrsw-sheet-account')) return;
        this.sheet.style.height = visualViewport.height < innerHeight - 80 ? visualViewport.height + 'px' : '';
        if (document.activeElement && document.activeElement.form) document.activeElement.scrollIntoView({ block: 'center' });
      });
    this.sync();
  },

  /* what to show first when the sheet opens */
  openAccount() {
    this.sheet.style.height = '';
    const inside = cloud.signedIn && !cloud.expired;
    let step = null;
    try {
      step = JSON.parse(localStorage.getItem(STEP_KEY));
    } catch {
      /* none */
    }
    if (step && Date.now() - step.at < STEP_LIFE && WITH_CODE.includes(step.view) && inside === (step.view === 'byecode')) {
      this.acct.email = step.email;
      return this.accountView(step.view);
    }
    this.accountView(!inside ? 'in' : cloud.link.named ? 'me' : 'name');
  },
  rememberStep(view) {
    try {
      if (view) localStorage.setItem(STEP_KEY, JSON.stringify({ view, email: this.acct.email, at: Date.now() }));
      else localStorage.removeItem(STEP_KEY);
    } catch {
      /* private mode */
    }
  },

  accountView(view) {
    const A = this.acct;
    if (view === 'me' && cloud.link && !cloud.link.named) view = 'name';
    if (['in', 'up', 'forgot', 'me', 'bye'].includes(view)) this.rememberStep(null);
    if (view === 'bye' && session.now) A.email = session.now.email;
    A.view = view;
    if (!WITH_CODE.includes(view)) {
      A.proof = null;
      A.fresh = '';
    }
    let shown = null;
    for (const e of document.querySelectorAll('[data-acct]')) {
      e.hidden = e.dataset.acct !== view;
      if (!e.hidden) shown = e;
    }
    this.sheet.querySelector('.nrsw-acctbox').scrollTop = 0;
    for (const e of document.querySelectorAll('form .nrsw-accterr')) e.textContent = '';
    for (const e of document.querySelectorAll('[data-acctemail]')) e.textContent = A.email;
    /* a typed email follows the player from screen to screen; passwords do not */
    const again = cloud.expired;
    const mail = shown.querySelector('input[type=email]');
    if (mail) {
      if (again) A.email = session.now ? session.now.email : A.email;
      mail.value = A.email;
      mail.readOnly = again;
    }
    for (const e of shown.querySelectorAll('.nrsw-acctsecret')) {
      e.value = '';
      e.type = 'password';
      e.nextElementSibling.textContent = 'Show';
    }
    for (const e of shown.querySelectorAll('.nrsw-acctcode')) e.value = '';
    if (view === 'in') {
      $('nrsw-acctintro').textContent = again
        ? 'Your sign-in ran out. Your progress is still on this device.'
        : 'Keep your coins and heroes online. Playing never needs an account.';
      $('nrsw-acctnew').hidden = again;
      $('nrsw-acctother').hidden = !again;
    }
    if (view === 'me') this.sync();
    if (!TOUCH) {
      const first = [...shown.querySelectorAll('input,select')].find((e) => !e.value && !e.readOnly);
      if (first) first.focus();
    }
    if (WITH_CODE.includes(view)) for (const e of shown.querySelectorAll('[data-codefield]')) e.hidden = !!A.proof;
    if (view === 'code') this.askPassword();
    this.countdown();
  },
  accountError(form, text) {
    form.querySelector('.nrsw-accterr').textContent = text;
  },

  async submitAccount(form) {
    const A = this.acct;
    if (A.busy) return;
    const v = Object.fromEntries(new FormData(form));
    const view = form.dataset.acct;
    if (v.email !== undefined) A.email = v.email = v.email.trim().toLowerCase();
    if (v.code !== undefined) v.code = v.code.replace(/\D/g, '');
    this.accountError(form, '');
    const wrong = this.checkForm(v);
    if (wrong) return this.accountError(form, wrong);
    const button = form.querySelector('[type=submit]');
    const label = button.textContent;
    A.busy = true;
    button.disabled = true;
    button.textContent = button.dataset.busy;
    try {
      await this.accountSteps[view].call(this, v);
    } catch (e) {
      if (A.view === view) this.accountError(form, words(e));
    } finally {
      A.busy = false;
      button.disabled = false;
      button.textContent = label;
    }
  },
  checkForm(v) {
    if (v.username !== undefined && !NAME_OK.test(v.username.trim())) return MESSAGES.bad;
    if (v.country === '') return MESSAGES.country;
    if (v.email !== undefined && !/^\S+@\S+\.\S+$/.test(v.email)) return 'Enter your email address.';
    if (v.code !== undefined && !/^\d{6,10}$/.test(v.code) && !this.acct.proof) return 'Enter the code from the email.';
    if (v.password !== undefined && !v.password) return 'Enter your password.';
    if (v.fresh !== undefined && v.fresh.length < 8) return 'Use at least 8 characters for the password.';
    return '';
  },

  accountSteps: {
    async in(v) {
      await this.enter(await session.signIn(v.email, v.password));
    },
    async up(v) {
      await session.signUp(v.email, v.username.trim(), v.country);
      this.codeSent('code');
      this.acct.fresh = v.fresh;
      this.askPassword();
    },
    async code(v) {
      await this.prove(v, (email, code) => session.confirm(email, code));
    },
    async forgot(v) {
      await session.forgot(v.email);
      this.codeSent('reset');
    },
    async reset(v) {
      await this.prove(v, (email, code) => session.redeem(email, code));
    },
    async name(v) {
      await cloud.rename(v.username.trim(), v.country);
      this.accountView('me');
    },
    async bye() {
      await session.forDelete(this.acct.email);
      this.codeSent('byecode');
    },
    /* the code works once, so if the deletion itself fails only that is tried again */
    async byecode(v) {
      const A = this.acct;
      const form = document.querySelector('form[data-acct="byecode"]');
      A.proof ||= await session.redeem(A.email, v.code);
      form.querySelector('[data-codefield]').hidden = true;
      try {
        await session.remove(A.proof.access_token);
      } catch (e) {
        if (e.code === 'confirm_first' || e.code === 'signed_out') {
          A.proof = null;
          form.querySelector('[data-codefield]').hidden = false;
        }
        throw e;
      }
      cloud.erase();
      A.gone = true;
      this.accountView('gone');
    }
  },

  /* The code proves the email is theirs, and only then is the password set.
     A code works once, so after a refused password only the password is sent again. */
  async prove(v, redeem) {
    const A = this.acct;
    A.proof ||= await redeem(A.email, v.code);
    for (const e of document.querySelectorAll('[data-codefield]')) e.hidden = true;
    try {
      await session.setPassword(v.fresh || A.fresh, A.proof.access_token);
    } catch (e) {
      if (e.code === 'weak_password') {
        A.fresh = '';
        this.askPassword();
      }
      if (e.code !== 'same_password') throw e;
    }
    const proof = A.proof;
    A.proof = null;
    A.fresh = '';
    await this.enter(proof);
  },
  /* the password typed on the sign-up form is kept only in memory; if the page was closed meanwhile, ask again */
  askPassword() {
    const field = $('nrsw-codepass');
    field.hidden = !!this.acct.fresh;
    field.querySelector('input').disabled = field.hidden;
  },
  /* signed in: progress made as a guest joins the account, then the account's progress arrives */
  async enter(reply) {
    const s = session.from(reply);
    this.acct.email = s.email;
    this.rememberStep(null);
    await cloud.begin(s).catch((e) => {
      if (e.code === 'other_account') throw e; // anything else is retried in the background
    });
    this.accountView(cloud.link.named ? 'me' : 'name');
  },
  codeSent(view) {
    this.acct.again = Date.now() + AGAIN * 1000;
    this.rememberStep(view);
    this.accountView(view);
  },
  async resendCode(form) {
    const A = this.acct;
    audio.play('tap');
    this.accountError(form, '');
    A.again = Date.now() + AGAIN * 1000;
    this.countdown();
    try {
      await { code: () => session.signUp(A.email), reset: () => session.forgot(A.email), byecode: () => session.forDelete(A.email) }[
        A.view
      ]();
      this.rememberStep(A.view);
    } catch (e) {
      A.again = e.seconds ? Date.now() + e.seconds * 1000 : 0;
      this.countdown();
      this.accountError(form, words(e));
    }
  },
  countdown() {
    clearTimeout(this.acct.tick);
    const left = Math.ceil((this.acct.again - Date.now()) / 1000);
    for (const b of document.querySelectorAll('[data-resend]')) {
      b.disabled = left > 0;
      b.textContent = left > 0 ? `Send a new code in ${left} s` : 'Send a new code';
    }
    if (left > 0 && this.sheet) this.acct.tick = setTimeout(() => this.countdown(), 1000);
  },
  /* says whether a name is free while it is typed; the server decides again when it is saved */
  checkName(input) {
    const hint = input.closest('label').querySelector('.nrsw-accthint');
    const name = input.value.trim();
    clearTimeout(this.acct.nameTimer);
    hint.dataset.state = '';
    if (!NAME_OK.test(name)) {
      hint.textContent = MESSAGES.bad;
      return;
    }
    hint.textContent = 'Checking';
    this.acct.nameTimer = setTimeout(async () => {
      let r = '';
      try {
        const token = cloud.signedIn && !cloud.expired ? await session.token() : undefined;
        r = await rpc('check_username', { name }, { token });
      } catch {
        /* no answer: the server checks again on save */
      }
      if (input.value.trim() !== name) return;
      hint.textContent = r === 'free' ? 'This name is free' : MESSAGES[r] || '';
      hint.dataset.state = r;
    }, 400);
  },

  async saveNow() {
    const buttons = [$('nrsw-acctsave'), $('nrsw-syncnow')];
    for (const b of buttons) b.disabled = true;
    try {
      await cloud.sync();
    } catch {
      /* the status line says what happened */
    }
    this.sync();
    setTimeout(() => {
      for (const b of buttons) b.disabled = false;
    }, 10000);
  },
  /* signing out clears this device, so unsaved progress is sent first, and named if that fails */
  async leaveAccount() {
    const warn = $('nrsw-acctwarn');
    const out = $('nrsw-acctout');
    /* what is still in the chest goes with the account */
    trove.claim();
    if (!this.acct.sure && cloud.unsaved) {
      out.disabled = true;
      if (!cloud.expired) await cloud.sync().catch(() => {});
      out.disabled = false;
      if (cloud.unsaved) {
        this.acct.sure = true;
        warn.hidden = false;
        out.textContent = 'Sign out and lose it';
        if (this.acct.view === 'in') this.accountView('me');
        return;
      }
    }
    cloud.end();
    this.acct.email = '';
    this.accountView('in');
  },

  /* every place that shows the state of the online save */
  sync() {
    if (!profile.data) return;
    const inside = cloud.signedIn;
    $('nrsw-psync').textContent = this.pnote || cloud.line;
    $('nrsw-pimport').hidden = inside;
    if (!cloud.on) return;
    const player = profile.data.player;
    $('nrsw-acctopen').textContent = !inside || cloud.expired ? 'Sign in' : 'Account';
    $('nrsw-syncrow').hidden = false;
    $('nrsw-syncnote').textContent = cloud.line;
    $('nrsw-syncnow').textContent = !inside || cloud.expired ? 'Sign in' : cloud.status === 'syncing' ? 'Saving' : 'Sync now';
    if (!inside) return;
    $('nrsw-acctname').textContent = player.name;
    $('nrsw-acctmail').textContent = session.now ? session.now.email : '';
    $('nrsw-acctplace').textContent = countryName(player.country) || 'Not chosen';
    $('nrsw-acctstate').textContent = cloud.line;
    if (!cloud.unsaved || this.acct.view !== 'me') {
      this.acct.sure = false;
      $('nrsw-acctwarn').hidden = true;
      $('nrsw-acctout').textContent = 'Sign out';
    }
  },
  /* progress changed under an open screen: draw it again */
  progress() {
    this.menuLine();
    if (this.sheet === $('nrsw-sheet-cloaks')) this.wardrobe();
    if (this.sheet === $('nrsw-sheet-profile')) this.profile();
    if (this.sheet === $('nrsw-sheet-quests')) this.questSheet();
    if (this.sheet === $('nrsw-sheet-souk')) this.souk();
  }
};
