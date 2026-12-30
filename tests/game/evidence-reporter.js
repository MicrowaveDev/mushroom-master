import { evidence } from '../../app/scripts/lib/evidence-run.js';

export default class EvidenceReporter {
  async onEnd({ status }) {
    // --list and a web server failure skip globalSetup.
    if (!process.env.MUSHROOM_CAPTURE_RUN) return;
    try {
      evidence('finish', process.env.MUSHROOM_CAPTURE_RUN, status);
    } catch (error) {
      console.error(error);
      return { status: 'failed' };
    }
  }
}
