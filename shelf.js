import { bookPrefix, catalog, savedPhrase, unlock } from './core.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};

function cover(trip) {
  if (trip.cover) return el('img', { src: trip.cover, alt: '' });
  const [sky, mid, low] = trip.colors;
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 400 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="400" height="150"/><circle cx="318" cy="42" r="17" fill="#fff3d6"/>
    <path d="M0 96 52 60l34 20 58-46 48 40 40-22 62 44 46-24 60 34v60H0z"/>
    <path d="M0 118q90-26 190-8t210-6v46H0z"/></svg>`;
  const s = t.content.firstElementChild;
  s.children[0].style.fill = sky;
  s.children[2].style.fill = mid;
  s.children[3].style.fill = low;
  return s;
}

// 図鑑と、その中に入っている部品（into）の達成数を合わせる。まだ開いていなければ何も出さない。
function progress(trip, book) {
  const sum = { done: 0, total: 0, quiz: 0, quizTotal: 0 };
  let opened = false;
  for (const b of trip.books.filter((x) => x === book || x.into?.book === book.id)) {
    let p = null;
    try {
      p = JSON.parse(localStorage.getItem(bookPrefix(`${trip.id}/${b.id}`) + '__progress'));
    } catch { /* 壊れた記録は、まだ開いていないものとして扱う */ }
    opened ||= !!p;
    p ||= { total: b.checks };
    for (const k in sum) sum[k] += p[k] || 0;
  }
  return opened && (sum.total || sum.quizTotal) ? sum : null;
}

function draw(trips) {
  $('shelf').replaceChildren(...trips.map((t) => el('article', { className: 'trip' },
    cover(t),
    el('header', {}, el('h2', { textContent: t.title }), el('p', { textContent: [t.subtitle, t.dates].filter(Boolean).join('　') }),
      el('p', { textContent: `内容の更新日 ${t.updated}` })),
    ...t.books.filter((b) => !b.into).map((b) => {
      const id = `${t.id}/${b.id}`;
      const a = el('a', { className: 'book', href: `book.html?b=${id}` },
        el('b', { textContent: b.kind }), el('span', { textContent: b.title }), el('i', { textContent: '›', ariaHidden: 'true' }));
      const p = progress(t, b);
      if (p) {
        a.append(el('span', { textContent: [p.total && `ミッション ${p.done}/${p.total}`, p.quizTotal && `クイズ ${p.quiz}/${p.quizTotal}`].filter(Boolean).join('　') }),
          el('progress', { value: p.done + p.quiz, max: p.total + p.quizTotal, ariaLabel: 'ミッションとクイズの達成数' }));
      }
      return a;
    }))));
}

// ---- 旅行の前日から最終日まで、いまの予定と次の3つを出す（時刻は端末の時計） ----
let plans = [];
function today() {
  const box = $('today'), now = new Date(), day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const when = (x) => new Date(x.at[0], x.at[1] - 1, x.at[2], x.at[3], x.at[4]);
  const p = plans.find(({ list }) => day(now) >= day(when(list[0])) - 864e5 * 1.1 && day(now) <= day(when(list.at(-1))));
  box.hidden = !p;
  if (!p) return;
  const wide = box.querySelector('details')?.open;
  const next = p.list.findIndex((x) => when(x) > now), from = next < 0 ? p.list.length : next;
  const cur = from > 0 && day(when(p.list[from - 1])) === day(now) ? p.list[from - 1] : null;
  const row = (x, tag) => {
    const n = el(x.to ? 'a' : 'div', { className: 'row' }, el('time', { textContent: x.time }),
      el('span', {}, el('b', { textContent: x.name }), ...(x.note ? [el('small', { textContent: x.note })] : [])), el('i', { textContent: tag }));
    if (x.to) n.href = `book.html?b=${p.book}#${x.to}`;
    return el('div', { className: 'line' + (tag === 'いま' ? ' cur' : '') }, n, ...(x.maps.length ? [el('div', { className: 'navs' },
      ...x.maps.map(([at, label]) => el('a', { className: 'nav', href: mapUrl(at), textContent: label, ariaLabel: `${label}（Googleマップで経路を開く）` })))] : []));
  };
  const label = (x) => {
    const gap = Math.round((day(when(x)) - day(now)) / 864e5);
    return gap === 0 ? '' : gap === 1 ? 'あす' : `${x.at[1]}/${x.at[2]}`;
  };
  const soon = p.list.slice(from, from + 3), base = soon[0] || cur;
  const all = p.list.filter((x) => day(when(x)) === day(when(cur || base)));
  box.replaceChildren(el('h2', { textContent: '🧭 いまの予定' }), ...(cur ? [row(cur, 'いま')] : []),
    ...soon.map((x, i) => row(x, label(x) || (i ? '' : 'つぎ'))),
    el('details', { open: !!wide }, el('summary', { textContent: `${all[0].at[1]}/${all[0].at[2]} の予定をぜんぶ見る` }), ...all.map((x) => row(x, x === cur ? 'いま' : ''))),
    el('p', { className: 'sub', textContent: '予定表の時刻で表示しています。場所を押すと、解説が開きます。🚗を押すと、Googleマップの経路が開きます（アプリが必要）。' }));
}
setInterval(today, 30000);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && today());

// iPhone・iPadはアプリを直接開く。https のリンクと違い、圏外でも開ける（runtime.js にも同じ変換がある）
const mapUrl = (at) => (isApple ? `comgooglemaps://?daddr=${at}&directionsmode=driving` : `https://www.google.com/maps/dir/?api=1&destination=${at}&travelmode=driving`);

const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const isApple = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

async function show() {
  try {
    const trips = await catalog();
    draw(trips);
    plans = trips.flatMap((t) => t.plan || []);
    today();
    $('lock').hidden = true;
    $('state').hidden = false;
    $('install').hidden = standalone() || !isApple;
    navigator.storage?.persist?.().catch(() => {});
  } catch (e) {
    if (e.locked) {
      $('lock').hidden = false;
      return;
    }
    $('shelf').textContent = '読み込めませんでした。電波のある場所で、もう一度開いてください。';
  }
}

$('lock').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const button = ev.target.querySelector('button');
  button.disabled = true;
  $('lockmsg').textContent = '確かめています…';
  try {
    await unlock($('phrase').value);
    $('lockmsg').textContent = '';
    await show();
  } catch (e) {
    $('lockmsg').textContent = e.locked ? 'あいことばが違うようです。もう一度入れてください。' : '読み込めませんでした。電波のある場所で試してください。';
  }
  button.disabled = false;
});
$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(savedPhrase());
    $('copy').textContent = 'コピーしました';
  } catch {
    $('copy').textContent = savedPhrase();
  }
});

// ---- オフライン保存と更新 ----
function ask(worker) {
  return new Promise((ok, ng) => {
    const c = new MessageChannel();
    setTimeout(() => ng(new Error('timeout')), 5000);
    c.port1.onmessage = (e) => ok(e.data);
    worker.postMessage('status', [c.port2]);
  });
}
function say(text, ok) {
  $('offline').textContent = text;
  $('offline').className = ok ? 'ok' : '';
}
async function report(reg) {
  if (!reg.active) return say('オフライン用に保存しています…画面を閉じずにお待ちください。');
  try {
    const s = await ask(reg.active);
    if (s.have === s.total) say(`✓ オフライン準備OK（版 ${s.version}）`, true);
    else say('保存が一部欠けています。電波のある場所で「最新版を確かめる」を押してください。');
  } catch {
    say('保存の状態を確かめられませんでした。');
  }
}

async function register() {
  if (!('serviceWorker' in navigator)) return say('このブラウザではオフライン保存を使えません。Safariで開いてください。');
  const sw = navigator.serviceWorker;
  let had = !!sw.controller;
  let reg;
  sw.addEventListener('message', (e) => {
    if (e.data?.type === 'progress') say(`オフライン用に保存しています… ${e.data.done}/${e.data.total}`);
  });
  sw.addEventListener('controllerchange', () => {
    // 新しい版に入れ替わったら、本棚を開き直す（入力の途中では開き直さない）
    if (had && $('lock').hidden) location.reload();
    had = true;
    if (reg) report(reg);
  });
  const watch = (w) => w?.addEventListener('statechange', () => {
    if (w.state === 'activated') report(reg);
    if (w.state !== 'redundant') return;
    if (reg.active) report(reg); // 更新に失敗しても、前の版がそのまま使える
    else say('保存が途中で止まりました。電波のある場所で「最新版を確かめる」を押すと、続きから保存します。');
  });
  const start = async () => {
    reg = await sw.register('sw.js', { updateViaCache: 'none' });
    watch(reg.installing);
    reg.onupdatefound = () => watch(reg.installing);
    return reg;
  };
  const refresh = async (manual) => {
    try {
      if (manual) say('確かめています…');
      if (!reg?.active) await start();
      else await reg.update();
      if (!reg.installing) {
        // 新版は無い。欠けがあれば今の版を補う
        if (reg.active && navigator.onLine) {
          const s = await ask(reg.active);
          if (s.have < s.total) reg.active.postMessage('repair');
        }
        await report(reg);
      }
    } catch {
      if (reg?.active) await report(reg);
      if (manual) $('offline').append('　最新版は電波のある場所で確かめられます。');
    }
  };
  $('check').addEventListener('click', () => refresh(true));
  addEventListener('online', () => refresh());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refresh());
  reg = await sw.getRegistration();
  if (reg) reg.onupdatefound = () => watch(reg.installing);
  await refresh();
}

addEventListener('pageshow', (e) => e.persisted && show()); // 図鑑から戻ったとき、達成数を描き直す
await show();
register();
