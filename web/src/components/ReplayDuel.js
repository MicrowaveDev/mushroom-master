import { ReplayDuel as CoreReplayDuel } from '@microwavedev/backpack-game-core/vue/components';
import { FighterCard } from './FighterCard.js';
import { ArtifactGridBoard } from './ArtifactGridBoard.js';
import { prepareGridProps } from '../composables/loadout-projection.js';
import { replayFighterEffects } from '../replay/effects.js';
import { contributionValue, replayContributions } from '../replay/contributions.js';
import { artifactVisualClassification } from '../../../app/shared/artifact-visual-classification.js';

export const ReplayDuel = {
  components: { CoreReplayDuel, FighterCard, ArtifactGridBoard },
  inject: { arena: { default: false } },
  props: {
    leftFighter: { type: Object, default: () => ({}) },
    rightFighter: { type: Object, default: () => ({}) },
    renderArtifactFigure: { type: Function, default: null },
    getArtifact: { type: Function, default: null },
    actingSide: { type: String, default: '' },
    activeEvent: { type: Object, default: null },
    activeReplayState: { type: Object, default: null },
    replayIndex: { type: Number, default: 0 },
    statusText: { type: String, default: '' },
    replaySpeed: { type: Number, default: 1 },
    speedOptions: Array,
    speedBoost: { type: Number, default: 1 },
    lang: { type: String, default: 'en' }
  },
  emits: ['set-speed'],
  computed: {
    // Project both sides' loadouts through the unified renderer so the
    // battle grid matches the prep grid exactly — same bag colours, same
    // mask gaps, same alongside packing. Skipping this step renders raw
    // DB rows where bagged items collide with base-grid items at (0, 0)
    // and bag rows render off-grid at (-1, -1).
    leftGridProps() {
      return this.gridPropsFor(this.leftFighter);
    },
    rightGridProps() {
      return this.gridPropsFor(this.rightFighter);
    },
    leftRoleSummary() {
      return this.roleSummaryFor(this.leftFighter);
    },
    rightRoleSummary() {
      return this.roleSummaryFor(this.rightFighter);
    },
    leftVisualEffects() {
      return this.visualEffectsFor('left');
    },
    rightVisualEffects() {
      return this.visualEffectsFor('right');
    },
    activeAttributionGroups() {
      return this.arena?.sheets ? [] : replayContributions(this.activeEvent, this.getArtifact, this.lang);
    },
    healthLoss() {
      return this.arena?.healthLoss;
    },
    allowNormalSpeed() {
      return !!this.arena?.sheets && !this.arena.finished;
    },
    displayedSpeeds() {
      if (!this.allowNormalSpeed) return this.speedOptions;
      const hint = this.arena.ru ? 'нажмите ещё раз для 1×' : 'press again for 1×';
      return [2, 4, 8].map(speed => ({
        speed, label: speed + '×' + (speed === this.replaySpeed ? ' · ' + hint : '')
      }));
    },
    replayLabels() {
      return {
        leftRoles: 'Left loadout roles',
        rightRoles: 'Right loadout roles',
        attribution: 'Artifact attribution',
        speedBoost: 'Long battle speed boost'
      };
    }
  },
  methods: {
    healthStyle(side) {
      if (this.healthLoss?.side !== side) return null;
      const { previous } = this.healthLoss;
      return {
        '--hp-duration': this.arena.timing.delay + 'ms',
        '--hp-before': 100 * previous.currentHealth / previous.maxHealth + '%'
      };
    },
    gridPropsFor(fighter) {
      if (!fighter?.loadout || !this.getArtifact) return null;
      const items = fighter.loadout.items || [];
      const bagIds = new Set(
        items.filter((i) => this.getArtifact(i.artifactId)?.family === 'bag').map((i) => i.artifactId)
      );
      return prepareGridProps(items, bagIds, this.getArtifact);
    },
    roleSummaryFor(fighter) {
      if (!fighter?.loadout || !this.getArtifact) return [];
      const counts = new Map();
      const items = fighter.loadout.items || [];
      for (const item of items) {
        if (item.x < 0 || item.y < 0) continue;
        const artifact = this.getArtifact(item.artifactId);
        if (!artifact) continue;
        const visual = artifactVisualClassification(artifact);
        counts.set(visual.role.id, {
          role: visual.role,
          count: (counts.get(visual.role.id)?.count || 0) + 1
        });
      }
      return ['damage', 'armor', 'stun', 'bag']
        .map((roleId) => counts.get(roleId))
        .filter(Boolean);
    },
    visualEffectsFor(side) {
      return replayFighterEffects({
        event: this.activeEvent,
        side,
        replayState: this.activeReplayState,
        replayIndex: this.replayIndex,
        lang: this.lang
      });
    },
    attributionValueText(group) {
      return contributionValue(group.key, group.total);
    }
  },
  template: `
    <core-replay-duel
      :left-fighter="leftFighter"
      :right-fighter="rightFighter"
      :acting-side="actingSide"
      :status-text="statusText"
      :replay-speed="replaySpeed"
      :speed-boost="arena?.sheets ? 1 : speedBoost"
      :speed-options="displayedSpeeds"
      :left-grid-props="leftGridProps"
      :right-grid-props="rightGridProps"
      :left-role-summary="leftRoleSummary"
      :right-role-summary="rightRoleSummary"
      :left-visual-effects="leftVisualEffects"
      :right-visual-effects="rightVisualEffects"
      :attribution-groups="activeAttributionGroups"
      :labels="replayLabels"
      @set-speed="$emit('set-speed', allowNormalSpeed && $event === replaySpeed ? 1 : $event)"
    >
      <template v-if="arena" #speed-icon="{ item }">{{ item.speed }}×</template>
      <template #fighter="{ fighter, side, acting, visualEffects }">
        <article v-if="arena?.sheets" class="arena-hud" :class="'fighter--' + side" :style="[fighter.bubbleStyle, healthStyle(side)]">
          <div class="arena-face"><img class="fighter-portrait" :src="fighter.imagePath" :alt="fighter.nameText"></div>
          <strong class="fighter-name">{{ arena.nickname(side) }}</strong>
          <span class="arena-role" :data-side="side">{{ arena.role(side) }}</span>
          <template v-if="activeReplayState?.[side]" :key="replayIndex">
            <span class="fighter-hp">
              <span v-if="healthLoss?.side === side" class="arena-hp-before">{{ healthLoss.previous.currentHealth }}/{{ healthLoss.previous.maxHealth }} HP</span>
              <span>{{ activeReplayState[side].currentHealth }}/{{ activeReplayState[side].maxHealth }} HP</span>
            </span>
            <span v-if="activeReplayState[side].maxHealth" class="fighter-hp-meter" aria-hidden="true">
              <span v-if="healthLoss?.side === side" class="arena-hp-trail"></span>
              <span :style="{ '--hp-after': 100 * activeReplayState[side].currentHealth / activeReplayState[side].maxHealth + '%' }"></span>
            </span>
          </template>
        </article>
        <fighter-card v-else
          :mushroom="fighter.mushroom"
          :image-path="fighter.imagePath"
          :name-text="fighter.nameText"
          :health-text="fighter.healthText"
          :speech-text="fighter.speechText"
          :speech-parts="fighter.speechParts"
          :render-artifact-figure="renderArtifactFigure"
          :get-artifact="getArtifact"
          :acting="acting"
          :side="side"
          :bubble-style="fighter.bubbleStyle"
          :visual-effects="visualEffects"
          :hide-loadout="true"
        />
      </template>
      <template #loadout-grid="{ gridProps }">
        <artifact-grid-board
          v-if="gridProps && renderArtifactFigure"
          variant="inventory"
          class="fighter-inline-inventory"
          :items="gridProps.items"
          :bag-rows="gridProps.bagRows"
          :total-rows="gridProps.totalRows"
          :render-artifact-figure="renderArtifactFigure"
          :get-artifact="getArtifact"
        />
      </template>
    </core-replay-duel>
  `
};
