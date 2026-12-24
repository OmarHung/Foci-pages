// 把首頁「常見問題」的問答寫成 FAQPage 結構化資料（介於 faq-jsonld:start / faq-jsonld:end 之間）。
// 用法：node scripts/sync-faq.mjs　改了首頁 FAQ 的題目或答案就要跑一次，再一起提交。
// 結構化資料的文字必須和畫面上的一致（Google 的規定），所以一律從 HTML 產生，不要手改。
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { extractFaq, faqEntities, jsonLdScript, replaceBetween } from './lib/page-text.mjs';

const PAGE_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html');
const START = '<!-- faq-jsonld:start -->';
const END = '<!-- faq-jsonld:end -->';

function renderJsonLd(items) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': 'https://www.foci-app.com/#faq',
    inLanguage: 'zh-Hant',
    mainEntity: faqEntities(items),
  };
  return `\n${jsonLdScript(data)}\n  `;
}

const page = await readFile(PAGE_PATH, 'utf8');
const items = extractFaq(page, 'index.html');
if (items.length === 0) throw new Error('index.html 找不到任何 <details name="faq">，格式可能改了');

const next = replaceBetween(page, START, END, renderJsonLd(items), 'index.html');
if (next === page) {
  console.log(`FAQ 結構化資料已是最新（${items.length} 題）`);
} else {
  await writeFile(PAGE_PATH, next);
  console.log(`已更新 FAQ 結構化資料（${items.length} 題）`);
}
