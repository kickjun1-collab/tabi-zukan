// 復号と端末内保存の共通処理。図鑑の中身は暗号化して公開しているため、必ずここを通して読む。
const KEY = 'tabi:key';       // 導出済みの鍵
const PHRASE = 'tabi:phrase'; // ホーム画面アプリへ写すための「あいことば」
export const bookPrefix = (id) => `tabi:data:${id}:`;

const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const toB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
export const normalize = (s) => s.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');

let config;
async function get(path) {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r;
}
async function loadConfig() {
  return (config ||= await (await get('config.json')).json());
}
async function decrypt(raw, buf) {
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12));
}
async function readText(raw, path) {
  const buf = await (await get(path)).arrayBuffer();
  try {
    return new TextDecoder().decode(await decrypt(raw, buf));
  } catch {
    const e = new Error('あいことばが合いません');
    e.locked = true;
    throw e;
  }
}

/** あいことばを確かめ、合っていれば保存する。 */
export async function unlock(phrase) {
  const c = await loadConfig();
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(normalize(phrase)), 'PBKDF2', false, ['deriveBits']);
  const raw = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(c.salt), iterations: c.iterations }, material, 256);
  await readText(raw, c.catalog);
  localStorage.setItem(KEY, toB64(raw));
  localStorage.setItem(PHRASE, phrase.trim());
}
export const savedPhrase = () => localStorage.getItem(PHRASE);

function savedKey() {
  const k = localStorage.getItem(KEY);
  if (k) return b64(k);
  const e = new Error('あいことばが必要です');
  e.locked = true;
  throw e;
}
export async function catalog() {
  const raw = savedKey();
  return JSON.parse(await readText(raw, (await loadConfig()).catalog));
}
export async function bookHtml(path) {
  return readText(savedKey(), path);
}
