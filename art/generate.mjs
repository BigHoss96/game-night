// Makes the pictures listed in art/queue.json with Google's Gemini image models.
// Runs in GitHub Actions (.github/workflows/art.yml) so the key never leaves GitHub.
// A picture whose output file already exists is skipped: to redo one, delete its file or give it a new name.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const KEY = (process.env.GEMINI_API_KEY || '').trim();
const API = 'https://generativelanguage.googleapis.com/v1beta/';
const MAX_PER_RUN = 16;   // spending guard: one push can never make more than this many pictures
const headers = { 'x-goog-api-key': KEY, 'content-type': 'application/json' };
if (!KEY) { console.log('::error::GEMINI_API_KEY is not set'); process.exit(1); }

const list = await fetch(API + 'models?pageSize=1000', { headers });
const body = await list.json().catch(() => ({}));
if (!list.ok) { console.log(`::error::Key check failed (${list.status}): ${body.error?.message || 'no message'}`); process.exit(1); }
const names = (body.models || []).map(m => m.name.replace('models/', ''));
console.log('Key works. Picture and video models:', names.filter(n => /image|veo|omni/i.test(n)).join(', '));

const q = JSON.parse(fs.readFileSync('art/queue.json', 'utf8'));
const model = q.models.find(m => names.includes(m));
if (!model) { console.log('::error::None of these models is available: ' + q.models.join(', ')); process.exit(1); }
console.log('Using', model);

const todo = q.pictures.filter(p => !fs.existsSync(p.out)).slice(0, MAX_PER_RUN);
let failed = 0;
for (const p of todo) {
  const parts = (p.refs || []).map(f => ({ inlineData: { mimeType: 'image/' + path.extname(f).slice(1).replace('jpg', 'jpeg'), data: fs.readFileSync(f).toString('base64') } }));
  parts.push({ text: [p.prompt, ...(p.use || []).map(k => q.shared[k])].join('\n\n') });
  const res = await fetch(`${API}models/${model}:generateContent`, { method: 'POST', headers, body: JSON.stringify({
    contents: [{ role: 'user', parts }],
    generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: p.aspect, imageSize: p.size || '2K' } },
  }) });
  const r = await res.json().catch(() => ({}));
  const img = (r.candidates?.[0]?.content?.parts || []).find(x => x.inlineData && !x.thought)?.inlineData;
  if (!img) { failed++; console.log(`::error::${p.out}: ${res.status} ${r.error?.message || r.candidates?.[0]?.finishReason || 'no picture returned'}`); continue; }
  fs.mkdirSync(path.dirname(p.out), { recursive: true });
  const info = await sharp(Buffer.from(img.data, 'base64')).webp({ quality: 90 }).toFile(p.out);
  console.log(`${p.out}: ${info.width}x${info.height}, ${Math.round(info.size / 1024)} KB`);
}
console.log(`Made ${todo.length - failed} of ${todo.length}`);
process.exitCode = failed ? 1 : 0;
