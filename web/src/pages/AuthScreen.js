import { AuthScreen as CoreAuthScreen } from '@microwavedev/backpack-game-core/vue/pages';
import { GoogleIdentityButton } from '@microwavedev/backpack-game-core/vue/components';
import { DriftingBackground } from '../components/DriftingBackground.js';
import { authStorage } from '../composables/authStorage.js';
import sceneA from './auth/a.webp';
import sceneC from './auth/c.webp';

function nextScene() {
  const key = 'mushroomAuthScene';
  const scene = authStorage.getItem(key) === 'a' ? 'c' : 'a';
  authStorage.setItem(key, scene);
  return scene;
}

export const AuthScreen = {
  name: 'MushroomAuthScreen',
  components: { DriftingBackground, CoreAuthScreen, GoogleIdentityButton },
  props: ['state', 't', 'isLocalDevAuthEnabled'],
  emits: ['login-telegram', 'login-browser', 'login-dev', 'cancel-telegram-code'],
  computed: {
    googleAuthEnabled() {
      return Boolean(this.state.appConfig.googleAuthEnabled && this.state.appConfig.googleClientId && !globalThis.Telegram?.WebApp);
    },
    labels() {
      return {
        codeTitle: this.t.botCodeTitle,
        codeHint: this.t.botCodeHint,
        codeOpen: this.t.botCodeOpen,
        codeCommandLabel: this.t.botCodeCommandLabel,
        codeCopied: this.t.botCodeCopied,
        codeCopy: this.t.botCodeCopy,
        codeWaiting: this.t.botCodeWaiting,
        codeCancel: this.t.botCodeCancel
      };
    },
    background() {
      return this.scene === 'a' ? sceneA : sceneC;
    }
  },
  watch: {
    'state.authCode'(code) {
      if (!code) {
        this.releaseCode();
        this.$nextTick(() => this.$el.querySelector('.auth-cta')?.focus());
        return;
      }
      history.pushState({ ...history.state, entryCode: true }, '');
      this.telegram = window.Telegram?.WebApp?.BackButton;
      this.telegram?.onClick(this.cancelCode);
      this.telegram?.show();
      window.addEventListener('popstate', this.popCode, true);
      this.$nextTick(() => this.$el.querySelector('.auth-code-open')?.focus());
    }
  },
  beforeUnmount() { this.releaseCode(); },
  methods: {
    popCode(event) {
      event.stopImmediatePropagation();
      this.cancelCode();
    },
    cancelCode() { this.$emit('cancel-telegram-code'); },
    releaseCode() {
      window.removeEventListener('popstate', this.popCode, true);
      this.telegram?.offClick(this.cancelCode);
      this.telegram?.hide();
      this.telegram = null;
      if (!history.state?.entryCode) return;
      // Successful login is already navigating. A late popstate must not
      // redirect a returning player while bootstrap is still pending.
      if (this.state.sessionKey) history.replaceState({}, '');
      else history.back();
    },
    keydown(event) {
      if (!this.state.authCode) return;
      if (event.key === 'Escape') this.cancelCode();
      if (event.key !== 'Tab') return;
      const items = this.$el.querySelectorAll('.auth-code-sheet a, .auth-code-sheet button:not(.auth-code-close)');
      const first = items[0], last = items[items.length - 1];
      if (event.target === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    },
    googleLoginError() {
      this.state.error = this.state.lang === 'ru'
        ? 'Не удалось войти через Google. Попробуй ещё раз.'
        : 'Google sign-in failed. Please try again.';
    }
  },
  data() {
    return { scene: nextScene(), showOtherLogins: false };
  },
  template: `
    <section class="mushroom-auth-screen" :lang="state.lang" @keydown="keydown">
      <DriftingBackground :src="background" :data-scene="scene" />
      <core-auth-screen v-if="state.authCode" :labels="labels" :auth-code="state.authCode"
        @cancel-auth-code="cancelCode" />
      <div v-else class="auth-screen">
        <nav class="auth-lang-row" :aria-label="t.language">
          <button v-for="lang in ['ru', 'en']" :key="lang" :lang="lang"
            :aria-pressed="state.lang === lang" @click="state.lang = lang">{{ lang.toUpperCase() }}</button>
        </nav>
        <h1 class="auth-title" :aria-label="t.authTitle">
          <svg viewBox="0 0 400 112" aria-hidden="true">
          <defs><linearGradient id="auth-gold" x2="0" y2="100%"><stop stop-color="#fffdea"/><stop offset=".58" stop-color="#ffe8a6"/><stop offset="1" stop-color="#ffc161"/></linearGradient>
          <path id="auth-arc" d="M10 88 Q200 52 390 88"/></defs>
          <text fill="url(#auth-gold)" text-anchor="middle" stroke="#382319" stroke-width="4" paint-order="stroke"><textPath href="#auth-arc" startOffset="50%" textLength="359" lengthAdjust="spacingAndGlyphs">{{ t.authTitle }}</textPath></text>
          <g fill="#ffe090"><path d="M200 1 Q201 12 209 13 Q201 14 200 25 Q199 14 191 13 Q199 12 200 1"/>
          <path id="auth-vine" d="M190 19 Q178 16 172 9 Q183 8 190 19 M187 21 Q162 12 132 27 Q161 18 178 22 Q166 22 161 30 Q173 30 180 22Z"/><use href="#auth-vine" transform="translate(400) scale(-1 1)"/></g></svg>
        </h1>
        <div class="auth-actions">
          <button class="primary auth-cta" @click="$emit('login-telegram')">
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M21.9 4.1c.3-1.6-.6-2-2-1.5L2 9.6c-1.5.6-1.4 1.4-.2 1.8l4.7 1.5L17.6 6c.6-.4 1.1-.2.6.3L9 14.5l-.4 5c.6 0 .9-.3 1.3-.6l2.4-2.4 5 3.7c1 .6 1.8.3 2-.9z"/></svg>
            {{ t.authTelegram }}
          </button>
          <GoogleIdentityButton v-if="googleAuthEnabled"
            :client-id="state.appConfig.googleClientId" ux-mode="redirect" shape="pill"
            :login-uri="state.appConfig.googleLoginUri" :locale="state.lang"
            data-testid="google-sign-in" @error="googleLoginError" />
          <template v-if="isLocalDevAuthEnabled">
            <button class="auth-more" :aria-expanded="showOtherLogins" aria-controls="auth-alternatives"
              @click="showOtherLogins = !showOtherLogins">{{ t.authMore }}</button>
            <div v-show="showOtherLogins" id="auth-alternatives">
              <button class="secondary" @click="$emit('login-browser')">{{ t.authBrowser }}</button>
              <button class="ghost" @click="$emit('login-dev')">{{ t.authDev }}</button>
            </div>
          </template>
        </div>
      </div>
    </section>
  `
};
