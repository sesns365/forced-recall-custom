// 分享碼：練習頁壓縮後放進網址（#/p/分享碼），學生打開連結就能練，不需要伺服器。
import { packList, unpackList } from './logic.js';
import { applyLocalLib } from './lib.js';

const toB64url = (bytes) => {
  let s = '';
  bytes.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = (text) => {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

// 一般 JSON ⇄ 網址用的壓縮字串
export async function encodeJson(obj) {
  return toB64url(await pipe(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream('deflate-raw')));
}
export async function decodeJson(code) {
  return JSON.parse(new TextDecoder().decode(await pipe(fromB64url(code), new DecompressionStream('deflate-raw'))));
}

export async function encodeList(list, settings) {
  const json = new TextEncoder().encode(JSON.stringify(packList(applyLocalLib(list), settings)));
  return toB64url(await pipe(json, new CompressionStream('deflate-raw')));
}

export async function decodeList(code) {
  const bytes = await pipe(fromB64url(code), new DecompressionStream('deflate-raw'));
  return unpackList(JSON.parse(new TextDecoder().decode(bytes)));
}

const base = () => window.location.href.split('#')[0];
export const practiceUrl = (code) => `${base()}#/p/${code}`;
export const testUrl = (code, delay, mode) => `${base()}#/x/${code}/${delay}/${mode}`;
export const turnInUrl = (code) => `${base()}#/c/${code}`;
