import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parse, parseFragment, serialize } from 'parse5';
import { searchContent } from './search-content.mjs';
import { localizedHomepage, sharedChrome, applyLegalChrome } from './build-homepage.mjs';
import { buildManual } from './build-manual.mjs';
import { appEntity, sourceRepository } from './app-entity.mjs';
import { writeLlmsFiles } from './llms.mjs';
import { downloadStatsMarkup } from '../public/download-stats-view.js';
import { guideDescriptions } from './guide-discovery.mjs';
import { productIdentity } from './product-identity.mjs';
import { sitePath, languageTags, alternateLinks, localizePageLinks } from './site-locales.mjs';

const origin = 'https://pibot.space';
const home = { zh: '/cn/', en: '/en/' };
const languages = { zh: 'zh-CN', en: 'en' };

// A guide chapter's last real change, from the website repository's history: it becomes the page's
// dateModified and its sitemap lastmod. Uncommitted edits and builds outside a git checkout get none
// rather than a build-time date that would claim every page changed.
function guideModified(file) {
  try {
    const git = { cwd: new URL('..', import.meta.url), stdio: 'ignore' };
    execFileSync('git', ['diff', '--quiet', 'HEAD', '--', `content/guides/${file}`], git);
    const date = execFileSync('git', ['log', '-1', '--format=%cs', '--', `content/guides/${file}`], {
      cwd: new URL('..', import.meta.url), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined;
  } catch {
    return undefined;
  }
}
const downloads = [
  ['mac-arm64', 'mac-x64', 'windows', 'linux', 'linux-deb'],
  ['android'],
  ['runner-windows', 'runner-mac-arm64', 'runner-mac', 'runner-linux'],
];
const guideGroups = [
  { id: 'setup', tone: 'violet', slugs: ['getting-started', 'voice-conversation', 'models-and-keys', 'bots-and-roles', 'chatting'] },
  { id: 'workflows', tone: 'teal', slugs: ['group-context', 'review-code-changes', 'approvals-and-permissions', 'routines'] },
  { id: 'devices', tone: 'pink', slugs: ['connections', 'messaging-apps', 'phone-and-runner', 'runners', 'resident-host', 'editor-acp'] },
  { id: 'support', tone: 'orange', slugs: ['faq', 'updates-and-data', 'privacy-and-security', 'self-hosting-relay'] },
];

function escape(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function localized(route, lang) {
  return sitePath(route, lang);
}

function alternates(route) {
  return alternateLinks(route);
}

function getAttribute(node, name) {
  return node.attrs?.find(attribute => attribute.name === name)?.value ?? '';
}

function hasClass(node, className) {
  return getAttribute(node, 'class').split(/\s+/).includes(className);
}

function findNodes(node, predicate, matches = []) {
  if (!node) return matches;
  if (predicate(node)) matches.push(node);
  for (const child of node.childNodes ?? []) findNodes(child, predicate, matches);
  return matches;
}

function findNode(node, predicate) {
  return findNodes(node, predicate, [])[0];
}

function textContent(node) {
  return (node?.childNodes ?? []).map(child => child.nodeName === '#text'
    ? child.value
    : textContent(child)).join('').replace(/\s+/g, ' ').trim();
}

function removeChildren(parent, predicate) {
  parent.childNodes = (parent.childNodes ?? []).filter(child => !predicate(child));
}

async function walkFiles(directory, files = []) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await walkFiles(file, files);
    else files.push(file);
  }
  return files;
}

function roleRoute(output, file) {
  const relative = path.relative(output, file).split(path.sep).join('/');
  return `/${relative.replace(/\/index\.html$/, '/')}`;
}

async function rolePages(output) {
  const files = [];
  for (const language of ['cn', 'en']) {
    const directory = path.join(output, language, 'roles');
    await walkFiles(directory, files);
  }
  return files.filter(file => file.endsWith(`${path.sep}index.html`))
    .map(file => ({ file, route: roleRoute(output, file) }))
    .sort((left, right) => left.route.localeCompare(right.route));
}

function jsonLdForRolePage(document, route, canonical) {
  const html = findNode(document, node => node.tagName === 'html');
  const main = findNode(document, node => node.tagName === 'main');
  const breadcrumbNav = findNode(document, node => node.tagName === 'nav' && hasClass(node, 'reading-breadcrumb'));
  const breadcrumbItems = findNodes(breadcrumbNav, node => node.tagName === 'li').map((item, index) => {
    const link = findNode(item, child => child.tagName === 'a');
    return {
      '@type': 'ListItem',
      position: index + 1,
      name: textContent(item),
      item: link ? new URL(getAttribute(link, 'href'), origin).href : canonical,
    };
  });
  const heading = textContent(findNode(main, node => node.tagName === 'h1'));
  const lead = textContent(findNode(main, node => node.tagName === 'p' && hasClass(node, 'reading-lead')));
  if (!breadcrumbItems.length || !heading || !lead) throw new Error(`Role page is missing visible SEO fields: ${route}`);
  const indexPage = route === '/cn/roles/' || route === '/en/roles/';
  const entity = {
    '@type': indexPage ? 'CollectionPage' : 'CreativeWork',
    '@id': `${canonical}#page`,
    url: canonical,
    name: heading,
    description: lead,
    inLanguage: getAttribute(html, 'lang'),
    mainEntityOfPage: canonical,
  };
  return {
    '@context': 'https://schema.org',
    '@graph': [{
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbItems,
    }, entity],
  };
}

async function standardizeRolePage({ file, route }) {
  const document = parse(await readFile(file, 'utf8'));
  const head = findNode(document, node => node.tagName === 'head');
  if (!head) throw new Error(`Role page has no head: ${route}`);
  const localizedRoute = route.replace(/^\/(?:cn|en)/, '');
  const canonicalNode = findNode(head, node => node.tagName === 'link' && getAttribute(node, 'rel').split(/\s+/).includes('canonical'));
  const canonical = getAttribute(canonicalNode, 'href');
  if (canonical !== origin + route) throw new Error(`Role page canonical mismatch: ${route}`);

  removeChildren(head, node => {
    if (node.tagName === 'script' && getAttribute(node, 'type') === 'application/ld+json') return true;
    if (node.tagName === 'link' && getAttribute(node, 'rel').split(/\s+/).includes('alternate')) return true;
    if (node.tagName !== 'meta') return false;
    const name = getAttribute(node, 'name');
    const property = getAttribute(node, 'property');
    return name === 'robots' || name === 'twitter:card' || property === 'og:type' || property === 'og:url';
  });

  const graph = JSON.stringify(jsonLdForRolePage(document, route, canonical)).replaceAll('<', '\\u003c');
  const fragment = parseFragment(`${alternates(localizedRoute)}
  <meta name="robots" content="max-image-preview:large">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${escape(canonical)}">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">${graph}</script>`);
  head.childNodes.push(...fragment.childNodes);
  await writeFile(file, serialize(document));
}

async function standardizeRolePages(output) {
  const pages = await rolePages(output);
  for (const page of pages) await standardizeRolePage(page);
  return pages.map(page => page.route);
}

async function assertSitemap(output, routes, roleRoutes) {
  const uniqueRoutes = [...new Set(routes)];
  if (uniqueRoutes.length !== routes.length) throw new Error('Sitemap routes contain duplicates');
  const routeSet = new Set(uniqueRoutes);
  const missing = [];
  for (const route of uniqueRoutes) {
    const file = path.join(output, route.slice(1), 'index.html');
    if (!(await stat(file, { throwIfNoEntry: false }))?.isFile()) {
      missing.push(route);
      continue;
    }
    const document = parse(await readFile(file, 'utf8'));
    const head = findNode(document, node => node.tagName === 'head');
    const title = findNode(head, node => node.tagName === 'title');
    const descriptions = findNodes(head, node => node.tagName === 'meta' && getAttribute(node, 'name') === 'description');
    const headings = findNodes(document, node => node.tagName === 'h1');
    if (!textContent(title) || descriptions.length !== 1 || !getAttribute(descriptions[0], 'content').trim() ||
        headings.length !== 1 || !textContent(headings[0])) throw new Error(`Missing or duplicate SEO fields: ${route}`);
    const graphs = findNodes(head, node => node.tagName === 'script' && getAttribute(node, 'type') === 'application/ld+json');
    if (!graphs.length) throw new Error(`Missing structured data: ${route}`);
    for (const graph of graphs) JSON.parse(graph.childNodes[0].value);
    // Check cross-chapter references in the static HTML, including links imported from the app manual.
    for (const anchor of findNodes(document, node => node.tagName === 'a')) {
      const target = new URL(getAttribute(anchor, 'href'), origin + route);
      if (target.origin !== origin) continue;
      if (target.pathname.endsWith('.md') || (/^\/(cn|en)\//.test(target.pathname) && target.pathname.endsWith('/') && !routeSet.has(target.pathname)))
        throw new Error(`Unknown local page on ${route}: ${target.pathname}`);
    }
    const canonical = findNodes(head, node => node.tagName === 'link' &&
      getAttribute(node, 'rel').toLowerCase().split(/\s+/).includes('canonical'));
    if (canonical.length !== 1 || getAttribute(canonical[0], 'href') !== origin + route) {
      throw new Error(`Sitemap canonical mismatch: ${route}`);
    }
    const unlocalized = route.replace(/^\/(?:cn|en)(?=\/)/, '');
    const expectedAlternates = Object.entries(languageTags)
      .map(([lang, tag]) => [tag, sitePath(unlocalized, lang)]);
    expectedAlternates.push(['x-default', sitePath(unlocalized, 'en')]);
    const alternates = findNodes(head, node => node.tagName === 'link' &&
      getAttribute(node, 'rel').toLowerCase().split(/\s+/).includes('alternate') && getAttribute(node, 'hreflang'));
    if (alternates.length !== expectedAlternates.length || expectedAlternates.some(([tag, href]) =>
      !routeSet.has(href) || !alternates.some(node =>
        getAttribute(node, 'hreflang') === tag && getAttribute(node, 'href') === origin + href))) {
      throw new Error(`Sitemap language alternates mismatch: ${route}`);
    }
    const blocked = findNode(head, node => node.tagName === 'meta' &&
      ['robots', 'baiduspider'].includes(getAttribute(node, 'name').toLowerCase()) &&
      getAttribute(node, 'content').toLowerCase().split(/[\s,]+/).some(value => value === 'noindex' || value === 'none'));
    if (blocked) throw new Error(`Sitemap route is not indexable: ${route}`);
  }
  if (missing.length) throw new Error(`Sitemap routes missing from dist: ${missing.join(', ')}`);
  const htmlFiles = (await walkFiles(output)).filter(file => file.endsWith('.html'));
  const roleHtmlFiles = htmlFiles.filter(file => /[\\/]roles[\/](?:.*[\/])?index\.html$/.test(file));
  if (roleHtmlFiles.length !== roleRoutes.length) {
    throw new Error(`Role page count mismatch: dist=${roleHtmlFiles.length}, sitemap=${roleRoutes.length}`);
  }
  return { htmlCount: htmlFiles.length, sitemapCount: uniqueRoutes.length, roleCount: roleRoutes.length };
}

function frame({ route, lang, title, description, heading, body, homepage, schema, modified, showLead = true }) {
  const copy = searchContent[lang];
  const canonical = origin + localized(route, lang);
  const chrome = sharedChrome(homepage, lang, route);
  const chapter = route.startsWith('/guides/') && route !== '/guides/';
  const faq = route === '/guides/faq/';
  const trail = [[copy.home, home[lang]]];
  if (chapter) trail.push([copy.guides, localized('/guides/', lang)]);
  trail.push([heading, localized(route, lang)]);
  const breadcrumb = {
    '@type': 'BreadcrumbList',
    itemListElement: trail.map(([name, url], index) => ({
      '@type': 'ListItem', position: index + 1, name, item: origin + url,
    })),
  };
  const graph = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [breadcrumb, {
      '@type': chapter ? 'TechArticle' : route === '/guides/' ? 'CollectionPage' : route === '/about/' ? 'AboutPage' : 'WebPage',
      '@id': canonical + '#page', url: canonical, name: heading, headline: title,
      description, inLanguage: languages[lang], mainEntityOfPage: canonical,
      isPartOf: { '@id': origin + '/#website' }, about: { '@id': origin + '/#desktop-app' },
      ...(modified && { dateModified: modified }),
    }, ...(schema ? [schema] : [])],
  }).replaceAll('<', '\\u003c');
  return `<!doctype html>
<html lang="${languages[lang]}" data-static-language="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#fcfcfc">
  <title>${escape(title)}</title>
  <meta name="description" content="${escape(description)}">
  <meta name="robots" content="max-image-preview:large">
  <link rel="canonical" href="${canonical}">
  ${alternates(route)}
  <meta property="og:type" content="${chapter ? 'article' : 'website'}">
  <meta property="og:site_name" content="Pi Bot">
  <meta property="og:title" content="${escape(title)}">
  <meta property="og:description" content="${escape(description)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${origin}/assets/og.jpg">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">${graph}</script>
  <link rel="icon" href="/assets/logo.svg" type="image/svg+xml">
  <script src="/display-init.js"></script>
  <link rel="stylesheet" href="/product-tokens.css">
  <link rel="stylesheet" href="/styles.css">
  <link rel="stylesheet" href="/display.css">
  <link rel="stylesheet" href="/reading.css">
  <script type="module" src="/site.js"></script>
  ${faq ? '<script type="module" src="/faq-page.js"></script>' : ''}
</head>
<body>
  <a class="skip-link" href="#main">${copy.skip}</a>
  ${chrome.header}
  <main id="main" class="reading-main${route === '/guides/' ? ' guide-directory' : chapter ? ' guide-article' : route === '/releases/' ? ' releases-page' : ''}">
    <nav class="reading-breadcrumb" aria-label="${escape(copy.breadcrumb)}"><ol>
      ${trail.map(([name, url], index) => index === trail.length - 1
        ? `<li aria-current="page">${escape(name)}</li>`
        : `<li><a href="${url}">${escape(name)}</a></li>`).join('')}
    </ol></nav>
    <h1>${escape(heading)}</h1>
    ${showLead ? `<p class="reading-lead">${escape(description)}</p>` : ''}
    ${body}
  </main>
  ${chrome.footer}
</body>
</html>
`;
}

async function workflowFigure(output, lang, [source, name, caption]) {
  const file = source === 'guides' ? `${name}-${lang}.png` : `${name}-${lang}-light.webp`;
  const relativePath = `assets/${source}/${file}`;
  const bytes = await readFile(path.join(output, relativePath));
  const [width, height] = source === 'guides' ? [bytes.readUInt32BE(16), bytes.readUInt32BE(20)] : [1920, 1200];
  const url = `/${relativePath}`;
  return `<figure class="reading-figure">
    <a href="${url}"><img src="${url}" width="${width}" height="${height}" alt="${escape(caption)}" loading="lazy" decoding="async"></a>
    <figcaption>${escape(caption)}</figcaption>
  </figure>`;
}

async function workflowSections(output, lang, items) {
  const sections = await Promise.all(items.map(async ([heading, body, screenshots]) => {
    if (!screenshots?.length) throw new Error(`Missing screenshot for ${lang}: ${heading}`);
    const figures = await Promise.all(screenshots.map(shot => workflowFigure(output, lang, shot)));
    return `<section class="reading-section walkthrough-step"><h3>${escape(heading)}</h3><p>${escape(body)}</p>${figures.join('\n')}</section>`;
  }));
  return sections.join('\n');
}

function guideIndex(articles, lang) {
  const copy = searchContent[lang];
  const shortcuts = guideGroups.map(({ id }) =>
    `<a href="#${id}">${escape(copy.guideGroups[id])}</a>`).join('');
  const groups = guideGroups.map(({ id, tone, slugs }) => {
    const cards = slugs.map(slug => {
      const { heading, description } = articles.find(article => article.slug === slug);
      return `<li><a class="guide-card" href="${localized(`/guides/${slug}/`, lang)}">
        <h3>${escape(heading)}<span aria-hidden="true">↗</span></h3><p>${escape(description)}</p>
      </a></li>`;
    }).join('\n');
    return `<section class="guide-collection tone-${tone}" id="${id}"><h2>${escape(copy.guideGroups[id])}</h2><ul class="guide-list">${cards}</ul></section>`;
  }).join('\n');
  return `<nav class="reading-links" aria-label="${escape(copy.contents)}">${shortcuts}</nav>${groups}`;
}

function chapterLayout(article, example, lang, articles) {
  const copy = searchContent[lang];
  const isFaq = article.slug === 'faq';
  const links = article.sections.map(({ id, label }) =>
    `<li><a href="#${escape(id)}">${escape(label)}</a></li>`).join('');
  const search = isFaq ? `<div class="faq-filter" hidden>
    <label for="faq-query">${escape(copy.findQuestion)}</label>
    <input type="search" id="faq-query" placeholder="${escape(copy.searchExample)}">
    <p id="faq-no-results" role="status" hidden>${escape(copy.noResults)}</p>
  </div>` : '';
  const group = guideGroups.find(({ slugs }) => slugs.includes(article.slug));
  const related = group.slugs.filter(slug => slug !== article.slug).map(slug => articles.find(item => item.slug === slug));
  const relatedTitle = lang === 'en' ? 'Related guides' : '相关教程';
  const relatedLinks = `<nav class="guide-related" aria-label="${relatedTitle}"><h2>${relatedTitle}</h2><ul>${related.map(item => `<li><a href="${localized('/guides/' + item.slug + '/', lang)}">${escape(item.heading)}</a></li>`).join('')}</ul><a href="${localized('/guides/', lang)}">${escape(copy.guides)} ↗</a></nav>`;
  return `<div class="guide-layout">
    <aside><nav class="guide-toc" aria-label="${escape(copy.contents)}"><p>${escape(copy.contents)}</p><ul>${links}</ul></nav></aside>
    <article class="guide-content">${search}${article.html}${example}${relatedLinks}</article>
  </div>`;
}

function downloadSections(config, lang) {
  const copy = searchContent[lang];
  const page = copy.downloadPage;
  const availablePlatforms = config.platforms ?? {};
  const ios = page.iosBeta;
  // The iOS beta lives on TestFlight, outside releases.json: an outbound link with no click count,
  // listed under the phone group next to Android so both phones are found in one place.
  const iosRow = ios
    ? `<li id="ios-beta"><strong>${escape(ios.name)}</strong><a class="button" href="${escape(ios.url)}" target="_blank" rel="noopener" aria-label="${escape(copy.groups[1] + ' · ' + ios.name)}">${escape(ios.action)}</a></li>`
    : '';
  const groups = downloads.map((keys, index) => {
    const rows = keys.filter(key => availablePlatforms[key]?.url).map(key => {
      const item = availablePlatforms[key];
      const platform = escape(copy.platformNames[key]);
      const url = new URL(item.url, origin + '/');
      const href = url.origin === origin ? url.pathname + url.search + url.hash : url.href;
      return `<li><strong>${platform}</strong><a class="button" href="${escape(href)}" data-download-link rel="nofollow" aria-label="${escape(copy.downloadButtons + ' · ' + copy.groups[index] + ' · ' + copy.platformNames[key])}">${copy.downloadButtons}</a></li>`;
    });
    if (index === 1 && iosRow) rows.push(iosRow);
    const note = index === 1 && iosRow && ios.note ? `<p>${escape(ios.note)}</p>` : '';
    return rows.length ? `<section class="reading-section"><h2>${copy.groups[index]}</h2>${note}<ul class="installer-list">${rows.join('\n')}</ul></section>` : '';
  }).filter(Boolean);
  if (!groups.length) return `<p id="installation" class="reading-section">${copy.unavailable}</p>`;
  const releasesLabel = lang === 'en' ? 'Update path and what changed in each version' : '更新路径与每个版本的更新内容';
  const voiceLabel = lang === 'en' ? 'Set up desktop voice input and conversations' : '设置桌面语音输入和语音对话';
  const current = config.version ? `<p><strong>${copy.available} · v${escape(config.version)}</strong> · <a href="/releases/#v${escape(config.version)}">${releasesLabel}</a></p>` : '';
  const mac = (availablePlatforms['mac-x64']?.url || availablePlatforms['mac-arm64']?.url)
    ? `<p>${escape(page.mac)}</p>` : '';
  const resident = page.resident;
  const residentSection = `<section id="resident-host" class="reading-section"><h2>${escape(resident.heading)}</h2>
    <p>${escape(resident.summary)}</p><ul>
    <li><a href="/guides/resident-host/">${escape(resident.guide)}</a></li>
    <li><a href="${sourceRepository}/releases/latest">${escape(resident.releases)}</a></li>
    </ul></section>`;
  const ext = page.browserExtension;
  const extensionSection = ext?.items?.length
    ? `<section id="browser-extension" class="reading-section"><h2>${escape(ext.heading)}</h2><p>${escape(ext.intro)}</p><ul class="installer-list">${ext.items.map(item => `<li><strong>${escape(item.name)}</strong><a class="button" href="${escape(item.url)}" target="_blank" rel="noopener" aria-label="${escape(ext.heading + ' · ' + item.name)}">${escape(item.action)}</a></li>`).join('\n')}</ul></section>`
    : '';
  return `<div class="reading-section">${current}<p>${escape(page.versions)} <a href="/guides/voice-conversation/">${voiceLabel}</a></p></div>
  <section id="download-statistics" class="download-statistics" data-download-stats="detailed" data-no-translate aria-label="${lang === 'en' ? 'Website download click statistics' : '官网下载点击统计'}" aria-busy="true">${downloadStatsMarkup(lang, true)}</section>
  ${groups.join('\n')}
  ${residentSection}
  ${extensionSection}
  <section id="installation" class="reading-section"><h2>${page.installation}</h2>${mac}
    <p>${escape(page.other)}</p><p><a href="/guides/getting-started/">${escape(page.setupGuide)}</a></p>
  </section>`;
}

export async function buildSearchPages(output, config, currentRelease) {
  const routes = [];
  const write = async (url, html) => {
    const directory = path.join(output, url.slice(1));
    await mkdir(directory, { recursive: true });
    const lang = url.startsWith('/en/') ? 'en' : 'zh';
    await writeFile(path.join(directory, 'index.html'), localizePageLinks(html, lang));
    routes.push(url);
  };

  const sourceHomepage = path.join(output, 'index.html');
  const source = await readFile(sourceHomepage, 'utf8');
  await writeFile(sourceHomepage, source.replace(/(<section class="download-statistics"[^>]*>)(<\/section>)/, `$1${downloadStatsMarkup('zh')}$2`));
  const homepage = {
    zh: await localizedHomepage(sourceHomepage, 'zh', currentRelease.version),
    en: await localizedHomepage(sourceHomepage, 'en', currentRelease.version),
  };
  // The shared component owns its bilingual text, so the homepage's generic translator skips it.
  homepage.en = homepage.en.replace(/(<section class="download-statistics"[^>]*>)[\s\S]*?(<\/section>)/, `$1${downloadStatsMarkup('en')}$2`).replace('aria-label="官网下载点击统计"', 'aria-label="Website download click statistics"');
  await write(home.zh, homepage.zh);
  await write(home.en, homepage.en);
  // A static-host fallback stays English; the Worker negotiates the root URL.
  await writeFile(sourceHomepage, localizePageLinks(homepage.en, 'en'));
  for (const page of ['privacy', 'terms']) {
    const file = path.join(output, page, 'index.html');
    const source = await readFile(file, 'utf8');
    for (const lang of ['zh', 'en']) {
      const route = `/${page}/`;
      await write(localized(route, lang), applyLegalChrome(source, sharedChrome(homepage[lang], lang, route), lang, route));
    }
    await rm(path.dirname(file), { recursive: true });
  }

  const manuals = {};
  const lastModified = new Map();
  for (const [lang, copy] of Object.entries(searchContent)) {
    const render = options => frame({ ...options, lang, homepage: homepage[lang] });
    const articles = (await buildManual(output, lang)).map(article => {
      const description = guideDescriptions[lang][article.slug];
      if (!description) throw new Error(`Missing guide description: ${lang}/${article.slug}`);
      return { ...article, description };
    });
    manuals[lang] = articles;
    for (const page of productIdentity(config, lang, escape)) {
      const route = localized(page.route, lang);
      if (page.modified) lastModified.set(route, page.modified);
      await write(route, render(page));
    }
    const guides = copy.guidesPage;
    await write(localized('/guides/', lang), render({
      route: '/guides/', title: guides.title, description: guides.intro, heading: guides.heading,
      body: guideIndex(articles, lang),
    }));
    const download = copy.downloadPage;
    await write(localized('/download/', lang), render({
      route: '/download/', title: download.title(config.version), description: download.intro(config.version), heading: download.heading,
      body: downloadSections(config, lang),
      schema: appEntity(lang),
    }));
    for (const article of articles) {
      const route = `/guides/${article.slug}/`;
      const walkthrough = copy.articles.find(({ slug }) => slug === article.slug);
      const example = walkthrough
        ? `<h2 class="guide-example-title">${escape(copy.workflowExample)}</h2>${await workflowSections(output, lang, walkthrough.sections)}`
        : '';
      const modified = guideModified(article.file);
      if (modified) lastModified.set(localized(route, lang), modified);
      const faqSchema = article.faq?.length && {
        '@type': 'FAQPage', '@id': origin + localized(route, lang) + '#faq', inLanguage: languages[lang],
        mainEntity: article.faq.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })),
      };
      await write(localized(route, lang), render({
        route, title: `${article.heading} | Pi Bot`, description: article.description,
        heading: article.heading, showLead: true, modified, schema: faqSchema || undefined,
        body: chapterLayout(article, example, lang, articles),
      }));
    }
  }

  const roleRoutes = await standardizeRolePages(output);
  const allRoutes = [...routes, ...roleRoutes];
  const stats = await assertSitemap(output, allRoutes, roleRoutes);
  const entries = allRoutes.map(route => {
    const modified = lastModified.get(route);
    return `  <url><loc>${origin}${route}</loc>${modified ? `<lastmod>${modified}</lastmod>` : ''}</url>`;
  }).join('\n');
  await writeFile(path.join(output, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`);
  await writeLlmsFiles(output, manuals, currentRelease);
  console.log(`Built search pages: HTML=${stats.htmlCount} / sitemap=${stats.sitemapCount} / roles=${stats.roleCount}`);
}
