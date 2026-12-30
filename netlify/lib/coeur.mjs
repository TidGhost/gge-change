// Règles métier et sécurité de l'espace agents. Aucun mot de passe ni secret ici.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const scryptAsync = promisify(scrypt);

export const DEVISES = ['USD', 'EUR', 'SAR', 'GBP', 'CAD', 'CHF', 'CNY', 'MAD', 'GHS', 'NGN'];
export const SEUIL_ECART = 0.05;
const DUREE_SESSION = 10 * 3600e3, MAX_ECHECS = 5, BLOCAGE = 15 * 60e3;
const COOKIE = '__Host-gge';
export const RESPONSABLE = 'responsable';

const sha = s => createHash('sha256').update(s).digest('hex');
const jour = d => new Date(d).toISOString().slice(0, 10); // Ouagadougou est à l'heure UTC
const cle = nom => String(nom ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
export const json = (corps, statut = 200, entetes = {}) => new Response(JSON.stringify(corps), {
  status: statut, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...entetes } });
const erreur = (message, statut, plus) => json({ erreur: message, ...plus }, statut);

export const tauxVides = () => Object.fromEntries(DEVISES.map(c => [c, { rachat: null, vente: null, stock: true }]));
const etatVide = () => ({ publie_le: null, gge: tauxVides(), historique: [], journal: [] });
// Les aperçus Netlify utilisent un stockage de test, séparé des vrais taux.
export const nomStockage = contexte => contexte === 'production' ? 'gge-production' : 'gge-test';

export async function lire(store, k) {
  const r = await store.getWithMetadata(k, { type: 'json', consistency: 'strong' });
  return r && r.data ? { data: r.data, etag: r.etag } : null;
}
export async function tauxPublics(store) {
  const { publie_le, gge, historique } = (await lire(store, 'taux'))?.data ?? etatVide();
  return { publie_le, gge, historique };
}

async function hacher(mdp, sel) { return (await scryptAsync(mdp, sel, 32)).toString('hex'); }
const egal = (a, b) => { const x = Buffer.from(sha(a)), y = Buffer.from(sha(b)); return timingSafeEqual(x, y); };

function nettoyer(entree) {
  if (!entree || typeof entree !== 'object') throw new Error('Taux manquants.');
  const out = {};
  for (const c of DEVISES) {
    const v = entree[c] ?? {}, prix = {};
    for (const k of ['rachat', 'vente']) {
      const n = v[k] ?? null;
      if (n !== null && !(typeof n === 'number' && Number.isFinite(n) && n > 0 && n < 100000)) throw new Error(`${c} : le prix doit être un nombre supérieur à 0.`);
      prix[k] = n === null ? null : Math.round(n * 10000) / 10000;
    }
    if (prix.rachat !== null && prix.vente !== null && prix.rachat > prix.vente) throw new Error(`${c} : le prix d'achat dépasse le prix de vente.`);
    out[c] = { ...prix, stock: v.stock !== false };
  }
  return out;
}

export function creerApi({ store, code, test = false, maintenant = () => Date.now() }) {
  const codeValide = typeof code === 'string' && code.length >= 12;
  const versionCode = codeValide ? sha('v:' + code).slice(0, 16) : null;

  async function session(req) {
    const jeton = (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
    if (!jeton) return null;
    const k = 'sessions/' + sha(jeton), s = (await lire(store, k))?.data;
    if (!s) return null;
    if (s.exp < maintenant()) { await store.delete(k); return null; }
    if (s.role === 'responsable') return s.version === versionCode && codeValide ? { ...s, k } : null;
    const a = (await lire(store, 'agents'))?.data?.[s.cle];
    return a && a.version === s.version ? { ...s, k } : null; // compte supprimé ou mot de passe changé : accès coupé
  }

  async function connexion(corps, ip) {
    if (!codeValide) return erreur("L'espace agents n'est pas encore configuré : le code du responsable manque dans Netlify.", 503);
    const id = cle(corps.nom), mdp = String(corps.mdp ?? '');
    if (!id || !mdp || mdp.length > 200 || id.length > 60) return erreur('Nom ou mot de passe incorrect.', 401);
    const ke = 'echecs/' + sha(ip + '|' + id), e = (await lire(store, ke))?.data, t = maintenant();
    const recents = e && t - e.debut < BLOCAGE ? e : { n: 0, debut: t };
    if (recents.n >= MAX_ECHECS) return erreur('Trop d\'essais. Réessayez dans 15 minutes.', 429);
    let qui = null;
    if (id === RESPONSABLE) { if (egal(mdp, code)) qui = { nom: 'Responsable', role: 'responsable', cle: id, version: versionCode }; }
    else {
      const a = (await lire(store, 'agents'))?.data?.[id];
      const h = await hacher(mdp, a?.sel ?? 'compte-inconnu');
      if (a && egal(h, a.hash)) qui = { nom: a.nom, role: 'agent', cle: id, version: a.version };
    }
    if (!qui) { await store.setJSON(ke, { n: recents.n + 1, debut: recents.debut }); return erreur('Nom ou mot de passe incorrect.', 401); }
    if (e) await store.delete(ke);
    const jeton = randomBytes(32).toString('base64url');
    await store.setJSON('sessions/' + sha(jeton), { ...qui, exp: t + DUREE_SESSION });
    return json({ ok: true }, 200, { 'Set-Cookie': `${COOKIE}=${jeton}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${DUREE_SESSION / 1000}` });
  }

  async function publier(corps, s) {
    const actuel = await lire(store, 'taux'), avant = actuel?.data ?? etatVide();
    if ((corps.version ?? null) !== avant.publie_le) return erreur('Un autre agent vient de publier. Vérifiez ses taux avant de recommencer.', 409);
    let gge; try { gge = nettoyer(corps.gge); } catch (e) { return erreur(e.message, 400); }
    const changements = [], alertes = [];
    for (const c of DEVISES) for (const k of ['rachat', 'vente', 'stock']) {
      const a = avant.gge[c]?.[k] ?? (k === 'stock' ? true : null), n = gge[c][k];
      if (a === n) continue;
      changements.push({ devise: c, champ: k, avant: a, apres: n });
      if (k !== 'stock' && a && n && Math.abs(n - a) / a > SEUIL_ECART) alertes.push({ devise: c, champ: k, avant: a, apres: n });
    }
    if (alertes.length && corps.confirme_ecart !== true) return erreur('Écart de plus de 5 % avec le taux précédent.', 422, { alertes });
    const le = new Date(Math.max(maintenant(), avant.publie_le ? Date.parse(avant.publie_le) + 1 : 0)).toISOString(), d = jour(le);
    const point = { d, rachat: {}, vente: {} };
    for (const c of DEVISES) for (const k of ['rachat', 'vente']) if (gge[c][k]) point[k][c] = gge[c][k];
    const etat = {
      publie_le: le, gge,
      historique: [...avant.historique.filter(p => p.d !== d), point].slice(-120),
      journal: [{ le, agent: s.nom, changements }, ...avant.journal].slice(0, 1000)
    };
    const { modified } = await store.setJSON('taux', etat, actuel ? { onlyIfMatch: actuel.etag } : { onlyIfNew: true });
    if (!modified) return erreur('Un autre agent vient de publier. Vérifiez ses taux avant de recommencer.', 409);
    return json({ ok: true, publie_le: le });
  }

  async function modifierAgents(change) {
    for (let i = 0; i < 3; i++) {
      const r = await lire(store, 'agents'), liste = { ...(r?.data ?? {}) };
      const err = change(liste); if (err) return err;
      const { modified } = await store.setJSON('agents', liste, r ? { onlyIfMatch: r.etag } : { onlyIfNew: true });
      if (modified) return json({ ok: true });
    }
    return erreur('Réessayez dans un instant.', 409);
  }
  async function enregistrerAgent({ nom, mdp }) {
    const propre = String(nom ?? '').normalize('NFKC').trim().replace(/\s+/g, ' '), id = cle(nom);
    if (!/^[\p{L}][\p{L}\p{N} .'-]{1,39}$/u.test(propre) || id === RESPONSABLE || id in Object.prototype) return erreur('Choisissez un autre nom (2 à 40 lettres).', 400);
    if (typeof mdp !== 'string' || mdp.length < 10 || mdp.length > 200) return erreur('Le mot de passe doit avoir au moins 10 caractères.', 400);
    const sel = randomBytes(16).toString('hex'), hash = await hacher(mdp, sel);
    return modifierAgents(l => { l[id] = { nom: propre, sel, hash, version: randomBytes(8).toString('hex'), cree_le: new Date(maintenant()).toISOString() }; });
  }

  return async function traiter(req, ip = '') {
    const url = new URL(req.url), action = url.pathname.split('/').filter(Boolean).pop();
    let corps = {};
    if (req.method === 'POST') {
      const origine = req.headers.get('origin');
      if (origine && origine !== url.origin) return erreur('Demande refusée.', 403);
      if (!(req.headers.get('content-type') || '').startsWith('application/json')) return erreur('Demande refusée.', 415);
      const texte = await req.text(); if (texte.length > 20000) return erreur('Demande trop longue.', 413);
      try { corps = JSON.parse(texte) ?? {}; } catch { return erreur('Demande illisible.', 400); }
    } else if (req.method !== 'GET') return erreur('Méthode refusée.', 405);
    const route = req.method + ' ' + action;
    if (route === 'POST connexion') return connexion(corps, ip);
    const s = await session(req);
    if (!s) return erreur('Connectez-vous.', 401, { test });
    if (route === 'POST deconnexion') { await store.delete(s.k); return json({ ok: true }, 200, { 'Set-Cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0` }); }
    if (route === 'GET etat') { const { publie_le, gge, journal } = (await lire(store, 'taux'))?.data ?? etatVide(); return json({ nom: s.nom, role: s.role, test, publie_le, gge, journal: journal.slice(0, 60) }); }
    if (route === 'POST publier') return publier(corps, s);
    if (['GET liste', 'POST agent', 'POST supprimer'].includes(route)) {
      if (s.role !== 'responsable') return erreur('Réservé au responsable.', 403);
      if (route === 'GET liste') return json({ agents: Object.values((await lire(store, 'agents'))?.data ?? {}).map(a => ({ nom: a.nom, cree_le: a.cree_le })) });
      if (route === 'POST agent') return enregistrerAgent(corps);
      return modifierAgents(l => { const id = cle(corps.nom); if (!Object.hasOwn(l, id)) return erreur('Agent introuvable.', 404); delete l[id]; });
    }
    return erreur('Introuvable.', 404);
  };
}
