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

// Independent drawings in stage order. Kirt goes straight to idle after release.
function pair(left, right, bow = false) {
  return { default: { left: { src: left, bow }, right: { src: right, bow } } };
}

export default {
  thalla: pair(thallaLeft, thallaRight),
  lomie: pair(lomieLeft, lomieRight),
  axilin: pair(axilinLeft, axilinRight),
  kirt: pair(kirtLeft, kirtRight, true),
  morra: pair(morraLeft, morraRight),
  dalamar: pair(dalamarLeft, dalamarRight)
};
