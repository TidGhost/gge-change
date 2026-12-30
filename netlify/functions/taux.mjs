import { getStore } from '@netlify/blobs';
import { json, nomStockage, tauxPublics } from '../lib/coeur.mjs';

export default async (req, context) => {
  try { return json(await tauxPublics(getStore({ name: nomStockage(context.deploy?.context), consistency: 'strong' }))); }
  catch (e) { console.error(e); return json({ erreur: 'Taux indisponibles.' }, 500); }
};
export const config = { path: '/api/taux', method: 'GET' };
