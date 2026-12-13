import { createServer } from 'vite';
import { repoRoot } from '../../app/shared/repo-root.js';

export async function frameServer(before = false) {
  const server = await createServer({
    configFile:false, root:repoRoot+'/web', envFile:false,
    server: { host:'127.0.0.1', port:Number(process.env.FRAME_PORT || 4811), strictPort:true,
      fs:{allow:[repoRoot]}, hmr:false, watch:null },
    plugins:[{
      name:'local-frame-study',
      configureServer(dev) {
        dev.middlewares.use((req,res,next) => {
          if (!['/ru','/en'].includes(req.url)) return next();
          res.setHeader('Content-Type','text/html; charset=utf-8');
          res.end(`<!doctype html><html lang="${req.url.slice(1)}"><meta name="viewport" content="width=device-width, initial-scale=1">
            <link rel="icon" href="data:,"><title>H18.1</title><body ${before ? 'data-before' : ''}><div id="app"></div>
            <script type="module" src="/@fs/${repoRoot}/tests/game/frame-preview.js"></script></body></html>`);
        });
      }
    }]
  });
  await server.listen();
  return server;
}
