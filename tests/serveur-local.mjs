// Serveur de test local : pages de public/ + vraies règles de l'API, avec un stockage temporaire.
import http from 'node:http'; import { readFile, mkdtemp } from 'node:fs/promises'; import { tmpdir } from 'node:os'; import { join, extname } from 'node:path';
import { getStore } from '@netlify/blobs'; import { BlobsServer } from '@netlify/blobs/server';
import { creerApi, json, tauxPublics } from '../netlify/lib/coeur.mjs';
export const CODE = 'code-de-test-local';
export async function demarrer(port = 0) {
  const blobs = new BlobsServer({ directory: await mkdtemp(join(tmpdir(), 'gge-')), token: 't' }), { port: bp } = await blobs.start();
  const store = getStore({ name: 'gge-test', siteID: 's', token: 't', edgeURL: `http://localhost:${bp}`, uncachedEdgeURL: `http://localhost:${bp}` });
  const srv = http.createServer(async (q, r) => {
    const morceaux = []; for await (const c of q) morceaux.push(c);
    const url = new URL(q.url, `http://${q.headers.host}`), req = new Request(url, { method: q.method, headers: q.headers, body: morceaux.length ? Buffer.concat(morceaux) : undefined });
    let rep;
    try {
      if (url.pathname === '/api/taux') rep = json(await tauxPublics(store));
      else if (url.pathname.startsWith('/api/agents/')) rep = await creerApi({ store, code: CODE, test: true })(req, 'local');
      else { let f = url.pathname; if (f === '/agents') f = '/agents/'; if (f.endsWith('/')) f += 'index.html'; rep = new Response(await readFile(join('public', f)), { headers: { 'Content-Type': { '.html': 'text/html', '.svg': 'image/svg+xml', '.json': 'application/json' }[extname(f)] ?? 'text/plain' } }); }
    } catch (e) { if (e.code !== 'ENOENT') console.error(e); rep = new Response('introuvable', { status: e.code === 'ENOENT' ? 404 : 500 }); }
    r.writeHead(rep.status, Object.fromEntries(rep.headers)); r.end(Buffer.from(await rep.arrayBuffer()));
  });
  await new Promise(ok => srv.listen(port, ok));
  return { url: `http://localhost:${srv.address().port}`, store, fermer: async () => { srv.close(); srv.closeAllConnections(); await blobs.stop(); } };
}
if (process.argv[2] === 'lancer') console.log((await demarrer(8899)).url);
