import { AchievementBadge, SeasonRankEmblem } from '@microwavedev/backpack-game-core/vue/components';
import { replayLoadResultViewState } from '@microwavedev/backpack-game-core/client-view-model';
import { reactive, onBeforeUnmount } from 'vue/dist/vue.esm-bundler.js';
import { ProfileScreen } from '../pages/ProfileScreen.js';
import { RunSummaryScreen } from '../pages/RunSummaryScreen.js';
import { ReplayScreen } from '../pages/ReplayScreen.js';
import { useReplay } from '../composables/useReplay.js';
import { createMushroomGameApiClient } from '../api.js';
import { journalCopy } from './journal-copy.js';
if (import.meta.env?.DEV || import.meta.env?.MODE === 'home-field-test' || import.meta.env?.MODE === 'closed-pilot') {
  import('./field-journal.css');
}

export const FieldJournal = {
  components: { ProfileScreen, AchievementBadge, SeasonRankEmblem },
  props: ['state', 't', 'getMushroom', 'portraitPosition', 'describeRun', 'stats', 'status', 'journey'],
  emits: ['journey', 'record'],
  data() {
    return { icon: new URL('./woodland/journal.png', import.meta.url).href, tab: 'Overview', mode: '', opened: { Overview: true } };
  },
  computed: {
    copy() { return journalCopy(this.state.lang); },
    runs() {
      return (this.state.bootstrap.gameRunHistory || [])
        .filter(run => !this.mode || run.mode === this.mode)
        .map(run => ({ id: run.id, ...this.describeRun(run) }));
    }
  },
  template: `
    <div class="field-record">
      <div role="group" :aria-label="t.fieldJournal">
        <button v-for="key in ['Overview','Season','Awards','History']" :key="key"
          :data-testid="'journal-' + key" :aria-pressed="tab === key"
          @click="opened[key] = true; tab = key">{{ t['journal' + key] }}</button>
      </div>
      <ProfileScreen :state="state" :t="t" :get-mushroom="getMushroom" :portrait-position="portraitPosition">
        <template #content="model">
          <section v-show="tab === 'Overview'" class="field-scroll" :aria-label="t.journalOverview">
            <div id="field-stats">
              <p>{{ t.homeFieldDrawerStats }} · {{ status }}</p>
              <div class="field-values">
                <div v-for="key in ['wins','draws','losses']" :key="key"><b>{{ stats[key] || 0 }}</b>{{ t[key] }}</div>
              </div>
              <button @click="$emit('journey', $event.currentTarget)">{{ journey }}</button>
            </div>
            <div class="journal-row profile-header">
              <img :src="icon" alt="">
              <div><h3>{{ model.playerName }}</h3><small v-if="model.playerHandle">#{{ model.playerHandle }}</small></div>
              <button :aria-label="model.shareState ? t.shareProfileCopied : t.shareProfile" @click="model.shareProfile">{{ model.shareState ? t.shareProfileCopied : copy.share }}</button>
            </div>
            <h4>{{ t.profileCharacters }}</h4>
            <p v-if="!model.playedCharacters.length" class="profile-characters--empty">{{ t.profileCharactersEmpty }}</p>
            <details v-for="hero in model.playedCharacters" :key="hero.id">
              <summary tabindex="0" class="journal-row">
                <img class="forest-portrait" :src="hero.portraitUrl" alt="">
                <div><strong class="profile-character-name">{{ hero.name }}</strong><br>{{ t.level }} {{ hero.level }}</div>
                <span>{{ hero.winRate }}%<br><small>{{ t.runWinRate }}</small></span>
              </summary>
              <p>{{ t.wins }} {{ hero.wins }} · {{ t.losses }} {{ hero.losses }} · {{ t.draws }} {{ hero.draws }}</p>
              <p>{{ hero.levelCurrent }} / {{ hero.isMaxLevel ? 'MAX' : hero.levelNext }} · {{ hero.passiveName }}</p>
              <p>{{ hero.passiveDescription }}</p>
            </details>
          </section>
          <section v-if="opened.Season" v-show="tab === 'Season'" class="field-scroll" tabindex="0" :aria-label="t.journalSeason">
            <div class="journal-row journal-rank">
              <SeasonRankEmblem :rank-id="model.season.id" :size="56" />
              <div><h3>{{ model.season.name }}</h3><strong>{{ copy.points(model.season.totalPoints) }}</strong></div>
            </div>
            <progress max="100" :value="model.season.progress" :aria-label="t.seasonLevel"></progress>
            <strong>{{ model.season.isMax ? t.seasonMaxLevel : copy.next(model.season.pointsToNext, model.season.nextName) }}</strong>
            <p>{{ t.seasonPeakRank }} · {{ model.season.peakName }} · {{ copy.points(model.season.peakPoints) }}</p>
            <p>{{ t.seasonRulesHint }}</p>
            <details>
              <summary class="journal-row"><strong>{{ copy.theme }} · {{ model.season.seasonName }}</strong></summary>
              <p>{{ model.season.seasonTheme }}</p>
            </details>
          </section>
          <section v-if="opened.Awards" v-show="tab === 'Awards'" class="field-scroll" tabindex="0" :aria-label="t.achievementJournal">
            <p v-if="!state.bootstrap.season?.achievements?.length">{{ t.achievementEmpty }}</p>
            <details v-for="group in model.groups" :key="group.id" :open="group.id === 'season'">
              <summary tabindex="0" class="journal-row">
                <img v-if="group.portraitUrl" :src="group.portraitUrl" alt="" class="forest-portrait">
                <AchievementBadge v-else :achievement="group.achievements[0]" size="large" />
                <strong>{{ group.id === 'general' ? t.journalGeneral : group.title }}</strong>
                <span>{{ model.countGroup(group).earned }} / {{ model.countGroup(group).total }}</span>
              </summary>
              <article v-for="award in group.achievements" :key="award.id" class="journal-row" :data-earned="award.earned">
                <AchievementBadge :achievement="award" size="large" />
                <div>{{ award.name }} · {{ award.earned ? t.journalEarned : t.achievementLocked }}
                  <p v-if="award.earned">{{ award.lore }}</p>
                </div>
              </article>
            </details>
          </section>
        </template>
      </ProfileScreen>
      <template v-if="opened.History">
        <select v-show="tab === 'History'" v-model="mode" :aria-label="t.runHistory">
          <option value="">{{ t.journalAll }}</option>
          <option value="solo">{{ t.modeSolo }}</option>
          <option value="challenge">{{ t.modeChallenge }}</option>
        </select>
        <section v-show="tab === 'History'" class="field-scroll" data-testid="journal-list" :aria-label="t.runHistory">
          <p v-if="!runs.length">{{ t.noGameRunsYet }}</p>
          <button v-for="run in runs" :key="run.id" class="journal-row" :data-run="run.id"
            @click="$emit('record', run.id, $event.currentTarget)">
            <img v-if="run.ourImage" class="forest-portrait" :src="run.ourImage" alt="">
            <span>{{ run.ourName }}<small>{{ run.modeLabel }} · {{ run.dateLabel }}</small></span>
            <span class="journal-score"><b>{{ run.wins }} : {{ run.losses }}</b>{{ run.outcomeLabel }}</span>
          </button>
        </section>
      </template>
    </div>
  `
};

// The core owns fighter projection, timeline and event formatting. Keep this
// standalone viewer detached from active run rewards and continuation.
const JournalLayout = {
  props: ['logRows', 'finished', 'continueLabel'],
  emits: ['go-results', 'select-log-row', 'toggle-result'],
  inject: ['logLabel', 'bagLabel'],
  data() { return { bags: false, log: false }; },
  inheritAttrs: false,
  methods: {
    toggleBags() {
      this.bags = !this.bags;
      if (this.bags) this.$nextTick(() => this.$el.querySelector('.duel-loadout-side')?.scrollIntoView({ block: 'nearest' }));
    }
  },
  template: `
    <div class="journal-duel" :class="{ 'show-bags': bags }">
      <slot name="battle-stage" />
      <p class="journal-event">{{ logRows[0]?.text }}</p>
      <button v-if="finished" class="squad-gold" data-testid="journal-home" @click="$emit('go-results')">{{ continueLabel }}</button>
      <div class="journal-tools">
        <button :aria-expanded="bags" @click="toggleBags">{{ bagLabel }}</button>
        <button :aria-expanded="log" @click="log = !log">{{ logLabel }}</button>
      </div>
      <section v-if="log" tabindex="0" :aria-label="logLabel">
        <ol data-testid="battle-log">
          <li v-for="row in logRows" :key="row.replayIndex">{{ row.text }}</li>
        </ol>
      </section>
    </div>
  `
};

export const JournalDetail = {
  components: { RunSummaryScreen, ReplayScreen },
  props: ['page', 'state', 't', 'actions', 'getMushroom', 'portraitPosition', 'getArtifact'],
  emits: ['play', 'home', 'focus-start'],
  provide() { return { logLabel: this.t.journalLog, bagLabel: this.t.backpack }; },
  setup(props) {
    const view = reactive({ lang: props.state.lang, bootstrap: { ...props.state.bootstrap } });
    const replay = useReplay(view, null, props.getMushroom);
    onBeforeUnmount(replay.stopReplay);
    return { view, replay: reactive(replay), layout: JournalLayout };
  },
  data() { return { loading: true, failed: false }; },
  computed: {
    // Keep the complete narration in the current event and expanded log.
    speech() {
      const speech = this.replay.activeSpeech;
      const action = speech?.parts.find(part => part.kind === 'action');
      return action ? { ...speech, parts: [action] } : speech;
    }
  },
  mounted() { this.load(); },
  beforeUnmount() { this.disposed = true; },
  methods: {
    async load() {
      if (this.failed) this.$emit('focus-start');
      this.loading = true;
      this.failed = false;
      try {
        const api = createMushroomGameApiClient(this.state.sessionKey);
        const id = this.page.entry;
        if (this.page.name === 'record') {
          const run = await api.getRoute('gameRun', { gameRunId: id });
          if (!run?.players?.some(p => p.playerId === this.view.bootstrap.player.id)) throw Error();
          this.view.gameRunSummary = run;
        } else {
          const battle = await api.getRoute('battle', { battleId: id });
          if (this.disposed) return;
          if (!battle?.events?.length || !battle.snapshots?.left || !battle.snapshots?.right) throw Error();
          Object.assign(this.view, replayLoadResultViewState(battle, { settings: this.view.bootstrap.settings }));
          this.replay.autoplayReplay();
        }
      } catch {
        this.failed = true;
      } finally {
        this.loading = false;
      }
    }
  },
  template: `
    <p v-if="loading" role="status">{{ t.loading }}</p>
    <template v-else-if="failed">
      <p role="alert">{{ t.journalError }}</p>
      <button @click="load">{{ t.journalRetry }}</button>
    </template>
    <RunSummaryScreen v-else-if="page.name === 'record'" :state="view" :t="t"
      :get-mushroom="getMushroom" :portrait-position="portraitPosition">
      <template #content="{ summary }">
        <div class="journal-row" data-testid="run-summary">
          <img v-if="summary.character" :src="summary.character.imageSrc" class="forest-portrait" alt="">
          <div><h3>{{ summary.outcome.label }}</h3>{{ summary.character?.name }}</div>
        </div>
        <div class="field-values">
          <div v-for="item in summary.stats" :key="item.key"><b>{{ item.value }}</b>{{ item.key === 'losses' ? t.losses : item.label }}</div>
        </div>
        <section class="field-scroll" :aria-label="summary.roundsTitle">
          <p v-if="!summary.rounds.length">{{ t.journalEmpty }}</p>
          <button v-for="round in summary.rounds" :key="round.key" class="journal-row" :data-round="round.battleId"
            @click="$emit('play', round.battleId, $event.currentTarget)">
            <span>{{ round.numberLabel }} · {{ round.outcomeLabel }}</span><span>{{ t.watchReplay }}</span>
          </button>
        </section>
      </template>
    </RunSummaryScreen>
    <ReplayScreen v-else :layout="layout" :state="view" :t="t" v-bind="actions.replay"
      :get-mushroom="getMushroom" :get-artifact="getArtifact" :active-event="replay.activeEvent"
      :active-speech="speech" :battle-status-text="replay.battleStatusText"
      :replay-finished="replay.replayFinished" :active-replay-state="replay.activeReplayState"
      :visible-replay-events="replay.visibleReplayEvents" :long-battle-speed-boost="replay.longBattleSpeedBoost"
      @go-results="$emit('home')" @set-speed="replay.setReplaySpeed" />
  `
};
