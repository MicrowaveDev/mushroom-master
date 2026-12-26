import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const browser = await chromium.launch({ executablePath: process.env.PUPPETEER_EXECUTABLE_PATH });
try {
  const page = await browser.newPage();
  const root = new URL('./raw/regression/base-4/raw/', import.meta.url);
  await page.route('**/*', route => {
    const file = new URL(route.request().url()).pathname.slice(1);
    if (!file) return route.fulfill({ contentType: 'text/html', body: '<body></body>' });
    if (!/^(390|1440)-(sparse|dense)\.(png|webm)$/.test(file)) return route.abort();
    return route.fulfill({ path: new URL(file, root).pathname });
  });
  await page.goto('http://127.0.0.1/');
  const review = await page.evaluate(async () => {
    document.body.replaceChildren();
    return Promise.all(['390-sparse','390-dense','1440-sparse','1440-dense'].map(async name => {
      const video = document.createElement('video');
      video.muted = true;
      video.src = name + '.webm';
      document.body.append(video);
      const ref = new Image();
      ref.src = name + '.png';
      await ref.decode();
      const canvas = document.createElement('canvas');
      canvas.width = ref.width / 5;
      canvas.height = ref.height / 5;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      function sample(source) {
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
        return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      }
      const baseline = sample(ref);
      const errors = [];
      const ended = new Promise((resolve, reject) => {
        video.onended = resolve;
        video.onerror = () => reject(Error(name));
      });
      const start = performance.now();
      await video.play();
      function compare() {
        if (video.currentTime >= errors.length) {
          const image = sample(video);
          let delta = 0;
          for (let i = 0; i < image.length; i++) delta += Math.abs(image[i] - baseline[i]);
          errors.push(+(delta / (image.length * 0.75)).toFixed(2));
        }
        video.requestVideoFrameCallback(compare);
      }
      video.requestVideoFrameCallback(compare);
      await ended;
      return { name, width: video.videoWidth, height: video.videoHeight, seconds: video.currentTime,
        elapsed: (performance.now() - start) / 1000, rate: video.playbackRate,
        frames: video.getVideoPlaybackQuality().totalVideoFrames, meanChannelErrorBySecond: errors };
    }));
  });
  await writeFile(new URL('./raw/playback.json', import.meta.url), JSON.stringify(review, null, 2));
  for (const { name, seconds, meanChannelErrorBySecond: errors } of review) {
    const tail = errors.slice(-59);
    console.log(name, seconds, tail.length, Math.max(...tail));
    if (seconds < 60 || tail.length !== 59 || Math.max(...tail) > 10) throw Error(name);
  }
} finally {
  await browser.close();
}
