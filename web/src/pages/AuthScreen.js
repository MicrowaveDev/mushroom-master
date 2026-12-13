import { AuthScreen as CoreAuthScreen } from '@microwavedev/backpack-game-core/vue/pages';
import { replayPortraitConfig } from '../replay-portrait-config.js';
import { GoogleIdentityButton } from '@microwavedev/backpack-game-core/vue/components';

const welcome = [{ id: 'house', src: new URL('../home-field/woodland/classic.png', import.meta.url).href }];
const portraits = ['thalla', 'lomie', 'kirt'].map((id) => ({
  id,
  src: `/portraits/${id}/default.png`,
  objectPosition: replayPortraitConfig(id).imagePosition
}));

export const AuthScreen = {
  name: 'MushroomAuthScreen',
  components: { CoreAuthScreen, GoogleIdentityButton },
  props: ['woodland', 'state', 't', 'isLocalDevAuthEnabled'],
  emits: ['login-telegram', 'login-browser', 'login-dev', 'cancel-telegram-code'],
  computed: {
    googleAuthEnabled() {
      return Boolean(this.state.appConfig.googleAuthEnabled && this.state.appConfig.googleClientId && !globalThis.Telegram?.WebApp);
    },
    labels() {
      return {
        productTitle: this.t.title,
        title: this.t.authTitle,
        tagline: this.t.authTagline,
        feature1: this.t.authFeature1,
        feature1Fallback: this.t.authFeature1Fallback,
        feature2: this.t.authFeature2,
        feature2Fallback: this.t.authFeature2Fallback,
        feature3: this.t.authFeature3,
        primaryLogin: this.t.authTelegram,
        browser: this.t.authBrowser,
        dev: this.t.authDev,
        browserNote: this.t.authBrowserNote,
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
    counts() {
      return {
        characters: this.state.catalogCounts?.mushrooms || 0,
        artifacts: this.state.catalogCounts?.artifacts || 0
      };
    }
  },
  watch: {
    'state.authCode'(code) {
      if (!this.woodland) return;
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
      if (!this.woodland || !this.state.authCode) return;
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
    },
    updateLocale(locale) {
      this.state.lang = locale;
    }
  },
  template: `
    <core-auth-screen
      class="mushroom-auth-screen"
      @keydown="keydown"
      :portraits="woodland ? welcome : portraits"
      :locale="state.lang"
      :labels="labels"
      :catalog-counts="counts"
      :auth-code="state.authCode"
      :dev-auth-enabled="isLocalDevAuthEnabled"
      portrait-data-attribute="data-mushroom-id"
      @update:locale="updateLocale"
      @login-primary="$emit('login-telegram')"
      @login-browser="$emit('login-browser')"
      @login-dev="$emit('login-dev')"
      @cancel-auth-code="$emit('cancel-telegram-code')"
    >
      <template #identity-provider>
        <GoogleIdentityButton
          v-if="googleAuthEnabled"
          :client-id="state.appConfig.googleClientId"
          ux-mode="redirect"
          shape="pill"
          :login-uri="state.appConfig.googleLoginUri"
          :locale="state.lang"
          data-testid="google-sign-in"
          @error="googleLoginError"
        />
      </template>
    </core-auth-screen>
  `,
  data() {
    return { portraits, welcome };
  }
};
