import { AuthScreen as CoreAuthScreen } from '@microwavedev/backpack-game-core/vue/pages';
import { GoogleIdentityButton } from '@microwavedev/backpack-game-core/vue/components';
import { DriftingBackground } from '../components/DriftingBackground.js';
import { authStorage } from '../composables/authStorage.js';
import { SceneLights } from './auth/SceneLights.js';
import sceneA from './auth/a.webp';
import sceneC from './auth/c.webp';
import logoRu from './auth/logo-ru.webp';
import logoEn from './auth/logo-en.webp';

function nextScene() {
  const key = 'mushroomAuthScene';
  const scene = authStorage.getItem(key) === 'a' ? 'c' : 'a';
  authStorage.setItem(key, scene);
  return scene;
}

export const AuthScreen = {
  name: 'MushroomAuthScreen',
  components: { DriftingBackground, SceneLights, CoreAuthScreen, GoogleIdentityButton },
  props: ['state', 't', 'isLocalDevAuthEnabled'],
  emits: ['scene', 'login-telegram', 'login-browser', 'login-dev', 'cancel-telegram-code'],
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
    logo() {
      return this.state.lang === 'ru' ? logoRu : logoEn;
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
  mounted() { this.$emit('scene', this.background); },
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
      <DriftingBackground :src="background" :data-scene="scene">
        <SceneLights :camp="scene === 'a'" />
      </DriftingBackground>
      <core-auth-screen v-if="state.authCode" :labels="labels" :auth-code="state.authCode"
        @cancel-auth-code="cancelCode" />
      <div v-else class="auth-screen">
        <nav class="auth-lang-row" :aria-label="t.language">
          <button v-for="lang in ['ru', 'en']" :key="lang" :lang="lang"
            :aria-pressed="state.lang === lang" @click="state.lang = lang">{{ lang.toUpperCase() }}</button>
        </nav>
        <h1 class="auth-title">
          <img :src="logo" :alt="t.authTitle" width="1200" height="400">
          <svg class="auth-domain" viewBox="0 0 600 100" aria-hidden="true">
            <defs>
              <linearGradient id="auth-gold" x2="0" y2="1">
                <stop stop-color="#fffad5"/>
                <stop offset=".52" stop-color="#ffdf90"/>
                <stop offset="1" stop-color="#eda344"/>
              </linearGradient>
              <g id="auth-sprig">
                <path d="M5 38L62 36V40Z M62 38l7 -7 7 7 -7 7Z"/>
                <path transform="translate(55 38) scale(-1 1)" d="M0 0Q15 -16 32 -9Q18 2 0 0M0 1Q18 14 26 5Q17 0 0 1"/>
              </g>
            </defs>
            <g fill="url(#auth-gold)">
              <use href="#auth-sprig"/>
              <use href="#auth-sprig" transform="translate(600) scale(-1 1)"/>
              <text x="300" y="51" text-anchor="middle" stroke="#291712" stroke-width="6"
                stroke-linejoin="round" paint-order="stroke">mushroombattles.com</text>
            </g>
          </svg>
        </h1>
        <div class="auth-actions">
          <button class="primary auth-cta" @click="$emit('login-telegram')">
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M21.9 4.1c.3-1.6-.6-2-2-1.5L2 9.6c-1.5.6-1.4 1.4-.2 1.8l4.7 1.5L17.6 6c.6-.4 1.1-.2.6.3L9 14.5l-.4 5c.6 0 .9-.3 1.3-.6l2.4-2.4 5 3.7c1 .6 1.8.3 2-.9z"/></svg>
            {{ t.authTelegram }}
          </button>
          <GoogleIdentityButton v-if="googleAuthEnabled"
            :client-id="state.appConfig.googleClientId" ux-mode="redirect" shape="pill" theme="filled_black"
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
