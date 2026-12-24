/* 文章頁與文章列表共用：進場動畫（同首頁的 data-reveal）、交集圖看得到時慢慢飄。
   沒有 JS、或系統設定減少動態時，內容直接顯示。 */
(function () {
  var root = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) return;
  root.classList.add('js');

  try {
    document.querySelectorAll('section, header').forEach(function (sec) {
      sec.querySelectorAll('[data-reveal]').forEach(function (el, i) {
        el.style.transitionDelay = Math.min(i, 6) * 80 + 'ms';
      });
    });
    var reveal = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); reveal.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    document.querySelectorAll('[data-reveal]').forEach(function (el) { reveal.observe(el); });

    var drift = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.classList.toggle('is-moving', e.isIntersecting); });
    });
    document.querySelectorAll('.venn').forEach(function (el) { drift.observe(el); });
  } catch (err) {
    // 出錯時把內容全部顯示出來，不能讓文字一直藏著
    root.classList.remove('js');
  }
})();
