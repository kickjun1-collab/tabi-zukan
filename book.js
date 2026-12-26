import { bookHtml, bookPrefix, catalog } from './core.js';

// 図鑑のHTMLは手を加えずに、このページへそのまま書き出す。
// iframeではなく本物のページにするので、内部リンク・検索・拡大・localStorageが元のまま動く。
const id = new URLSearchParams(location.search).get('b') || '';
try {
  const [trip, book] = id.split('/');
  const books = (await catalog()).find((t) => t.id === trip)?.books || [];
  const found = books.find((b) => b.id === book);
  if (!found) throw new Error('この図鑑は見つかりませんでした。');
  const [source, runtime] = await Promise.all([bookHtml(found.data), fetch('runtime.js').then((r) => r.text())]);
  isolateStorage(bookPrefix(id));
  // 別の図鑑の中に入る「部品」（into）の入口と、戻り先をruntimeへ渡す
  const url = (b, hash) => `book.html?b=${trip}/${b.id}${hash ? '#' + hash : ''}`;
  const host = found.into && books.find((b) => b.id === found.into.book);
  const links = {
    parts: books.filter((b) => b.into?.book === book).map((b) => ({ ...b.into, id: b.id, kind: b.kind, title: b.title, href: url(b) })),
    back: host && { href: url(host, found.into.back), label: host.kind },
  };
  // 図鑑自身のスクリプトからも使えるように、<head>の先頭で渡す
  const data = `<script>window.tabi=${JSON.stringify(links).replace(/</g, '\\u003c')};</script>`;
  const head = /<head[^>]*>/i.exec(source);
  const cut = head ? head.index + head[0].length : 0;
  const html = head ? source.slice(0, cut) + data + source.slice(cut) : source;
  const tag = `${head ? '' : data}<script>${runtime}</script>`;
  const at = html.toLowerCase().lastIndexOf('</body>');
  document.open();
  document.write(at < 0 ? html + tag : html.slice(0, at) + tag + html.slice(at));
  document.close();
} catch (e) {
  if (e.locked) location.replace('./');
  document.getElementById('msg').textContent = e.message || '読み込めませんでした。';
}

// 図鑑どうしが同じ名前で保存しても混ざらないように、保存先を図鑑ごとに分ける。
function isolateStorage(prefix) {
  const P = Storage.prototype;
  for (const name of ['getItem', 'setItem', 'removeItem']) {
    const raw = P[name];
    P[name] = function (k, ...rest) {
      return raw.call(this, this === localStorage ? prefix + k : k, ...rest);
    };
  }
  const clear = P.clear;
  P.clear = function () {
    if (this !== localStorage) return clear.call(this);
    Object.keys(this).filter((k) => k.startsWith(prefix)).forEach((k) => this.removeItem(k.slice(prefix.length)));
  };
}
