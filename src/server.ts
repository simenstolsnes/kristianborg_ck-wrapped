import { createReadStream, existsSync, statSync } from 'node:fs';
import { join, normalize, sep } from 'node:path';
import { createServer } from 'vite';

/** Lokal visning. Deler bare ut wrapped.json, sidevalget og bildene, aldri rådata eller nøkler. */
export async function startVisning(rot: string, data: string, port: number): Promise<string> {
  const fil = join(data, 'wrapped.json');
  if (!existsSync(fil)) throw new Error('Fant ikke wrapped.json. Kjør «beregn» først.');
  const bilder = join(rot, 'bilder');
  const server = await createServer({
    root: join(rot, 'visning'), configFile: false, logLevel: 'error', cacheDir: join(rot, 'node_modules/.vite'),
    server: { host: 'localhost', port, strictPort: false, hmr: false, watch: null, fs: { strict: true, allow: [join(rot, 'visning')] } },
    plugins: [{
      name: 'klubbdata',
      configureServer(s) {
        s.middlewares.use((req, res, neste) => {
          const url = decodeURIComponent((req.url ?? '').split('?')[0]);
          const send = (f: string, type?: string) => {
            if (!existsSync(f) || !statSync(f).isFile()) { res.statusCode = 404; res.end(); return; }
            if (type) res.setHeader('Content-Type', type);
            res.setHeader('Cache-Control', 'no-store'); createReadStream(f).pipe(res);
          };
          if (url === '/' || url === '/index.html') s.moduleGraph.invalidateAll(); // F5 henter alltid nyeste kode.
          if (url === '/wrapped.json') return send(fil, 'application/json');
          if (url === '/sider.config.json') return send(join(rot, 'sider.config.json'), 'application/json');
          if (url.startsWith('/bilder/')) {
            const f = normalize(join(bilder, url.slice(8)));
            return f.startsWith(bilder + sep) ? send(f, f.endsWith('.svg') ? 'image/svg+xml' : undefined) : send('');
          }
          neste();
        });
      },
    }],
  });
  await server.listen();
  return server.resolvedUrls?.local[0] ?? `http://localhost:${port}/`;
}
