// 文章（blog/<代號>/index.html）的結構化資料、文章列表、首頁的「最新文章」與 sitemap，全部從文章頁面本身產生。
// 用法：node scripts/sync-blog.mjs　新增文章、改了標題／說明／日期／常見問題就跑一次，再一起提交。
//
// 每篇文章頁面要有：
//   <link rel="canonical" href="https://www.foci-app.com/blog/<代號>/" />
//   <meta name="description" content="…" />
//   <meta property="og:image" content="https://www.foci-app.com/assets/blog/<代號>.jpg" />＋og:image:width／height（封面，列表也用這張；
//     產生方式見 ~/Developer/foci-store-shots/blog-cover.cjs）
//   <h1>…</h1>
//   <time class="published" datetime="YYYY-MM-DDTHH:MM+08:00">，改過內容再加 <time class="updated" datetime="…">
//     （頁面只顯示日期；時間用來排同一天發的文章，也寫進結構化資料。只寫 YYYY-MM-DD 也可以，當成那天 00:00）
//   <!-- blog-jsonld:start --><!-- blog-jsonld:end -->（BlogPosting＋麵包屑＋常見問題寫在這中間）
//   常見問題照首頁的格式：<details name="faq"><summary>問題</summary><div class="answer">答案</div></details>
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { escapeHtml, extractFaq, faqEntities, jsonLdScript, replaceBetween, toPlainText } from './lib/page-text.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BLOG_DIR = path.join(ROOT, 'blog');
const SITE = 'https://www.foci-app.com';
const BLOG_URL = `${SITE}/blog/`;
/** 台灣時間：日期，或日期＋時間（固定 +08:00） */
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}\+08:00)?$/;
/** 首頁「最新文章」放幾篇（首頁版面是兩欄並排） */
const HOME_POST_COUNT = 2;

const MARKERS = {
  jsonLd: ['<!-- blog-jsonld:start -->', '<!-- blog-jsonld:end -->'],
  list: ['<!-- blog-list:start -->', '<!-- blog-list:end -->'],
  home: ['<!-- home-posts:start -->', '<!-- home-posts:end -->'],
  sitemap: ['<!-- blog:start -->', '<!-- blog:end -->'],
};

function pick(page, pattern, what, label) {
  const match = page.match(pattern);
  if (!match) throw new Error(`${label} 找不到 ${what}`);
  return match[1].trim();
}

function pickDate(page, className, label, { required }) {
  const match = page.match(new RegExp(`<time class="${className}" datetime="([^"]+)"`));
  if (!match) {
    if (required) throw new Error(`${label} 找不到 <time class="${className}">`);
    return null;
  }
  if (!DATE_PATTERN.test(match[1])) {
    throw new Error(`${label} 的 ${className} 日期格式要是 YYYY-MM-DDTHH:MM+08:00 或 YYYY-MM-DD：${match[1]}`);
  }
  return match[1];
}

/** 比較先後用的毫秒數；只有日期的當成那天台灣時間 00:00 */
function timeOf(date) {
  return Date.parse(date.length === 10 ? `${date}T00:00+08:00` : date);
}

function readArticle(slug, page) {
  const label = `blog/${slug}/index.html`;
  const url = pick(page, /<link rel="canonical" href="([^"]+)"/, 'canonical', label);
  if (url !== `${BLOG_URL}${slug}/`) throw new Error(`${label} 的 canonical 應該是 ${BLOG_URL}${slug}/，現在是 ${url}`);
  const published = pickDate(page, 'published', label, { required: true });
  const updated = pickDate(page, 'updated', label, { required: false });
  const image = pick(page, /<meta property="og:image" content="([^"]+)"/, 'og:image', label);
  if (!image.startsWith(`${SITE}/`)) throw new Error(`${label} 的 og:image 要放在官網上：${image}`);
  const cover = image.slice(SITE.length);
  if (!existsSync(path.join(ROOT, cover))) throw new Error(`${label} 的封面不存在：${cover}`);
  return {
    slug,
    label,
    url,
    title: toPlainText(pick(page, /<h1[^>]*>([\s\S]*?)<\/h1>/, '<h1>', label)),
    description: toPlainText(pick(page, /<meta name="description" content="([^"]+)"/, 'meta description', label)),
    image,
    cover,
    coverWidth: Number(pick(page, /<meta property="og:image:width" content="(\d+)"/, 'og:image:width', label)),
    coverHeight: Number(pick(page, /<meta property="og:image:height" content="(\d+)"/, 'og:image:height', label)),
    published,
    modified: updated ?? published,
    faq: extractFaq(page, label),
  };
}

function articleJsonLd(article) {
  const graph = [
    {
      '@type': 'BlogPosting',
      '@id': `${article.url}#article`,
      headline: article.title,
      description: article.description,
      image: article.image,
      datePublished: article.published,
      dateModified: article.modified,
      inLanguage: 'zh-Hant',
      mainEntityOfPage: article.url,
      author: { '@type': 'Organization', name: 'Foci 團隊', url: `${SITE}/` },
      publisher: {
        '@type': 'Organization',
        name: 'Foci',
        url: `${SITE}/`,
        logo: { '@type': 'ImageObject', url: `${SITE}/assets/icon-180.png` },
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Foci', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: '文章', item: BLOG_URL },
        { '@type': 'ListItem', position: 3, name: article.title, item: article.url },
      ],
    },
  ];
  if (article.faq.length > 0) {
    graph.push({ '@type': 'FAQPage', '@id': `${article.url}#faq`, mainEntity: faqEntities(article.faq) });
  }
  return `\n${jsonLdScript({ '@context': 'https://schema.org', '@graph': graph })}\n  `;
}

function formatDate(date) {
  const [year, month, day] = date.slice(0, 10).split('-').map(Number);
  return `${year} 年 ${month} 月 ${day} 日`;
}

/**
 * 標題文字：標題設了 word-break: keep-all，只在空格和 <wbr> 換行。
 * 空格換成 &nbsp;（「5 種」不會斷成「5／種」），中文標點後面加 <wbr>，所以只在標點後換行。
 * 文章頁的 <h1> 手寫，照同樣的規則寫。
 */
function titleHtml(title) {
  return escapeHtml(title).replaceAll(' ', '&nbsp;').replace(/([？，：、！；])/g, '$1<wbr>');
}

function coverImg(article, extra) {
  return `<img src="${article.cover}" width="${article.coverWidth}" height="${article.coverHeight}" alt="" ${extra} />`;
}

/** 最新一篇：大封面＋標題、說明 */
function featureHtml(article) {
  return [
    '<section class="feature" aria-labelledby="feature-title">',
    '      <div class="grid">',
    `        <a class="feature-link" href="/blog/${article.slug}/">`,
    `          <div class="feature-cover" data-reveal>${coverImg(article, 'fetchpriority="high"')}</div>`,
    '          <div class="feature-text" data-reveal>',
    `            <h2 id="feature-title">${titleHtml(article.title)}</h2>`,
    `            <p>${escapeHtml(article.description)}</p>`,
    `            <p class="feature-meta"><time datetime="${article.published}">${formatDate(article.published)}</time><span class="more text-link">閱讀全文</span></p>`,
    '          </div>',
    '        </a>',
    '      </div>',
    '    </section>',
  ].join('\n');
}

/** 其他文章：小封面＋標題，只有兩篇以上才有 */
function archiveHtml(articles) {
  const items = articles.map((a) => [
    '          <li data-reveal>',
    `            <a href="/blog/${a.slug}/">`,
    `              <div class="thumb">${coverImg(a, 'loading="lazy"')}</div>`,
    '              <div>',
    `                <h3>${titleHtml(a.title)}</h3>`,
    `                <time datetime="${a.published}">${formatDate(a.published)}</time>`,
    '              </div>',
    '            </a>',
    '          </li>',
  ].join('\n'));
  return [
    '<section class="archive" aria-labelledby="archive-title">',
    '      <div class="grid">',
    '        <h2 id="archive-title" data-reveal>更多文章</h2>',
    '        <ul class="posts">',
    ...items,
    '        </ul>',
    '      </div>',
    '    </section>',
  ].join('\n');
}

function listHtml(articles) {
  const [newest, ...rest] = articles;
  const blocks = [featureHtml(newest)];
  if (rest.length > 0) blocks.push(archiveHtml(rest));
  return `\n    ${blocks.join('\n    ')}\n    `;
}

/** 首頁最下方「最新文章」：最新幾篇的封面＋標題＋日期 */
function homePostsHtml(articles) {
  const items = articles.slice(0, HOME_POST_COUNT).map((a) => [
    '          <li class="home-post" data-reveal>',
    `            <a href="/blog/${a.slug}/">`,
    `              <div class="thumb">${coverImg(a, 'loading="lazy"')}</div>`,
    `              <h3>${titleHtml(a.title)}</h3>`,
    `              <time datetime="${a.published}">${formatDate(a.published)}</time>`,
    '            </a>',
    '          </li>',
  ].join('\n'));
  return `\n${items.join('\n')}\n          `;
}

function sitemapXml(articles) {
  const newest = articles.reduce((max, a) => (timeOf(a.modified) > timeOf(max) ? a.modified : max), articles[0].modified);
  const entries = [
    { loc: BLOG_URL, lastmod: newest },
    ...articles.map((a) => ({ loc: a.url, lastmod: a.modified })),
  ];
  const urls = entries.map(({ loc, lastmod }) => `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`);
  return `\n${urls.join('\n')}\n  `;
}

async function updateFile(filePath, transform) {
  const before = await readFile(filePath, 'utf8');
  const after = transform(before);
  if (after === before) return false;
  await writeFile(filePath, after);
  return true;
}

async function loadArticles() {
  const entries = await readdir(BLOG_DIR, { withFileTypes: true });
  const slugs = entries
    .filter((entry) => entry.isDirectory() && existsSync(path.join(BLOG_DIR, entry.name, 'index.html')))
    .map((entry) => entry.name);
  const articles = [];
  for (const slug of slugs) {
    const page = await readFile(path.join(BLOG_DIR, slug, 'index.html'), 'utf8');
    articles.push(readArticle(slug, page));
  }
  // 新的在前；同一時間照代號排，結果才固定
  return articles.sort((a, b) => timeOf(b.published) - timeOf(a.published) || a.slug.localeCompare(b.slug));
}

const articles = await loadArticles();
if (articles.length === 0) throw new Error('blog/ 底下沒有任何文章');

const changed = [];
for (const article of articles) {
  const filePath = path.join(BLOG_DIR, article.slug, 'index.html');
  const [start, end] = MARKERS.jsonLd;
  if (await updateFile(filePath, (page) => replaceBetween(page, start, end, articleJsonLd(article), article.label))) {
    changed.push(article.label);
  }
}
if (await updateFile(path.join(BLOG_DIR, 'index.html'), (page) => replaceBetween(page, ...MARKERS.list, listHtml(articles), 'blog/index.html'))) {
  changed.push('blog/index.html');
}
if (await updateFile(path.join(ROOT, 'index.html'), (page) => replaceBetween(page, ...MARKERS.home, homePostsHtml(articles), 'index.html'))) {
  changed.push('index.html');
}
if (await updateFile(path.join(ROOT, 'sitemap.xml'), (xml) => replaceBetween(xml, ...MARKERS.sitemap, sitemapXml(articles), 'sitemap.xml'))) {
  changed.push('sitemap.xml');
}

console.log(`文章 ${articles.length} 篇；${changed.length > 0 ? `已更新：${changed.join('、')}` : '全部已是最新'}`);
