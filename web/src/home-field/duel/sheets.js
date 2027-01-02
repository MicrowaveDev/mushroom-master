import thallaLeft from './thalla.webp';
import thallaRight from './thalla-right.webp';
import lomieLeft from './lomie-left.webp';
import lomieRight from './lomie.webp';
import axilinLeft from './axilin-left.webp';
import axilinRight from './axilin-right.webp';
import kirtLeft from './kirt-left.webp';
import kirtRight from './kirt-right.webp';
import morraLeft from './morra-left.webp';
import morraRight from './morra-right.webp';
import dalamarLeft from './dalamar-left.webp';
import dalamarRight from './dalamar-right.webp';
import corvenLeft from './corven-left.webp';
import corvenRight from './corven-right.webp';

// These URLs are part of the lazy arena module. Only the playing pair decodes.
const endings = import.meta.glob('./finals/*.webp', { eager: true, import: 'default' });

// Independent drawings in stage order. Kirt goes straight to idle after release.
function pair(id, left, right, bow = false) {
  return { default: {
    left: { src: left, bow, finals: endings[`./finals/${id}-left.webp`] },
    right: { src: right, bow, finals: endings[`./finals/${id}-right.webp`] }
  } };
}

export default {
  thalla: pair('thalla', thallaLeft, thallaRight),
  lomie: pair('lomie', lomieLeft, lomieRight),
  axilin: pair('axilin', axilinLeft, axilinRight),
  kirt: pair('kirt', kirtLeft, kirtRight, true),
  morra: pair('morra', morraLeft, morraRight),
  dalamar: pair('dalamar', dalamarLeft, dalamarRight),
  corven: pair('corven', corvenLeft, corvenRight)
};
