import { contributionValue } from '../replay/contributions.js';
import { effectLine, fxFor, taggedEffects } from './duel/feedback.js';
import { artifactBitmapPath } from '../artifacts/render.js';

export default {
  name: 'ArenaScene',
  inject: ['replayView', 'arena'],
  emits: ['show-event'],
  props: ['index', 'sheets', 'names', 'event', 'speech', 'motion', 'delay', 'groups'],
  computed: {
    bonuses() { return { left: this.items('left'), right: this.items('right') }; },
    hit() { return this.event?.type === 'action' ? this.event : null; },
    dodged() { return this.hit?.reaction?.kind === 'dodge' && this.hit.damage === 0; },
    ru() { return this.replayView.state.lang === 'ru'; },
    eventLabel() {
      const { actorSide, targetSide, damage, blockedDamage, stunned, state } = this.event;
      const actor = this.names[actorSide];
      const details = [this.replayView.t.journalLog];
      if (this.hit) {
        details.push(actor + (this.ru ? ' атакует' : ' attacks'), this.names[targetSide]);
        if (blockedDamage) details.push((this.ru ? 'Блок ' : 'Block ') + blockedDamage);
        details.push((this.ru ? 'Урон ' : 'Damage ') + damage + ' HP');
        if (stunned && state?.[targetSide]?.currentHealth > 0) details.push(this.replayView.t.artifactFamily_stun);
        details.push(this.quote, ...this.effectLines(this.effects));
      } else {
        details.push(actor + (this.ru ? ' пропускает ход из-за оглушения' : ' skips a turn due to stun'));
      }
      return details.filter(Boolean).join(' · ');
    },
    effects() { return taggedEffects(this.event, this.replayView.state.lang); },
    quote() {
      if (!this.hit) return this.speech?.narration;
      return this.speech?.parts?.find(part => part.kind === 'action')?.text || this.hit.actionName;
    }
  },
  methods: {
    action(side) {
      if (!this.hit) return 'idle';
      if (this.hit.actorSide === side) return 'attack';
      if (this.hit.reaction?.kind === 'dodge') return 'idle';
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
    inspect(e, effect, owner) { this.$emit('show-event', e.currentTarget, this.index, effect, owner); },
    inspectStun(e, side) {
      // A pending stun may belong to a prior hit, including across step boundaries.
      const source = this.arena.logRows.find(row => row.type === 'action' && row.targetSide === side && row.stunned);
      this.$emit('show-event', e.currentTarget, source?.replayIndex ?? this.index);
    },
    effectLines(tags) {
      const { getArtifact, state } = this.replayView;
      return [...new Set(tags.map(tag => effectLine(tag, this.names, getArtifact, state.lang)))];
    },
    received(side) {
      return [...new Set(this.effects.filter(tag => tag.targetSide === side).map(tag => tag.id))];
    },
    effectTitle(id, side) {
      return this.effectLines(this.effects.filter(tag => tag.id === id && tag.targetSide === side)).join(' · ');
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
          effect: this.effects.find(tag => tag.owner === side && tag.sourceArtifactId === item.artifactId),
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
      <div v-for="side in ['left','right']" :key="side" class="arena-lane" :data-side="side" :data-result="result(side)"
        :data-action="action(side)" :data-final="result(side) && sheets[side].finalReady">
        <div class="arena-bonuses">
          <button v-for="(item,i) in bonuses[side].slice(0,2)" :key="i" type="button" aria-haspopup="dialog"
            :aria-label="[names[side], item.name, item.label, item.text].join(' · ')" @click="inspect($event, item.effect, item.effect ? null : side)">
            <img :src="item.icon" :alt="item.name">
            <i class="stat-icon" :data-stat="item.stat" role="img" :aria-label="item.label" :title="item.label"></i>{{ item.text }}
            <b v-if="i === 1 && bonuses[side].length > 2">+{{ bonuses[side].length - 2 }}</b>
          </button>
        </div>
        <div class="arena-outcome">
          <button v-if="event?.type === 'skip' && event.actorSide === side" type="button" class="arena-quote arena-hit"
            :aria-label="eventLabel" aria-haspopup="dialog" @click="inspect">
            {{ quote || (ru ? 'Пропуск хода' : 'Turn skipped') }}
          </button>
          <template v-else-if="hit?.targetSide === side">
            <button v-if="hit.blockedDamage || (!hit.damage && !dodged)" type="button" class="arena-block"
              :class="{ 'arena-hit arena-loss': !hit.damage && !dodged }" :aria-label="eventLabel" aria-haspopup="dialog" @click="inspect">
              <i aria-hidden="true"></i>{{ hit.blockedDamage || 0 }}
            </button>
            <button v-if="hit.damage || dodged" type="button" class="arena-loss arena-hit"
              :aria-label="eventLabel" aria-haspopup="dialog" @click="inspect">
              <span>{{ dodged ? '0' : '−' + hit.damage }}</span>
            </button>
          </template>
        </div>
        <div class="arena-tags">
          <button v-for="id in received(side)" :key="id" type="button" :data-effect="id"
            :aria-label="effectTitle(id,side)" aria-haspopup="dialog" @click="inspect($event, { id, targetSide: side })"><i aria-hidden="true"></i></button>
          <button v-if="stunned(side)" type="button" class="arena-stunned" aria-haspopup="dialog"
            :aria-label="names[side] + ' · ' + replayView.t.artifactFamily_stun" @click="inspectStun($event,side)"
            :data-new-stun="hit?.targetSide === side && hit.stunned">
            <i class="stat-icon" data-stat="stunChance" aria-hidden="true"></i>
          </button>
        </div>
        <div class="arena-actor">
          <div class="arena-sprite" :style="spriteStyle(side)"></div>
          <svg :data-active="active(side)" class="arena-fx" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
            <g data-fx="guard">
              <path d="M25 14 Q-12 52 24 93 Q1 54 25 14Z" fill="#40cfe5" stroke="#55e4f6" stroke-width="2"/>
              <path d="M26 13 Q-5 53 24 93 Q3 54 26 13Z" fill="#f3ffff"/>
            </g>
            <g data-fx="contact">
              <g v-if="hit?.reaction?.kind === 'attack'" fill="#fff5aa" stroke="#ffb02e" stroke-width="1">
                <path d="M5 10 10 49 5 97 0 49Z M-35 56 5 51 46 56 5 61Z"/>
                <circle cx="5" cy="56" r="24" fill="none" stroke="#ffe88a" stroke-width="2"/>
              </g>
              <path d="M4 50 -11 29 7 45 15 34 12 49 29 45 14 56 26 73 9 64 1 83 0 65 -21 71 -5 57 -19 48Z" fill="#ffb448" stroke="#fff094" stroke-width="1.5"/>
              <path d="M5 51 -3 39 8 51 18 49 11 56 16 65 6 60 2 70 2 60 -10 64 1 55 -7 52Z" fill="#fffdf3"/>
            </g>
            <g v-if="received(side).includes('burn')" data-fx="burn" fill="#ff7a28" stroke="#ae3717" stroke-width="1">
              <path d="M87 71Q77 68 84 54L85 59Q91 53 88 43Q107 66 87 71Z"/>
              <path d="M87 69Q83 65 90 55Q97 67 87 69Z" fill="#fff891" stroke="none"/>
              <path d="M100 48Q94 45 103 34Q107 46 100 48ZM73 58Q69 53 76 48Q79 55 73 58Z" fill="#ffb53b"/>
              <path d="M80 38l3-6 2 6-3 3ZM96 25l2-5 2 5-2 2Z" fill="#fff4a8" stroke="#ff972c"/>
            </g>
            <g v-if="received(side).includes('freeze')" data-fx="freeze" stroke-linejoin="round">
              <path d="M17 91L8 68 20 73 24 56 32 70 30 88 42 79 38 96ZM61 96L66 82 71 87 77 65 82 82 94 74 87 93Z" fill="#69cafa" stroke="#275f92" stroke-width="2"/>
              <path d="M9 69L19 75 22 88ZM24 57L31 70 23 75ZM29 90L41 80 37 94ZM71 90L77 66 78 82ZM81 90L93 75 87 89Z" fill="#efffff"/>
              <path d="M15 54l2-5 2 5-2 4ZM84 62l3-6 2 6-2 4Z" fill="#dbffff"/>
              <path d="M15 92Q46 102 87 93" stroke="#a1efff" fill="none" stroke-width="2"/>
            </g>
            <g v-if="received(side).includes('biostasis')" data-fx="biostasis" fill="none" stroke-linecap="round">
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
