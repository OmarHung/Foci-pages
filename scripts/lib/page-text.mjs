// 首頁與文章共用：從 HTML 取出純文字、常見問題，以及寫進頁面的工具。
// 結構化資料的文字必須和畫面上的一致（Google 的規定），所以一律從 HTML 產生，不要手改。

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
const FAQ_PATTERN = /<details name="faq">\s*<summary>([\s\S]*?)<\/summary>\s*<div class="answer">([\s\S]*?)<\/div>\s*<\/details>/g;

export function toPlainText(html) {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (entity) => ENTITIES[entity])
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** 頁面裡所有 <details name="faq"> 的問答；沒有就回空陣列，有一題是空的就丟錯 */
export function extractFaq(page, label) {
  const items = [...page.matchAll(FAQ_PATTERN)].map(([, question, answer]) => ({
    question: toPlainText(question),
    answer: toPlainText(answer),
  }));
  const broken = items.find((item) => !item.question || !item.answer);
  if (broken) throw new Error(`${label} 有一題的問題或答案是空的：${JSON.stringify(broken)}`);
  return items;
}

export function faqEntities(items) {
  return items.map(({ question, answer }) => ({
    '@type': 'Question',
    name: question,
    acceptedAnswer: { '@type': 'Answer', text: answer },
  }));
}

/** 結構化資料的 <script>；防止文字裡的「</」提早結束 <script> */
export function jsonLdScript(data, indent = '  ') {
  const json = JSON.stringify(data, null, 2).replaceAll('</', '<\\/');
  return `${indent}<script type="application/ld+json">\n${json}\n${indent}</script>`;
}

/** 把 start／end 標記之間換成 content（標記保留）；找不到標記就丟錯 */
export function replaceBetween(page, start, end, content, label) {
  const from = page.indexOf(start);
  const to = page.indexOf(end);
  if (from === -1 || to === -1 || to < from) throw new Error(`${label} 找不到 ${start} / ${end} 標記`);
  return page.slice(0, from) + start + content + end + page.slice(to + end.length);
}
