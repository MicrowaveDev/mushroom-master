import { RecapFrame, recapFrames, defaultFrame } from './RecapFrame.js';

export const RecapFramePreview = {
  name:'RecapFramePreview',
  components:{ RecapFrame },
  props:{ locale:{ type:String, default:'en' } },
  data:() => ({ frames:recapFrames, selected:defaultFrame, fallback:null }),
  computed:{
    caption() { return this.locale === 'ru' ? 'Примерка' : 'Preview'; },
    notice() {
      const plain = this.fallback === 'plain';
      return this.locale === 'ru'
        ? (plain ? 'Без декора' : 'Вместо неё — Грибная кромка')
        : (plain ? 'Plain border' : 'Showing Mushroom Edge instead');
    }
  },
  template:`
    <section class="recap-fitting">
      <RecapFrame ref="frame" :frame-id="selected" @fallback="fallback=$event"><slot/></RecapFrame>
      <select ref="choices" v-model="selected" :aria-label="locale==='ru' ? 'Рамка окна итогов' : 'Results window frame'">
        <option v-for="item in frames" :key="item.id" :value="item.id">{{ caption }} · {{ item[locale] }}</option>
      </select>
      <div role="status">
        <button v-if="fallback" @click="$refs.choices.focus(); $refs.frame.retry()">
          {{ notice }} · {{ locale==='ru' ? 'Повторить' : 'Retry' }}
        </button>
      </div>
    </section>`
};
