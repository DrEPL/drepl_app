# Changelog

Tous les changements notables de ce projet sont documentés dans ce fichier.

Le format est basé sur [Keep a Changelog 1.1.0](https://keepachangelog.com/fr/1.1.0/),
et le projet suit le versioning [CalVer](https://calver.org/) au format `YYYY.M.PATCH`.

## [2026.12.4] - 2026-12-07

### Fixed
- `pages/_document.tsx` codait `lang="fr"` en dur, donc toutes les pages `/en/...` s'annonçaient en français : contradiction directe avec les `hreflang="en"` du sitemap, et mauvaise langue déclarée aux lecteurs d'écran et aux moteurs. La locale active est désormais lue sur `__NEXT_DATA__`, qui porte `locale` et `defaultLocale` (`_document` n'a pas de contexte router), avec repli sur le FR. Vérifié sur le HTML prégénéré : `lang="fr"` côté FR, `lang="en"` côté EN.

## [2026.12.3] - 2026-12-07

### Changed
- `getStaticPaths` des pages projet renvoie une entrée par slug et par locale. Sans `locale` explicite, Next ne prégénérait que les 11 pages FR et les `/en/projets/<slug>` étaient rendues à la première requête via `fallback: 'blocking'` : premier affichage et premier passage de crawler ralentis, alors que le sitemap vient tout juste de déclarer ces URL. Le build produit désormais les 22 pages projet, FR et EN. `fallback: 'blocking'` est conservé pour les projets ajoutés en base après le build.

## [2026.12.2] - 2026-12-07

### Added
- Variantes de locale dans le sitemap : chaque page est listée en FR (`/...`) et en EN (`/en/...`) comme deux URL distinctes, chacune portant les balises `xhtml:link rel="alternate" hreflang` vers les deux variantes plus `x-default` sur le FR. Choix retenu parce que Google attend une entrée `<url>` par version linguistique, reliées entre elles par hreflang : ne lister qu'une variante laisse l'autre hors index, et ne poser que les alternates sans lister les URL anglaises ne les fait pas découvrir. Total : 32 URL (5 pages statiques et 11 projets, sur 2 locales).
- Résilience du script de sitemap au build : si la base est injoignable (panne réseau, variables d'environnement absentes, réponse HTTP non 200, aucun projet renvoyé, délai de 10 s dépassé), le script journalise la cause, conserve `public/sitemap.xml` tel quel plutôt que de l'écraser avec une version amputée de ses pages projet, et sort en code 0 pour ne pas casser le build. Même logique de résilience que le helper `unwrap()` de `lib/supabase.ts`, à ceci près qu'ici le script ne lève pas.
- `Disallow: /admin/` dans `robots.txt` : le panel admin n'a pas à être exploré par les robots.

### Changed
- `lastmod` des pages projet repris de la colonne `updated_at` de la base, et horodatage réduit au jour (`YYYY-MM-DD`) au lieu de l'instant ISO du build. Le sitemap ne change donc plus à chaque build sans raison : une URL projet ne bouge qu'à la modification du projet, et les routes statiques au plus une fois par jour.

### Fixed
- `scripts/generate-sitemap.js` ne voyait plus aucun projet. Sa fonction `loadProjects()` lisait les slugs en parsant `data/projects.ts` avec une expression régulière, alors que ce fichier ne contient plus la liste des projets depuis la migration vers Supabase : le parsing ne trouvait rien et retombait silencieusement sur un tableau vide. Les slugs sont désormais lus sur l'API REST Supabase avec `fetch`, sans dépendance supplémentaire, et le script charge lui-même `.env.local` puisqu'il tourne en CommonJS hors du bundle Next.
- Les pages projet étaient listées sous `/portfolio/<slug>`, une route qui n'existe pas depuis le refactor `portfolio` vers `projets`. Elles pointent maintenant vers `/projets/<slug>`, et la route statique `/portfolio` est remplacée par `/projets`. Le sitemap référençait donc 5 URL dont une morte et aucune page projet, là où il en contient maintenant 32 ; les 11 pages projet étaient inindexables.

## [2026.12.1] - 2026-12-02

### Added
- Projet **Lafiya, assistant WhatsApp de prévention santé** (`lafiya-assistant-whatsapp-sante`, `display_order` 1) : agent conversationnel WhatsApp d'information et d'orientation sur le diabète et l'hypertension en zone UEMOA. Contenu FR/EN complet rédigé en STAR, 3 KPI (65/69 cas conformes, 0 urgence manquée, 1.6 s de durée médiane), pipeline en 6 étapes, stack technique en 6 catégories. Seul projet du portfolio à renseigner `developed_at` : ONG Askaan Santé, avec rôle et description.
- Projet **BRVM·AI, plateforme multi-agents d'analyse financière** (`brvm-ai-plateforme-multi-agents`, `display_order` 2) : cadrage et levée de risque d'une plateforme SaaS d'analyse de la Bourse Régionale des Valeurs Mobilières. Contenu FR/EN en STAR, 3 KPI (1033/1033 lignes extraites, 17/47 lignes cohérentes sur la source écartée, 1.05 événement par seconde mesuré), pipeline en 5 étapes.
- Projet **Détection d'oiseaux ravageurs du riz** (`detection-oiseaux-ravageurs-riz`, `display_order` 6) : classifieur MobileNetV2 orienté rappel pour la vallée du fleuve Sénégal. Contenu FR/EN en STAR, 3 KPI (rappel ≥ 90 %, 7.5 % de ravageurs dans le jeu, 15 ms par image), pipeline en 6 étapes, 2 captures d'exemple dans `public/projects/detection-oiseaux-ravageurs-riz/`.

### Changed
- Projet **Modèle de Traduction FR-Wolof** renommé **Plateforme de traduction FR ⇄ Wolof** et refondu : le contenu couvre désormais la nouvelle interface Next.js et l'API Flask en streaming SSE avec annulation réelle, en plus du fine-tuning LoRA. Contenu FR/EN réécrit en STAR, KPI et pipeline mis à jour, `github_url` corrigé vers `DrEPL/ml-translation-wo-fr` (l'ancienne URL pointait vers un dépôt inexistant).
- `display_order` recalculé sur les 11 projets pour insérer Lafiya et BRVM·AI en tête.
- Badge « Projet développé au » : le rôle est séparé du nom de la structure par une virgule et non plus par un tiret cadratin.

## [2026.12.0] - 2026-12-02

### Added
- Route `/api/keepalive` : ping de maintien d'activite Supabase protege par `CRON_SECRET`. Elle fait un vrai SELECT sur `projects` (`count: 'exact', head: true`) et renvoie l'etat de la base (nombre de projets, latence, horodatage), ce qui en fait aussi un health check.
- `vercel.json` avec le Vercel Schedule `supabase-keepalive` : appelle `/api/keepalive` 4 fois par jour (00h, 06h, 12h, 18h, fuseau `Africa/Brazzaville`) pour eviter la mise en pause automatique du projet Supabase apres 7 jours sans activite.
- Helper `unwrap()` dans `lib/supabase.ts` : renvoie les donnees d'une requete Supabase ou leve une erreur explicite incluant le code Postgres et le contexte de l'appel.

### Fixed
- Les erreurs Supabase etaient ignorees dans les `getStaticProps` du home, du listing projets et des pages projet (`const { data } = await ...` puis repli sur `[]`). Une base injoignable produisait donc une page sans aucun projet, mise en cache par l'ISR, sans trace de la cause. Les erreurs sont desormais levees : l'ISR garde la derniere page valide et le motif apparait dans les logs runtime Vercel.
- Page projet : seul le code `PGRST116` (aucune ligne renvoyee par `.single()`) declenche un 404. Avant, n'importe quelle panne de la base mettait un 404 definitif en cache sur une page projet existante.
- `lib/supabase.ts` leve une erreur nommant la variable d'environnement absente, au lieu du `supabaseUrl is required` de supabase-js qui ne dit pas quel environnement est incomplet.

### Changed
- `getStaticPaths` des pages projet journalise l'erreur Supabase au lieu de l'avaler. `fallback: 'blocking'` continue de generer les pages a la demande, donc le build ne casse pas si la base est momentanement injoignable.

## [2026.5.1] - 2026-05-24

### Added
- Tech marquee enrichi de 18 technologies extraites des projets existants : C++, PHP, scikit-learn, pandas, Jupyter, spaCy, Hugging Face, Ollama, Next.js, Flask, Laravel, Streamlit, Redux, Apache Spark, Apache Airflow, MLflow, Plotly, InfluxDB, Qdrant, MinIO, Nginx, Grafana, ESP32, MQTT, Node-RED. Sources d'icônes mixtes devicon CDN + simpleicons selon disponibilité.

## [2026.5.0] - 2026-05-23

Première version documentée. Consolide l'ensemble du travail réalisé en mai 2026 :
mise en place de l'i18n FR/EN, panel admin Supabase, refonte des pages projet, polish
visuel du home et enrichissement DB du projet IoT.

### Added
- i18n FR/EN complet (footer, layout, contact, meta tags) avec auto-traduction HuggingFace (`Helsinki-NLP/opus-mt-fr-en`)
- Panel admin Supabase pour la gestion des projets (CRUD, upload d'images, déclenchement de la traduction)
- Pages projet enrichies : hero + sidebar Stack Technique sticky, KPI banner, sections Contexte / Problématique / Solution / Résultats, pipeline timeline verticale, équipe, adaptations possibles
- Listing projets en bento grid avec thèmes par catégorie + pagination "Load more" (5 projets par page)
- Rendu markdown sur les pages projet, logos tech aux couleurs de marque, animations au scroll
- Effet Liquid Glass sur tous les badges de projet (catégorie, FR/WO, etc.)
- Cover placeholder WO-FR (SVG) avec badges liquid-glass
- Avatar organique liquide sur le hero du home (SVG `feTurbulence` + `feDisplacementMap`)
- Icône WhatsApp à côté des numéros, drapeaux SVG sur le toggle de locale
- Enrichissement DB du projet **Système IoT avec IA Embarquée** (mini-station météo ESP32 + DHT11 + Random Forest) avec contenu FR/EN complet, KPI, pipeline en 6 étapes, équipe binôme ; markdown source ajouté
- Polish design du home : orbes ambiants animés au hero, indicateur de scroll, tech marquee en double rangée sens opposés, anneaux pulsants concentriques au CTA, lift et glow au hover sur les cards Services et Projets, border-glow doux sur la card About

### Changed
- Pages projet bilingues avec dropdown locale custom
- Refactor `portfolio` → `projets` dans toute l'app

### Fixed
- Affichage de `project.imageUrl` sur les cards du home (avec fallback icône par catégorie)
- Suppression complète de `next-auth` pour résoudre le build Vercel
- Compatibilité `null` dans l'interface `Project` pour les champs optionnels
- Sérialisation des `undefined` dans `rowToProject`
- Import direct de `services` dans `index` au lieu du passage via `getStaticProps`
