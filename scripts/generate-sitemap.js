/**
 * Génère public/sitemap.xml et public/robots.txt avant `next build`.
 *
 * Les projets ne sont plus dans data/projects.ts depuis la migration vers
 * Supabase : les slugs sont lus sur l'API REST du projet Supabase. On passe par
 * `fetch` plutôt que par @supabase/supabase-js pour rester en CommonJS et hors
 * du bundle Next, sans dépendance supplémentaire.
 *
 * Résilience : si la base est injoignable, le script ne casse pas le build. Il
 * journalise la cause et conserve le sitemap existant au lieu de l'écraser avec
 * une version amputée de ses pages projet.
 */
const fs = require('fs');
const path = require('path');

const SITE_URL = 'https://drepl.cg';
const ROOT_DIR = path.join(__dirname, '..');
const SITEMAP_PATH = path.join(ROOT_DIR, 'public/sitemap.xml');
const ROBOTS_PATH = path.join(ROOT_DIR, 'public/robots.txt');

// Doit rester aligné sur l'i18n de next.config.ts : la locale par défaut n'est
// pas préfixée, les autres le sont (/en/...).
const LOCALES = ['fr', 'en'];
const DEFAULT_LOCALE = 'fr';

const FETCH_TIMEOUT_MS = 10000;

const staticRoutes = [
  { path: '/', priority: '1.0', changefreq: 'weekly' },
  { path: '/about', priority: '0.8', changefreq: 'monthly' },
  { path: '/services', priority: '0.8', changefreq: 'monthly' },
  { path: '/projets', priority: '0.9', changefreq: 'weekly' },
  { path: '/contact', priority: '0.7', changefreq: 'monthly' },
];

/**
 * Charge un fichier .env dans process.env sans écraser les variables déjà
 * définies. Le script tourne hors du bundle Next, qui est le seul à lire
 * .env.local automatiquement ; sur Vercel les variables sont déjà dans
 * l'environnement du build.
 */
function loadEnvFile(fileName) {
  const filePath = path.join(ROOT_DIR, fileName);
  if (!fs.existsSync(filePath)) return;
  for (const rawLine of fs.readFileSync(filePath, 'utf-8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    const key = match[1];
    if (process.env[key] !== undefined) continue;
    let value = match[2].trim();
    if (/^(".*"|'.*')$/.test(value)) value = value.slice(1, -1);
    process.env[key] = value;
  }
}

/**
 * Lit les slugs projet sur Supabase.
 * Renvoie un tableau de { slug, lastmod }, ou null si la base est injoignable
 * ou ne renvoie aucun projet (cas traité comme une panne : un portfolio sans
 * projet n'est pas un état attendu).
 */
async function loadProjects() {
  loadEnvFile('.env.local');
  loadEnvFile('.env');

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    const missing = [
      !supabaseUrl && 'NEXT_PUBLIC_SUPABASE_URL',
      !supabaseKey && 'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    ].filter(Boolean);
    console.warn(`[sitemap] Variables d'environnement absentes : ${missing.join(', ')}`);
    return null;
  }

  const endpoint = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/projects`
    + '?select=slug,updated_at&order=display_order.asc';

  try {
    const res = await fetch(endpoint, {
      headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      console.warn(
        `[sitemap] Supabase a répondu ${res.status} ${res.statusText}`
        + (body ? ` : ${body.slice(0, 300)}` : '')
      );
      return null;
    }

    const rows = await res.json();
    if (!Array.isArray(rows)) {
      console.warn('[sitemap] Réponse Supabase inattendue : tableau attendu.');
      return null;
    }

    const projects = rows
      .filter((row) => row && typeof row.slug === 'string' && row.slug.length > 0)
      .map((row) => ({ slug: row.slug, lastmod: toDay(row.updated_at) }));

    if (projects.length === 0) {
      console.warn('[sitemap] Supabase n\'a renvoyé aucun projet.');
      return null;
    }

    return projects;
  } catch (err) {
    const cause = err && err.name === 'TimeoutError'
      ? `délai de ${FETCH_TIMEOUT_MS} ms dépassé`
      : (err && err.message) || String(err);
    console.warn(`[sitemap] Supabase injoignable : ${cause}`);
    return null;
  }
}

/** Normalise une date ISO en YYYY-MM-DD (format accepté par la spec sitemap). */
function toDay(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return new Date().toISOString().slice(0, 10);
  return date.toISOString().slice(0, 10);
}

/** Préfixe un chemin par la locale, sauf pour la locale par défaut. */
function localizedPath(routePath, locale) {
  if (locale === DEFAULT_LOCALE) return routePath;
  return routePath === '/' ? `/${locale}` : `/${locale}${routePath}`;
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Une entrée <url> par locale, chacune portant les liens alternates vers toutes
 * les variantes. C'est ce que Google attend : la page FR et la page EN sont deux
 * URL distinctes, reliées entre elles par hreflang.
 */
function buildUrlEntries(routes) {
  const entries = [];
  for (const route of routes) {
    const alternates = LOCALES.map((locale) => ({
      hreflang: locale,
      href: `${SITE_URL}${localizedPath(route.path, locale)}`,
    }));
    alternates.push({
      hreflang: 'x-default',
      href: `${SITE_URL}${localizedPath(route.path, DEFAULT_LOCALE)}`,
    });

    for (const locale of LOCALES) {
      entries.push({
        loc: `${SITE_URL}${localizedPath(route.path, locale)}`,
        lastmod: route.lastmod,
        changefreq: route.changefreq,
        priority: route.priority,
        alternates,
      });
    }
  }
  return entries;
}

function renderSitemap(entries) {
  const body = entries
    .map((entry) => {
      const links = entry.alternates
        .map(
          (alt) => `    <xhtml:link rel="alternate" hreflang="${alt.hreflang}" `
            + `href="${escapeXml(alt.href)}" />`
        )
        .join('\n');
      return `  <url>
    <loc>${escapeXml(entry.loc)}</loc>
${links}
    <lastmod>${entry.lastmod}</lastmod>
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${body}
</urlset>
`;
}

function writeRobots() {
  const robots = `User-agent: *
Allow: /
Disallow: /api/
Disallow: /admin/

Sitemap: ${SITE_URL}/sitemap.xml
`;
  fs.writeFileSync(ROBOTS_PATH, robots);
}

async function main() {
  const today = toDay(null);
  const projects = await loadProjects();

  writeRobots();

  if (!projects) {
    if (fs.existsSync(SITEMAP_PATH)) {
      console.warn(
        '[sitemap] Sitemap existant conservé (public/sitemap.xml) : aucune page '
        + 'projet n\'a pu être lue, mieux vaut un sitemap daté qu\'un sitemap amputé.'
      );
      console.log('[sitemap] robots.txt régénéré.');
      return;
    }
    const entries = buildUrlEntries(
      staticRoutes.map((route) => ({ ...route, lastmod: today }))
    );
    fs.writeFileSync(SITEMAP_PATH, renderSitemap(entries));
    console.warn(
      `[sitemap] Aucun sitemap existant : écriture des ${entries.length} URL statiques `
      + 'seulement, sans les pages projet.'
    );
    return;
  }

  const routes = [
    ...staticRoutes.map((route) => ({ ...route, lastmod: today })),
    ...projects.map((project) => ({
      path: `/projets/${project.slug}`,
      priority: '0.7',
      changefreq: 'monthly',
      lastmod: project.lastmod,
    })),
  ];

  const entries = buildUrlEntries(routes);
  fs.writeFileSync(SITEMAP_PATH, renderSitemap(entries));

  console.log(
    `[sitemap] ${entries.length} URL générées `
    + `(${staticRoutes.length} pages statiques + ${projects.length} projets, `
    + `${LOCALES.length} locales) et robots.txt mis à jour.`
  );
}

main().catch((err) => {
  // Dernier filet : un imprévu dans le script ne doit pas casser le build.
  console.warn(`[sitemap] Génération interrompue : ${(err && err.message) || err}`);
});
