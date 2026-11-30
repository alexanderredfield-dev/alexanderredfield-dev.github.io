// Builds one self-contained tracker page (dashboard + bill data + draft label),
// compresses it, and encrypts it with a key made from the login, so the
// published file can't be read without the username and password.
//
//   node scripts/encrypt-tracker.mjs <dashboard.html> <index.json> <out.json>
//
// Reads TRACKER_USERNAME and TRACKER_PASSWORD from the environment.
// The Policy Tracker page (src/pages/policy-tracker.astro) decrypts it in the browser.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { gzipSync } from 'node:zlib';
import { webcrypto as crypto } from 'node:crypto';

const [htmlPath, dataPath, outPath] = process.argv.slice(2);
const user = process.env.TRACKER_USERNAME;
const pass = process.env.TRACKER_PASSWORD;
if (!htmlPath || !dataPath || !outPath || !user || !pass) {
  console.error('usage: TRACKER_USERNAME=… TRACKER_PASSWORD=… node scripts/encrypt-tracker.mjs <html> <json> <out>');
  process.exit(1);
}

const ITERATIONS = 600000;
const DRAFT_LABEL =
  '<p class="draft-label" role="note" style="margin:0;justify-self:start;padding:6px 12px;' +
  'border:2px solid var(--flag);border-radius:var(--radius);color:var(--flag);' +
  'font-weight:600;letter-spacing:0.06em">DRAFT TOOL. FOR INTERNAL REVIEW.</p>';

let html = readFileSync(htmlPath, 'utf8');
const data = JSON.stringify(JSON.parse(readFileSync(dataPath, 'utf8'))).replace(/<\//g, '<\\/');
html = html.replace('</head>', `<script>window.TRACKER_DATA=${data};</script>\n</head>`);
if (!/<\/h1>/.test(html)) throw new Error('tracker page has no <h1> to put the draft label under');
html = html.replace(/<\/h1>/, `</h1>\n    ${DRAFT_LABEL}`);

const enc = new TextEncoder();
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const base = await crypto.subtle.importKey('raw', enc.encode(`${user}\n${pass}`), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey(
  { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
  base, { name: 'AES-GCM', length: 256 }, false, ['encrypt'],
);
const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, gzipSync(enc.encode(html))));

const b64 = (u) => Buffer.from(u).toString('base64');
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify({ v: 1, kdf: 'PBKDF2-SHA256', iterations: ITERATIONS, salt: b64(salt), iv: b64(iv), data: b64(ct) }));
console.log(`wrote ${outPath} (${ct.length} bytes encrypted)`);
