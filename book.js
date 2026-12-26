import { bookHtml, bookPrefix, catalog } from './core.js';

// 図鑑のHTMLは手を加えずに、このページへそのまま書き出す。
// iframeではなく本物のページにするので、内部リンク・検索・拡大・localStorageが元のまま動く。
const id = new URLSearchParams(location.search).get('b') || '';
try {
  const [trip, book] = id.split('/');
  const found = (await catalog()).find((t) => t.id === trip)?.books.find((b) => b.id === book);
  if (!found) throw new Error('この図鑑は見つかりませんでした。');
  const [html, runtime] = await Promise.all([bookHtml(found.data), fetch('runtime.js').then((r) => r.text())]);
  isolateStorage(bookPrefix(id));
  const tag = `<script>${runtime}</script>`;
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
