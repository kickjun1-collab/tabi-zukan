// すべての図鑑の末尾に差し込む小さな部品。
// 本棚へ戻るボタン、チェックの保存、読みかけの位置、圏外での外部リンクの案内を受け持つ。
(function () {
  var host = document.createElement('div');
  var root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<style>a,p{position:fixed;z-index:2147483647;left:max(12px,env(safe-area-inset-left));bottom:calc(12px + env(safe-area-inset-bottom));font:700 15px/1.5 system-ui,sans-serif;color:#fff;background:rgba(35,30,27,.88);border-radius:99px;margin:0}a{padding:11px 18px;text-decoration:none}p{right:12px;bottom:calc(70px + env(safe-area-inset-bottom));padding:12px 18px;border-radius:14px}p:empty{display:none}@media print{a,p{display:none}}</style><a href="./">‹ 本棚</a><p role="status"></p>';
  document.body.appendChild(host);
  var links = window.tabi || {};
  if (links.back) {
    var home = root.querySelector('a');
    home.href = links.back.href;
    home.textContent = '‹ ' + links.back.label;
  }
  (links.parts || []).forEach(function (p) { // この図鑑の中に、触る実験などの入口を置く
    var toc = p.toc && document.querySelector(p.toc);
    function card() {
      var box = document.createElement('div'), r = box.attachShadow({ mode: 'open' });
      r.innerHTML = '<style>a{display:flex;align-items:center;gap:14px;margin:18px 0;padding:16px 18px;border-radius:20px;background:#0f6b68;color:#fff;text-decoration:none;font-weight:700;line-height:1.5}a:focus-visible{outline:4px solid #ffb43b;outline-offset:3px}i{font-size:40px;font-style:normal}b{display:block;font-size:1.1em}span{flex:1}small{font-size:.8em}</style><a><i aria-hidden="true"></i><span><small></small><b></b></span><em aria-hidden="true">›</em></a>';
      r.querySelector('a').href = p.href;
      if (p.color) r.querySelector('a').style.background = p.color;
      r.querySelector('i').textContent = p.icon || '';
      r.querySelector('small').textContent = p.kind;
      r.querySelector('b').textContent = p.title;
      return box;
    }
    var spots = [].concat(p.before).map(function (q) { return document.querySelector(q); }).filter(Boolean);
    spots.forEach(function (at) { at.parentNode.insertBefore(card(), at); });
    if (!spots.length) document.body.insertBefore(card(), document.body.firstChild); // 置き場所が見つからなくても、入口はなくさない
    if (toc) {
      var a = toc.cloneNode(false), icon = document.createElement('span');
      a.href = p.href;
      icon.textContent = p.icon || '';
      a.append(icon, ' ' + p.kind);
      toc.after(a);
    }
  });
  var toast = root.querySelector('p'), timer;
  function say(t) {
    toast.textContent = t;
    clearTimeout(timer);
    timer = setTimeout(function () { toast.textContent = ''; }, 5000);
  }
  function read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { say('記録を保存できませんでした。端末の空き容量を確かめてください。'); } }

  function boxes() { return [].slice.call(document.querySelectorAll('input[type=checkbox],input[type=radio]')); }
  function key(b, i) { return b.id || (b.name ? b.name + '=' + b.value + '#' + i : '#' + i); }
  function quizzes() { return [].slice.call(document.querySelectorAll('details')).filter(function (d) { return /クイズ/.test((d.querySelector('summary') || d).textContent); }); }
  var ready = false;
  function save() {
    if (!ready) return;
    var all = boxes(), state = {}, checks = all.filter(function (b) { return b.type === 'checkbox'; });
    all.forEach(function (b, i) { state[key(b, i)] = b.checked; });
    if (all.length) write('__checks', state);
    write('__progress', { done: checks.filter(function (b) { return b.checked; }).length, total: checks.length, quiz: quizzes().filter(function (d) { return d.open; }).length, quizTotal: quizzes().length });
    if (quizzes().length) write('__quiz', quizzes().map(function (d) { return d.open; }));
  }
  function restore() {
    var state = read('__checks') || {};
    var all = boxes(), old = Object.keys(state);
    // 図鑑が作り直されて目印が変わっても、並び順で記録を引き継ぐ（後ろに足した分は、まだのまま）
    var byOrder = old.length > 0 && old.length <= all.length && !all.some(function (b, i) { return key(b, i) in state; });
    all.forEach(function (b, i) {
      var v = state[byOrder ? old[i] : key(b, i)];
      if (typeof v === 'boolean' && v !== b.checked) {
        b.checked = v;
        b.dispatchEvent(new Event('input', { bubbles: true }));
        b.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    var quiz = read('__quiz') || [];
    quizzes().forEach(function (d, i) { if (quiz[i]) d.open = true; });
    ready = true;
    save();
    var target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) target.scrollIntoView({ behavior: 'instant' });
    else if (read('__y')) scrollTo({ top: read('__y'), behavior: 'instant' });
  }
  function leave() { save(); if (ready) write('__y', Math.round(scrollY)); }
  document.addEventListener('change', save);
  document.addEventListener('toggle', save, true); // toggleは上に伝わらないので捕捉側で受ける
  document.addEventListener('click', function () { setTimeout(save, 0); }); // リセットボタンなど
  addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') leave(); });

  // 地図のボタン（data-map="緯度,経度"）は、iPhone・iPadではGoogleマップのアプリを直接開く。圏外でも開ける
  if (/iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) {
    document.querySelectorAll('a[data-map]').forEach(function (a) { a.href = 'comgooglemaps://?daddr=' + a.dataset.map + '&directionsmode=driving'; });
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (a && /^https?:/.test(a.getAttribute('href')) && !navigator.onLine) {
      e.preventDefault();
      say('いまは圏外です。このリンクは電波のある場所で開けます。');
    }
  });
  if (navigator.serviceWorker && navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', function () { say('新しい版を保存しました。次に開くと切り替わります。'); });
  }
  if (document.readyState === 'complete') setTimeout(restore, 0);
  else addEventListener('load', function () { setTimeout(restore, 0); });
})();
