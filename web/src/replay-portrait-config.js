const portraitLayout = ({
  top = '48%',
  underhang = '0px',
  insetLeft,
  insetRight,
  tailLeft,
  tailEdge = 'top',
  imagePosition,
  headX = 50,
  headY = 34,
  faceTop = 18,
  faceBottom = 40
}) => ({
  top,
  underhang,
  insetLeft,
  insetRight,
  tailLeft,
  tailEdge,
  imagePosition,
  headX,
  headY,
  faceTop,
  faceBottom
});

export const replayPortraitConfigByMushroom = {
  thalla: {
    default: portraitLayout({ insetLeft: '20px', insetRight: '20px', tailLeft: '47%', imagePosition: '50% 12%' }),
    1: portraitLayout({ top: '44%', insetLeft: '18px', insetRight: '18px', tailLeft: '44%', imagePosition: '50% 100%', faceBottom: 34 }),
    2: portraitLayout({ insetLeft: '18px', insetRight: '18px', tailLeft: '50%', imagePosition: '50% 2%', headY: 36 })
  },
  lomie: {
    default: portraitLayout({ insetLeft: '20px', insetRight: '18px', tailLeft: '52%', imagePosition: '52% 8%' }),
    1: portraitLayout({ top: '37%', insetLeft: '18px', insetRight: '20px', tailLeft: '54%', imagePosition: '50% 100%', faceBottom: 30 }),
    2: portraitLayout({ top: '54%', insetLeft: '18px', insetRight: '18px', tailLeft: '50%', imagePosition: '50% 22%', faceBottom: 46 })
  },
  axilin: {
    default: portraitLayout({ insetLeft: '18px', insetRight: '18px', tailLeft: '52%', imagePosition: '50% 8%' }),
    1: portraitLayout({ top: '66%', insetLeft: '18px', insetRight: '18px', tailLeft: '48%', imagePosition: '50% 100%', faceBottom: 56 }),
    2: portraitLayout({ insetLeft: '18px', insetRight: '18px', tailLeft: '52%', imagePosition: '50% 2%', headY: 36 })
  },
  kirt: {
    default: portraitLayout({ insetLeft: '18px', insetRight: '20px', tailLeft: '45%', imagePosition: '48% 0%', headY: 34 }),
    1: portraitLayout({ top: '66%', insetLeft: '18px', insetRight: '18px', tailLeft: '50%', imagePosition: '50% 100%', faceBottom: 56 })
  },
  morra: {
    default: portraitLayout({ top: '50%', insetLeft: '18px', insetRight: '18px', tailLeft: '54%', tailEdge: 'top', imagePosition: '54% 0%', headX: 54, headY: 16, faceTop: 9, faceBottom: 26 })
  },
  dalamar: {
    default: portraitLayout({ insetLeft: '18px', insetRight: '18px', tailLeft: '48%', imagePosition: '50% 22%' }),
    1: portraitLayout({ top: '66%', insetLeft: '18px', insetRight: '18px', tailLeft: '48%', imagePosition: '50% 100%', faceBottom: 56 }),
    2: portraitLayout({ insetLeft: '18px', insetRight: '18px', tailLeft: '52%', imagePosition: '50% 2%', headY: 36 })
  },
  corven: {
    default: portraitLayout({ top: '52%', insetLeft: '18px', insetRight: '18px', tailLeft: '50%', imagePosition: '50% 0%', headY: 28, faceTop: 16, faceBottom: 40 })
  }
};

export const defaultReplayPortraitConfig = replayPortraitConfigByMushroom.thalla.default;

export function replayPortraitConfig(mushroomId, portraitId = 'default') {
  const characterConfig = replayPortraitConfigByMushroom[mushroomId];
  if (!characterConfig) return defaultReplayPortraitConfig;
  return characterConfig[portraitId] || characterConfig.default || defaultReplayPortraitConfig;
}

// The tall arena crop exposes more of the photo above each doll than the compact viewer.
// Positions are percentages of the 3:4 image, including the head band.
const arenaPortraits = {
  'thalla:1': { top: '58%', faceBottom: 47 },
  'lomie:1': { top: '60%', faceBottom: 50 },
  'axilin:1': { top: '74%', faceBottom: 65 },
  'kirt:1': { top: '78%', faceBottom: 70 },
  'dalamar:1': { top: '3%', tailEdge: 'bottom', faceTop: 27, faceBottom: 79 },
  'morra:default': { top: '50%', tailEdge: 'top', faceTop: 9, faceBottom: 39, imagePosition: '54% 0%' },
  'dalamar:default': { imagePosition: '50% 0%' }
};

export function arenaPortraitConfig(id, variant) {
  return { ...replayPortraitConfig(id, variant), ...arenaPortraits[id + ':' + variant] };
}
