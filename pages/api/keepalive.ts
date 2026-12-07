import type { NextApiRequest, NextApiResponse } from 'next';
import { supabase } from '@/lib/supabase';

/**
 * Ping de maintien d'activite Supabase.
 *
 * Un projet Supabase du plan gratuit est mis en pause apres 7 jours sans
 * activite, et une fois en pause toutes les requetes echouent. Vercel Schedules
 * appelle cette route 4 fois par jour (voir la cle `schedules` de vercel.json)
 * pour qu'une lecture reelle touche la base et remette le compteur a zero.
 *
 * La reponse sert aussi de health check : elle dit si la base repond, combien de
 * projets elle contient et en combien de temps.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  // Cible `path` : la route reste publiquement joignable, le secret est donc la
  // seule protection. Il doit exister dans chaque environnement qui la sert.
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    console.error('[keepalive] CRON_SECRET absent de l\'environnement.');
    return res.status(500).json({ ok: false, error: 'CRON_SECRET non configure.' });
  }
  if (req.headers.authorization !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }

  const startedAt = Date.now();
  // `head: true` : vrai SELECT cote Postgres, aucune ligne transferee.
  const { count, error } = await supabase
    .from('projects')
    .select('id', { count: 'exact', head: true });
  const latencyMs = Date.now() - startedAt;

  if (error) {
    console.error(
      `[keepalive] Supabase KO apres ${latencyMs} ms : ${error.message} (code ${error.code ?? 'n/a'})`
    );
    return res.status(503).json({
      ok: false,
      latencyMs,
      error: error.message,
      code: error.code ?? null,
    });
  }

  console.log(`[keepalive] Supabase OK : ${count} projets, ${latencyMs} ms`);
  return res.status(200).json({
    ok: true,
    projects: count,
    latencyMs,
    checkedAt: new Date().toISOString(),
  });
}
