import { getStore } from '@netlify/blobs';
import { creerApi, json, nomStockage } from '../lib/coeur.mjs';

export default async (req, context) => {
  const contexte = context.deploy?.context;
  try {
    const store = getStore({ name: nomStockage(contexte), consistency: 'strong' });
    const traiter = creerApi({ store, code: process.env.CODE_RESPONSABLE, test: contexte !== 'production' });
    return await traiter(req, context.ip);
  } catch (e) {
    console.error(e);
    return json({ erreur: 'Service indisponible. Réessayez dans un instant.' }, 500);
  }
};
export const config = {
  path: '/api/agents/*',
  rateLimit: { windowSize: 60, windowLimit: 60, aggregateBy: ['ip', 'domain'] }
};
