import { ActivityFeed } from '@microwavedev/backpack-game-core/vue/components';
import { createMushroomGameApiClient } from '../api.js';
import { challengeBootstrap } from '../composables/useSocial.js';
import { FriendsScreen } from '../pages/FriendsScreen.js';
import { SettingsScreen } from '../pages/SettingsScreen.js';

if (import.meta.env?.DEV || import.meta.env?.MODE === 'home-field-test' || import.meta.env?.MODE === 'closed-pilot') {
  import('./field-community.css');
}

export const FieldCommunity = {
  name: 'FieldCommunity',
  components: { ActivityFeed, FriendsScreen, SettingsScreen },
  props: ['state', 't', 'actions', 'page', 'activityGroups'],
  emits: ['player-card'],
  inject: { updateBell: { default: null } },
  data() {
    const draft = this.page.name === 'settings' ? { ...this.state.bootstrap.settings } : null;
    return { draft, inbox: null, stale: false, failed: false, busy: false, loading: false, notice: '', generation: 0 };
  },
  computed: {
    tab() { return this.page.tab || this.page.name; },
    player() { return this.state.bootstrap.player; },
    settingsLabels() {
      const ru = this.state.lang === 'ru';
      return {
        ...this.t,
        language: ru ? 'Язык меняется сразу' : 'Language changes instantly',
        mobileActionsMode: ru ? 'Быстрые кнопки в Классике и повторах · на этом устройстве' : 'Classic and replay shortcuts · on this device',
        save: this.notice === 'fieldSaveFailed' ? this.t.fieldReload : this.t.save
      };
    },
    feedLabels() {
      return { ...this.t, noNotificationsYet: this.state.lang === 'ru'
        ? 'Здесь появятся вызовы друзей' : 'Challenges from friends will appear here' };
    },
    // The shared page has one action per friend. Keep its code form and
    // empty state, and render the two independent field actions below it.
    friendForm() {
      return { bootstrap: this.state.bootstrap, appConfig: this.state.appConfig, friends: [] };
    },
    friendLabels() {
      const code = this.t.fieldOwnCode + ' ' + this.player.friendCode;
      return {
        ...this.t,
        roster: this.t.friends,
        copyFriendCode: code + ' · ' + this.t.copyFriendCode,
        friendCodeCopied: code + ' · ' + this.t.friendCodeCopied
      };
    },
    position() { return this.state.leaderboard.find(row => row.id === this.player.id); },
    otherFighter() {
      const id = this.inbox?.challengeRunId;
      const { activeGameRun, activeGameRuns, characters } = this.state.bootstrap;
      if (!id || activeGameRun?.id === id) return '';
      const run = activeGameRuns.find(entry => entry.id === id);
      const hero = characters.find(entry => entry.id === run?.characterId);
      return hero ? this.t.fieldChallengeFighter.replace('{name}', hero.name[this.state.lang]) : this.t.fieldBusy;
    },
    unavailable() {
      const { used, limit, unlimited } = this.state.bootstrap.battleLimit || {};
      if (!this.state.bootstrap.activeMushroomId) return this.t.homeArenaPickMushroom;
      if (!unlimited && limit != null && used >= limit) return this.t.homeArenaDailyLimit;
      return '';
    },
    blocked() {
      return this.unavailable || (this.inbox?.active ? this.t.fieldBusy : '');
    }
  },
  mounted() {
    if (this.tab !== 'settings') this.load();
  },
  beforeUnmount() {
    this.disposed = true;
    clearTimeout(this.timer);
  },
  methods: {
    client() { return createMushroomGameApiClient(this.state.sessionKey); },
    select(tab) {
      if (tab === this.tab || this.busy) return;
      this.page.tab = tab;
      this.stale = false;
      this.notice = '';
      this.load();
    },
    retryRead() {
      const target = this.$el.querySelector('[aria-pressed=true]') || this.$el.closest('dialog')?.querySelector('header button');
      target?.focus();
      this.load(true);
    },
    async load(retry = false, silent = false) {
      clearTimeout(this.timer);
      const ticket = ++this.generation;
      this.loading = !silent;
      this.failed = false;
      try {
        const tab = this.tab;
        if (tab !== 'notifications') {
          if (retry) await this.actions.loadHomeList(tab);
          if (this.state.homeListErrors?.[tab]) throw Error();
        }
        if (tab === 'leaderboard') return;
        const inbox = await this.client().getRoute('friendChallenges');
        if (ticket !== this.generation || this.disposed) return;
        // The inviter can still be looking at Home when the other player accepts.
        if (inbox.challengeRunId && !this.state.bootstrap.activeGameRuns.some(run => run.id === inbox.challengeRunId)) {
          const bootstrap = await this.client().getRoute('bootstrap');
          if (ticket !== this.generation || this.disposed) return;
          this.actions.syncChallenge(bootstrap);
        }
        this.inbox = inbox;
        this.stale = false;
        this.updateBell?.(inbox);
        // Only poll while an inbox is visible. A mutation supersedes older reads.
        this.timer = setTimeout(() => this.load(false, true), 8000);
      } catch {
        if (ticket !== this.generation || this.disposed) return;
        if (silent && this.inbox) {
          this.stale = true;
          this.timer = setTimeout(() => this.load(false, true), 8000);
        } else this.failed = true;
      } finally {
        if (ticket === this.generation) this.loading = false;
      }
    },
    showPlayer(origin, { name, rating, rank }) {
      // Neither the full list record nor identifiers belong in the window stack.
      this.$emit('player-card', origin, {
        name, rating, rank: this.tab === 'leaderboard' ? rank : undefined
      });
    },
    canChallenge(friend) {
      return !this.stale && !this.blocked && !this.inbox.invitations.some(i => i.opponentId === friend.id);
    },
    async mutate(action, value) {
      if (action === 'send' && (this.tab !== 'friends' ||
          !this.state.friends.some(friend => friend.id === value && this.canChallenge(friend)))) return;
      if (this.busy || (this.stale && action !== 'add')) return;
      this.generation++;
      clearTimeout(this.timer);
      this.busy = true;
      this.notice = this.state.error = '';
      const api = this.client();
      try {
        if (action === 'save') {
          const saved = await this.actions.saveSettings(this.draft);
          this.notice = saved ? 'fieldSaved' : 'fieldSaveFailed';
          await this.$nextTick();
          this.$refs.feedback?.scrollIntoView({ block: 'nearest' });
          return;
        }
        if (action === 'add') {
          await this.actions.addFriend(value);
          if (this.state.error && !this.disposed) {
            // Keep the correction next to the codes, even above a long roster.
            this.state.error = '';
            this.notice = 'fieldFriendFailed';
            await this.$nextTick();
            this.$refs.codeError?.scrollIntoView({ block: 'start' });
          }
        }
        // A friend or another device may have acted since the last eight-second poll.
        if (['send', 'accept', 'decline'].includes(action)) {
          const current = await api.getRoute('friendChallenges');
          if (this.disposed) return;
          if (action === 'send') {
            if (current.active || current.invitations.some(i => i.opponentId === value)) return await this.load();
            await api.postRoute('friendChallenges', {}, { friendPlayerId: value });
          } else {
            const incoming = current.invitations.find(i => i.incoming && i.id === value);
            if (!incoming || (action === 'accept' && (current.active || incoming.busy))) return await this.load();
            if (action === 'decline') {
              await api.postRoute('friendChallengeDecline', { challengeId: value }, {});
              this.notice = 'challengeStatus_declined';
            }
          }
        }
        if (action === 'accept' || action === 'resume') {
          const id = action === 'resume' ? value :
            (await api.postRoute('friendChallengeAccept', { challengeId: value }, {})).id;
          const bootstrap = await challengeBootstrap(api, id);
          if (!this.disposed) {
            this.actions.syncChallenge(bootstrap);
            this.actions.resumeChallenge();
          }
          return;
        }
        if (!this.disposed) await this.load(action === 'add', true);
      } catch {
        this.failed = true;
      } finally {
        this.busy = false;
        if (action === 'save' && !this.disposed) {
          await this.$nextTick();
          if (document.activeElement === document.body) {
            this.$refs.preferences?.$el.querySelector('.setting-save')?.focus({ preventScroll: true });
          }
        }
      }
    }
  },
  template: `
    <section class="grove community-grid" :class="{ 'woodland-friends': tab === 'friends' }" :aria-busy="loading || busy" @change="notice = ''">
      <template v-if="tab === 'settings'">
        <SettingsScreen ref="preferences" :inert="busy" :state="state" :t="settingsLabels" :draft="draft" :saving="busy" @save-settings="mutate('save')" />
      </template>
      <template v-else>
        <div v-if="page.name !== 'notifications'" class="grove-tabs" role="group" :aria-label="t.fieldCommunity">
          <button v-for="name in ['friends','leaderboard','notifications']" :key="name"
            :data-tab="name" :aria-pressed="tab === name" :disabled="busy" @click="select(name)">
            <img :src="page.icons[name]" alt="">{{ t[name] }}
          </button>
        </div>
        <p v-if="loading" role="status">{{ t.loading }}</p>
        <template v-else-if="failed">
          <p role="alert">{{ t.fieldLoadFailed }}</p>
          <button @click="retryRead">{{ t.fieldReload }}</button>
        </template>
        <template v-else-if="tab === 'leaderboard'">
          <h3 class="grove-ranking">{{ state.lang === 'ru' ? 'Рейтинг игроков' : 'Player rankings' }}
            <span>{{ state.lang === 'ru' ? 'Очки' : 'Points' }}</span>
          </h3>
          <div v-if="!position" class="grove-player">
            <strong>{{ t.fieldYou }} · <bdi>{{ player.name }}</bdi></strong>
            <b>{{ player.rating }}</b>
          </div>
          <div class="stack" v-if="state.leaderboard.length">
            <button v-for="row in state.leaderboard" :key="row.id" class="leaderboard-row grove-name"
              :aria-current="row.id === player.id ? 'true' : undefined"
              @click="showPlayer($event.currentTarget, row)">
              <strong>#{{ row.rank }}</strong>
              <span><bdi>{{ row.name }}</bdi><small class="field-sr">{{ t.fieldPlayerProfile }}</small></span>
              <span>{{ row.rating }}</span>
            </button>
          </div>
          <p v-else>{{ t.fieldNoRanks }}</p>
        </template>
        <template v-else-if="inbox">
          <p v-if="otherFighter" data-other-fighter>{{ otherFighter }}</p>
          <button v-else-if="inbox.challengeRunId && !unavailable" data-resume class="primary" :disabled="busy || stale" @click="mutate('resume', inbox.challengeRunId)">
            {{ t.resumeRun }} · {{ t.modeChallenge }}
          </button>
          <p v-else-if="blocked && (inbox.challengeRunId || inbox.invitations.length || (tab === 'friends' && state.friends.length))">{{ blocked }}</p>
          <article class="grove-invite" v-for="item in inbox.invitations" :key="item.id">
            <span>{{ item.incoming ? t.pendingChallenge : t.fieldSent }}</span>
            <strong dir="auto">{{ item.name }}</strong>
            <template v-if="item.incoming">
              <p v-if="item.busy && !blocked">{{ t.fieldBusy }}</p>
              <div>
                <button class="primary" data-accept :disabled="busy || stale || !!blocked || item.busy" @click="mutate('accept', item.id)">{{ t.acceptChallenge }}</button>
                <button data-decline :disabled="busy || stale" @click="mutate('decline', item.id)">{{ t.declineChallenge }}</button>
              </div>
            </template>
            <p v-else>{{ t.challengeStatus_pending }}</p>
          </article>
          <p v-if="notice === 'fieldFriendFailed'" ref="codeError" role="alert">{{ t.fieldFriendFailed }}</p>
          <p v-if="tab === 'friends'" class="grove-own">{{ t.fieldOwnCode }}</p>
          <template v-if="tab === 'friends'">
            <FriendsScreen :inbox="true" :state="friendForm" :t="friendLabels" :busy="busy"
              @input="notice = ''" @add-friend="mutate('add', $event)" />
            <div class="grove-friend" v-for="friend in state.friends" :key="friend.id">
              <button class="friend-roster-entry grove-name" :disabled="busy" @click="showPlayer($event.currentTarget, friend)">
                <strong dir="auto">{{ friend.name }}</strong>
                <small class="field-sr">{{ t.fieldPlayerProfile }}</small>
              </button>
              <button v-if="canChallenge(friend)" data-send :disabled="busy"
                :aria-label="t.createChallenge + ' · ' + friend.name" @click="mutate('send', friend.id)">
                {{ t.createChallenge }}
              </button>
            </div>
          </template>
          <ActivityFeed v-else-if="activityGroups?.length || !inbox.invitations.length" :activity-groups="activityGroups" :t="feedLabels" />
          <template v-if="stale">
            <p role="alert">{{ t.fieldLoadFailed }}</p>
            <button :disabled="busy" @click="load(false, true)">{{ t.fieldReload }}</button>
          </template>
        </template>
      </template>
      <p v-if="notice && notice !== 'fieldFriendFailed'" ref="feedback"
        :role="notice === 'fieldSaveFailed' ? 'alert' : 'status'">{{ t[notice] }}</p>
    </section>
  `
};
