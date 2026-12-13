import './recap-frame.css';

export const defaultFrame = 'frame.mushroom_edge';
export const recapFrames = [
  { id:defaultFrame, art:'C', ru:'Грибная кромка', en:'Mushroom Edge',
    src:new URL('./woodland/frames/C.png', import.meta.url).href },
  { id:'frame.mycelium', art:'A', ru:'Мицелий', en:'Mycelium',
    src:new URL('./woodland/frames/A.png', import.meta.url).href },
  { id:'frame.amber_leaves', art:'B', ru:'Листья и янтарь', en:'Amber Leaves',
    src:new URL('./woodland/frames/B.png', import.meta.url).href }
];

// Keep the slot mounted through image failures and preference changes.
export const RecapFrame = {
  name:'RecapFrame',
  props:{ frameId:{ type:String, default:defaultFrame } },
  emits:['fallback'],
  data:() => ({ failed:[], ready:false }),
  computed:{
    frame() {
      const available = id => recapFrames.find(f => f.id === id && !this.failed.includes(id));
      return available(this.frameId) || available(defaultFrame);
    }
  },
  watch:{ frameId:'retry' },
  methods:{
    retry() {
      this.failed = [];
      this.ready = false;
      this.$emit('fallback', null);
    },
    fail() {
      this.ready = false;
      this.failed.push(this.frame.id);
      this.$emit('fallback', this.frame?.id || 'plain');
    }
  },
  template:`
    <div class="recap-frame">
      <slot/>
      <div v-if="frame" :key="frameId + frame.id" class="recap-trim" :data-art="frame.art"
        :class="{ loaded:ready }" aria-hidden="true">
        <img alt="" draggable="false" :src="frame.src" @load="ready=true" @error="fail">
        <img alt="" draggable="false" :src="frame.src">
      </div>
    </div>`
};
