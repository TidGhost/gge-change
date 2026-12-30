import test from 'node:test'; import assert from 'node:assert/strict';
import { demarrer, CODE } from './serveur-local.mjs'; import { tauxVides, creerApi, nomStockage } from '../netlify/lib/coeur.mjs';
test('espace agents', async t => {
  const s = await demarrer(); t.after(s.fermer);
  const appel = async (a, corps, cookie = '', h = {}) => { const r = await fetch(`${s.url}/api/agents/${a}`, { method: corps ? 'POST' : 'GET', headers: { cookie, ...(corps ? { 'Content-Type': 'application/json' } : {}), ...h }, body: corps && JSON.stringify(corps) }); return { st: r.status, d: await r.json(), c: r.headers.get('set-cookie')?.split(';')[0], brut: r.headers.get('set-cookie') }; };
  const taux = (o = {}) => ({ ...tauxVides(), ...o });
  for (const [a, c] of [['etat'], ['liste'], ['publier', { gge: taux() }], ['agent', { nom: 'X', mdp: 'x' }], ['supprimer', { nom: 'X' }]]) assert.equal((await appel(a, c)).st, 401, a);
  assert.equal((await appel('connexion', { nom: 'responsable', mdp: 'mauvais' })).st, 401);
  const resp = await appel('connexion', { nom: 'Responsable', mdp: CODE }); assert.equal(resp.st, 200); assert.match(resp.brut, /HttpOnly; Secure; SameSite=Strict/);
  assert.equal((await appel('agent', { nom: 'Awa', mdp: 'court' }, resp.c)).st, 400);
  assert.equal((await appel('agent', { nom: 'responsable', mdp: 'motdepasse-long' }, resp.c)).st, 400);
  assert.equal((await appel('agent', { nom: 'Awa', mdp: 'motdepasse-awa' }, resp.c)).st, 200);
  const awa = (await appel('connexion', { nom: ' awa ', mdp: 'motdepasse-awa' })).c; assert.ok(awa);
  assert.equal((await appel('liste', null, awa)).st, 403); assert.equal((await appel('agent', { nom: 'Z z', mdp: 'motdepasse-zz' }, awa)).st, 403);
  assert.equal((await appel('publier', { version: null, gge: taux() }, awa, { origin: 'https://pirate.example' })).st, 403);
  assert.equal((await appel('publier', { version: null, gge: taux({ USD: { rachat: 620, vente: 600 } }) }, awa)).st, 400);
  assert.equal((await appel('publier', { version: null, gge: taux({ USD: { rachat: -1, vente: 600 } }) }, awa)).st, 400);
  const p1 = await appel('publier', { version: null, gge: taux({ USD: { rachat: 600, vente: 630, stock: true } }) }, awa); assert.equal(p1.st, 200);
  assert.equal((await appel('publier', { version: null, gge: taux() }, resp.c)).st, 409);
  const gros = { version: p1.d.publie_le, gge: taux({ USD: { rachat: 600, vente: 700, stock: true } }) };
  const al = await appel('publier', gros, awa); assert.equal(al.st, 422); assert.equal(al.d.alertes.length, 1);
  // Deux agents lisent la même version avant d'écrire : le second doit être refusé par le stockage lui-même.
  // (Le simulateur local ne verrouille pas les écritures simultanées : on écrit l'une après l'autre.)
  let doublon; const concurrent = { ...Object.fromEntries(['getWithMetadata', 'delete'].map(k => [k, s.store[k].bind(s.store)])),
    setJSON: async (k, v, o) => { if (k === 'taux' && !doublon) doublon = await appel('publier', { ...gros, confirme_ecart: true }, resp.c); return s.store.setJSON(k, v, o); } };
  const lent = await creerApi({ store: concurrent, code: CODE })(new Request(s.url + '/api/agents/publier', { method: 'POST', headers: { cookie: awa, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...gros, confirme_ecart: true }) }));
  assert.equal(doublon.st, 200); assert.equal(lent.status, 409);
  const pub = await (await fetch(s.url + '/api/taux')).json(); assert.equal(pub.gge.USD.vente, 700); assert.equal(pub.historique.length, 1); assert.ok(!JSON.stringify(pub).includes('Awa')); assert.equal(pub.journal, undefined);
  const j = (await appel('etat', null, awa)).d.journal; assert.equal(j.length, 2); assert.equal(j[1].agent, 'Awa'); assert.deepEqual(j[0].changements, [{ devise: 'USD', champ: 'vente', avant: 630, apres: 700 }]);
  await appel('supprimer', { nom: 'Awa' }, resp.c); assert.equal((await appel('etat', null, awa)).st, 401);
  await appel('deconnexion', {}, resp.c); assert.equal((await appel('etat', null, resp.c)).st, 401);
  for (let i = 0; i < 5; i++) await appel('connexion', { nom: 'pirate', mdp: 'x' }); assert.equal((await appel('connexion', { nom: 'pirate', mdp: 'x' })).st, 429);
  const sans = await creerApi({ store: s.store, code: undefined })(new Request('http://x/api/agents/connexion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"nom":"responsable","mdp":"undefined"}' })); assert.equal(sans.status, 503);
  assert.equal(nomStockage('production'), 'gge-production'); assert.equal(nomStockage('deploy-preview'), 'gge-test'); assert.equal(nomStockage(undefined), 'gge-test');
});
