import { contributionValue } from '../replay/contributions.js';
import { effectLine, fxFor, taggedEffects } from './duel/feedback.js';
import { artifactBitmapPath } from '../artifacts/render.js';

export default {
  name: 'ArenaScene',
  inject: ['replayView'],
  emits: ['show-event'],
  props: ['index', 'sheets', 'names', 'event', 'speech', 'motion', 'delay', 'groups'],
  computed: {
    bonuses() { return { left: this.items('left'), right: this.items('right') }; },
    hit() { return this.event?.type === 'action' ? this.event : null; },
    ru() { return this.replayView.state.lang === 'ru'; },
    outcome() {
      if (!this.hit) return '';
      return this.hit.damage > 0 ? '−' + this.hit.damage : (this.ru ? 'Блок' : 'Block');
    },
    partialBlock() {
      if (!(this.hit?.damage > 0 && this.hit.blockedDamage > 0)) return '';
      return (this.ru ? 'Блок ' : 'Block ') + this.hit.blockedDamage;
    },
    eventLabel() {
      const { actorSide, targetSide, damage, blockedDamage, stunned, state } = this.event;
      const actor = this.names[actorSide];
      const details = [this.replayView.t.journalLog];
      if (this.hit) {
        details.push(actor + (this.ru ? ' атакует' : ' attacks'), this.names[targetSide]);
        if (blockedDamage) details.push((this.ru ? 'Блок ' : 'Block ') + blockedDamage);
        details.push((this.ru ? 'Урон ' : 'Damage ') + damage + ' HP');
        if (stunned && state?.[targetSide]?.currentHealth > 0) details.push(this.replayView.t.artifactFamily_stun);
        details.push(...this.counters);
      } else {
        details.push(actor + (this.ru ? ' пропускает ход из-за оглушения' : ' skips a turn due to stun'));
      }
      return details.join(' · ');
    },
    effects() { return taggedEffects(this.event, this.replayView.state.lang); },
    counters() {
      const { getArtifact, state } = this.replayView;
      const lines = this.effects.filter(tag => tag.trigger === 'block')
        .map(tag => effectLine(tag, this.names, getArtifact, state.lang));
      return [...new Set(lines)];
    },
    quote() {
      return this.speech?.parts?.find(part => part.kind === 'action')?.text || this.speech?.narration;
    }
  },
  methods: {
    action(side) {
      if (!this.hit) return 'idle';
      if (this.hit.actorSide === side) return 'attack';
      if (!this.hit.damage) return 'block';
      return this.hit.blockedDamage ? 'guard' : 'recoil';
    },
    result(side) {
      if (this.event?.type !== 'battle_end') return null;
      if (!this.event.winnerSide) return 'draw';
      return this.event.winnerSide === side ? 'win' : 'loss';
    },
    active(side) {
      return this.motion === 'full' ? fxFor(this.event, side, this.effects).join(' ') : '';
    },
    effectText(side) {
      return [...new Set(this.effects.filter(tag => tag.trigger === 'hit' && tag.targetSide === side).map(tag => tag.label))].join(' · ');
    },
    stunned(side) {
      const state = this.event?.state?.[side];
      return this.event?.type !== 'battle_end' && state?.currentHealth > 0 && state.stunned === true;
    },
    spriteStyle(side) {
      const sheet = this.sheets[side];
      const result = this.result(side);
      if (result && sheet.finalReady) {
        return {
          backgroundImage: 'url("' + sheet.finals + '")',
          backgroundSize: '300% 100%',
          backgroundPosition: { win: '0% 0', loss: '50% 0', draw: '100% 0' }[result]
        };
      }
      return { backgroundImage: 'url("' + sheet.src + '")' };
    },
    items(side) {
      if (!this.hit) return [];
      return this.groups.filter(group => (group.key === 'armor' ? this.hit.targetSide : this.hit.actorSide) === side)
        .flatMap(group => group.items.map(item => ({
          icon: artifactBitmapPath(this.replayView.getArtifact(item.artifactId)),
          name: item.name,
          stat: group.key,
          label: group.label,
          text: contributionValue(group.key, item.value)
        })));
    }
  },
  template: `
    <div class="arena-scene" :data-event="event?.type" :data-intro="event?.type === 'battle_start' && motion !== 'still'" :data-motion="motion" :style="{ '--duration': delay + 'ms' }">
      <div v-if="counters.length" class="arena-response">
        <strong v-for="line in counters" :key="line">{{ line }}</strong>
      </div>
      <div v-for="side in ['left','right']" :key="side" class="arena-lane" :data-side="side" :data-result="result(side)"
        :data-action="action(side)" :data-final="result(side) && sheets[side].finalReady">
        <div class="arena-tags" v-if="effectText(side)">{{ effectText(side) }}</div>
        <div class="arena-talk">
          <button v-if="event?.type === 'skip' && event.actorSide === side" type="button" class="arena-quote arena-hit"
            :aria-label="eventLabel" aria-haspopup="dialog" @click="$emit('show-event', $event.currentTarget, index)">
            {{ quote || (ru ? 'Пропуск хода' : 'Turn skipped') }}
          </button>
          <span v-else-if="speech?.side === side" class="arena-quote">{{ quote }}</span>
          <span v-if="partialBlock && hit.targetSide === side && !stunned(side) && !effectText(side) && speech?.side !== side"
            class="arena-block">{{ partialBlock }}</span>
          <strong v-if="stunned(side)" :data-new-stun="hit?.targetSide === side && hit.stunned">{{ replayView.t.artifactFamily_stun }}</strong>
        </div>
        <div class="arena-bonuses">
          <span v-for="(item,i) in bonuses[side].slice(0,2)" :key="i">
            <img :src="item.icon" :alt="item.name">
            <i class="stat-icon" :data-stat="item.stat" role="img" :aria-label="item.label" :title="item.label"></i>{{ item.text }}
            <b v-if="i === 1 && bonuses[side].length > 2">+{{ bonuses[side].length - 2 }}</b>
          </span>
        </div>
        <button v-if="hit?.targetSide === side" type="button" class="arena-loss arena-hit"
          :aria-label="eventLabel" aria-haspopup="dialog" @click="$emit('show-event', $event.currentTarget, index)">
          <span>{{ outcome }}</span>
        </button>
        <div class="arena-actor">
          <div class="arena-sprite" :style="spriteStyle(side)"></div>
          <svg :data-active="active(side)" class="arena-fx" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
            <g data-fx="guard">
              <path d="M25 14 Q-12 52 24 93 Q1 54 25 14Z" fill="#40cfe5" stroke="#55e4f6" stroke-width="2"/>
              <path d="M26 13 Q-5 53 24 93 Q3 54 26 13Z" fill="#f3ffff"/>
            </g>
            <g data-fx="contact">
              <path d="M4 50 -11 29 7 45 15 34 12 49 29 45 14 56 26 73 9 64 1 83 0 65 -21 71 -5 57 -19 48Z" fill="#ffb448" stroke="#fff094" stroke-width="1.5"/>
              <path d="M5 51 -3 39 8 51 18 49 11 56 16 65 6 60 2 70 2 60 -10 64 1 55 -7 52Z" fill="#fffdf3"/>
            </g>
            <g data-fx="burn" fill="#ff7a28" stroke="#ae3717" stroke-width="1">
              <path d="M87 71Q77 68 84 54L85 59Q91 53 88 43Q107 66 87 71Z"/>
              <path d="M87 69Q83 65 90 55Q97 67 87 69Z" fill="#fff891" stroke="none"/>
              <path d="M100 48Q94 45 103 34Q107 46 100 48ZM73 58Q69 53 76 48Q79 55 73 58Z" fill="#ffb53b"/>
              <path d="M80 38l3-6 2 6-3 3ZM96 25l2-5 2 5-2 2Z" fill="#fff4a8" stroke="#ff972c"/>
            </g>
            <g data-fx="freeze" stroke-linejoin="round">
              <path d="M17 91L8 68 20 73 24 56 32 70 30 88 42 79 38 96ZM61 96L66 82 71 87 77 65 82 82 94 74 87 93Z" fill="#69cafa" stroke="#275f92" stroke-width="2"/>
              <path d="M9 69L19 75 22 88ZM24 57L31 70 23 75ZM29 90L41 80 37 94ZM71 90L77 66 78 82ZM81 90L93 75 87 89Z" fill="#efffff"/>
              <path d="M15 54l2-5 2 5-2 4ZM84 62l3-6 2 6-2 4Z" fill="#dbffff"/>
              <path d="M15 92Q46 102 87 93" stroke="#a1efff" fill="none" stroke-width="2"/>
            </g>
            <g data-fx="biostasis" fill="none" stroke-linecap="round">
              <path d="M19 71C-4 90 87 93 86 74 M83 69C106 89 12 103 15 81" stroke="#74448e" stroke-width="4"/>
              <path d="M19 71C-4 90 87 93 86 74" stroke="#ffd5fa" stroke-width="2"/>
              <path d="M83 69C106 89 12 103 15 81" stroke="#efd6ff" stroke-width="2"/>
              <path d="M33 87l3-5 3 5-3 4ZM69 86l3-6 3 6-3 4Z" fill="#fff9f9"/>
            </g>
          </svg>
        </div>
      </div>
    </div>
  `
};
