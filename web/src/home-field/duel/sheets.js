import thallaLeft from './thalla.png';
import thallaRight from './thalla-right.png';
import lomieLeft from './lomie-left.png';
import lomieRight from './lomie.png';
import axilinLeft from './axilin-left.png';
import axilinRight from './axilin-right.png';
import kirtLeft from './kirt-left.png';
import kirtRight from './kirt-right.png';
import morraLeft from './morra-left.png';
import morraRight from './morra-right.png';
import dalamarLeft from './dalamar-left.png';
import dalamarRight from './dalamar-right.png';
import corvenLeft from './corven-left.png';
import corvenRight from './corven-right.png';

// These URLs are part of the lazy arena module. Only the playing pair decodes.
const endings = import.meta.glob('./finals/*.png', { eager: true, import: 'default' });

// Independent drawings in stage order. Kirt goes straight to idle after release.
function pair(id, left, right, bow = false) {
  return { default: {
    left: { src: left, bow, finals: endings[`./finals/${id}-left.png`] },
    right: { src: right, bow, finals: endings[`./finals/${id}-right.png`] }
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
