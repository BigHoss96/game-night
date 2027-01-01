// Tests the food court route with Google faked out. Run: node worker/test-food.mjs
import assert from 'node:assert';
import worker from './bug-report-worker.js';
const ORIGIN = 'https://bighoss96.github.io';
const env = { ALLOWED_ORIGINS: ORIGIN, GOOGLE_PLACES_KEY: 'k' };
let calls = [], answer = () => ({ places: [] }), status = 200;
globalThis.fetch = async (url, o) => { const c = { url, h: o.headers, body: JSON.parse(o.body) }; calls.push(c); return new Response(JSON.stringify(answer(c)), { status }); };
const post = async (body, { e = env, origin = ORIGIN, ip = Math.random() + '' } = {}) => {
  const r = await worker.fetch(new Request('https://w.example/food', { method: 'POST', headers: { Origin: origin, 'CF-Connecting-IP': ip }, body: typeof body === 'string' ? body : JSON.stringify(body) }), e);
  return { s: r.status, j: await r.json() };
};
const here = { meal: 'lunch', lat: 39.1653, lng: -86.5264, miles: 5 };
const place = (id, x = {}) => ({ id, displayName: { text: 'Cafe ' + id }, primaryType: 'cafe', types: ['cafe'], location: { latitude: 39.1, longitude: -86.5 }, businessStatus: 'OPERATIONAL', ...x });

let r = await post(here, { e: { ALLOWED_ORIGINS: ORIGIN } });
assert.strictEqual(r.s, 503); assert(r.j.food && r.j.setup); assert.strictEqual(calls.length, 0);
r = await post(here, { origin: 'https://evil.example' }); assert.strictEqual(r.s, 403); assert.strictEqual(calls.length, 0);

// my location: one lookup, open now, cheap fields only
answer = () => ({ places: [place('a'), place('b', { businessStatus: 'CLOSED_PERMANENTLY' })], nextPageToken: 'n1' });
r = await post(here);
assert.strictEqual(r.s, 200); assert.strictEqual(calls.length, 1); assert.deepStrictEqual(r.j.places.map(p => p.name), ['Cafe a']); assert.strictEqual(r.j.next, 'n1');
const c = calls[0]; assert.strictEqual(c.body.openNow, true); assert.strictEqual(c.h['X-Goog-Api-Key'], 'k');
assert(!/rating|price|OpeningHours|website|phone|reviews/i.test(c.h['X-Goog-FieldMask']), 'stays in the 5,000-free tier');
const q = c.body.locationRestriction.rectangle; assert(Math.abs((q.high.latitude - q.low.latitude) * 69 - 10) < 0.1);
assert(!JSON.stringify(r.j).includes('"k"'), 'key never leaves the worker');

// more places repeats the same search with the token
calls = []; await post({ ...here, page: 'n1' });
const { pageToken, ...rest } = calls[0].body; assert.strictEqual(pageToken, 'n1'); assert.deepStrictEqual(rest, c.body);

// a typed town: find it, then search around it
calls = []; answer = x => x.body.textQuery === '47401' ? { places: [{ location: { latitude: 39, longitude: -86 }, formattedAddress: 'Bloomington, IN 47401' }] } : { places: [place('z')] };
r = await post({ meal: 'snack', town: ' 47401 ', miles: 5, open: false });
assert.strictEqual(calls.length, 5, "town + four snack searches"); assert.strictEqual(r.j.center.label, 'Bloomington, IN 47401'); assert.strictEqual(calls[1].body.openNow, false);
answer = () => ({}); r = await post({ meal: 'lunch', town: 'zzqq' }); assert.strictEqual(r.s, 404);

// snacks: one search failing doesn't lose the others; all failing is an error
const real = globalThis.fetch; globalThis.fetch = async (u, o) => JSON.parse(o.body).textQuery === 'bakery' ? new Response('{}', { status: 500 }) : real(u, o);
answer = c => ({ places: [place(c.body.textQuery)] }); r = await post({ ...here, meal: 'snack' });
assert.strictEqual(r.s, 200); assert.strictEqual(r.j.places.length, 3); assert.strictEqual(r.j.next, '');
globalThis.fetch = async () => new Response('{}', { status: 429 }); r = await post({ ...here, meal: 'snack' }); assert.strictEqual(r.s, 429);
globalThis.fetch = real;

// bad input never reaches Google
calls = [];
for (const b of ['{nope', 'null', { ...here, meal: 'constructor' }, { meal: 'lunch' }, { meal: 'lunch', lat: '1', lng: null }, { ...here, lat: 900 }]) assert.strictEqual((await post(b)).s, 400, JSON.stringify(b));
assert.strictEqual(calls.length, 0);

// Google saying no: daily cap vs anything else
status = 429; r = await post(here); assert.strictEqual(r.s, 429); assert(/tomorrow/.test(r.j.error));
status = 403; r = await post(here); assert.strictEqual(r.s, 502); assert.strictEqual(r.j.google, 403);
status = 200; let last; for (let i = 0; i < 31; i++) last = await post(here, { ip: 'same' });
assert.strictEqual(last.s, 429);
console.log('food court worker tests OK');
