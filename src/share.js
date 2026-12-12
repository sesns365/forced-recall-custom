// 分享碼：練習單壓縮後放進網址（#/p/分享碼），學生打開連結就能練，不需要伺服器。
import { packList, unpackList } from './logic.js';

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

export async function encodeList(list) {
  const json = new TextEncoder().encode(JSON.stringify(packList(list)));
  return toB64url(await pipe(json, new CompressionStream('deflate-raw')));
}

export async function decodeList(code) {
  const bytes = await pipe(fromB64url(code), new DecompressionStream('deflate-raw'));
  return unpackList(JSON.parse(new TextDecoder().decode(bytes)));
}

export const practiceUrl = (code) => `${window.location.href.split('#')[0]}#/p/${code}`;
