import { artifactBitmapPath } from '../artifacts/render.js';

export default {
  name: 'ArenaScene',
  inject: ['replayView'],
  props: ['sheets', 'event', 'speech', 'motion', 'delay', 'groups', 'pendingStuns'],
  computed: {
    bonuses() { return { left: this.items('left'), right: this.items('right') }; },
    hit() { return this.event?.type === 'action' ? this.event : null; },
    stun() { return this.hit?.stunned && this.hit.state?.[this.hit.targetSide]?.currentHealth > 0; }
  },
  methods: {
    spriteStyle(sheet) {
      return { backgroundImage: 'url("' + sheet.src + '")' };
    },
    items(side) {
      return this.groups.filter(group => (group.key === 'armor' ? this.hit.targetSide : this.hit.actorSide) === side)
        .flatMap(group => group.items.map(item => ({
          icon: artifactBitmapPath(this.replayView.getArtifact(item.artifactId)),
          name: item.name, text: group.label + ' +' + item.value + (group.key === 'stunChance' ? '%' : '')
        })));
    }
  },
  template: `
    <div class="arena-scene" :data-motion="motion" :style="{ '--duration': delay + 'ms' }">
      <div v-for="side in ['left','right']" :key="side" class="arena-lane" :data-side="side"
        :data-action="hit ? (hit.actorSide === side ? 'attack' : hit.blockedDamage ? 'guard' : 'recoil') : 'idle'">
        <div class="arena-talk">
          <span v-if="speech?.side === side" class="arena-quote">{{ speech.narration }}</span>
          <strong v-if="pendingStuns.includes(side) || (hit?.targetSide === side && stun)">{{ replayView.t.artifactFamily_stun }}</strong>
        </div>
        <div class="arena-bonuses">
          <span v-for="(item,i) in bonuses[side].slice(0,2)" :key="i">
            <img :src="item.icon" :alt="item.name">{{ item.text }}
          </span>
          <b v-if="bonuses[side].length > 2">+{{ bonuses[side].length - 2 }}</b>
        </div>
        <strong v-if="hit?.targetSide === side" class="arena-loss">{{ side === 'right' ? '→' : '←' }} −{{ hit.damage }}</strong>
        <div class="arena-actor"><div class="arena-sprite" :style="spriteStyle(sheets[side])"></div></div>
      </div>
    </div>
  `
};
