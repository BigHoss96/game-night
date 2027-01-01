// Food court picker rules. Run: node scripts/test-food.js
const assert = require('assert');
const F = require('../site/foodcourt.js');
const here = { lat: 39.1653, lng: -86.5264 };
const p = (id, type, dLat = 0, types = []) => ({ id, name: id, type, types, lat: here.lat + dLat, lng: here.lng });

// every starter entry exists, every kind has dishes, no Google type is claimed twice
for (const m of F.MEALS) for (const c of F.STARTER[m]) assert(F.BY_ID[c], c);
const all = F.CATS.flatMap(c => c.ids); assert.strictEqual(new Set(all).size, all.length, 'type listed twice');
F.CATS.concat([F.OTHER]).forEach(c => assert(c.dishes.length));

// the main type wins over the extra types; unknown goes to Surprise
assert.strictEqual(F.catOf(p('a', 'mexican_restaurant', 0, ['bar', 'pizza_restaurant'])), 'mexican');
assert.strictEqual(F.catOf(p('a', 'restaurant', 0, ['restaurant', 'thai_restaurant'])), 'asian');
assert.strictEqual(F.catOf(p('a', 'restaurant', 0, ['food'])), 'other');
assert.strictEqual(F.catOf({ id: 'x', name: 'x' }), 'other');

// real cases from Bloomington: dessert on the menu doesn't make a brewpub an ice cream shop, and a market isn't lunch
assert.strictEqual(F.catOf(p('bjs', 'restaurant', 0, ['dessert_restaurant', 'american_restaurant']), 'lunch'), 'american');
assert.strictEqual(F.catOf(p('bjs', 'restaurant', 0, ['dessert_restaurant']), 'dinner'), 'other');
assert.strictEqual(F.catOf(p('bodega', 'market', 0, ['ice_cream_shop']), 'breakfast'), null);
assert.strictEqual(F.catOf(p('cones', 'ice_cream_shop'), 'dinner'), null);
assert.strictEqual(F.catOf(p('dunkin', 'coffee_shop'), 'breakfast'), 'coffee');
// snacks: treat shops only
assert.strictEqual(F.catOf(p('cones', 'ice_cream_shop'), 'snack'), 'icecream');
assert.strictEqual(F.catOf(p('bjs', 'restaurant', 0, ['dessert_restaurant']), 'snack'), null);
assert.strictEqual(F.catOf(p('cookies', 'dessert_shop'), 'snack'), 'sweets');
assert.strictEqual(F.catOf(p('steak', 'steak_house', 0, ['bakery']), 'snack'), null);
assert.strictEqual(F.catOf(p('grocer', 'grocery_store', 0, ['bakery']), 'snack'), null);
assert.strictEqual(F.catOf(p('pretzels', 'store', 0, ['bakery']), 'snack'), 'bakery');

// distance: a degree of latitude is about 69 miles; far places and repeats are dropped
assert(Math.abs(F.miles(here, { lat: here.lat + 1, lng: here.lng }) - 69.1) < 0.2);
const t = F.tidy([p('near', 'cafe', 0.01), p('far', 'cafe', 0.2), p('near', 'cafe', 0.01), { id: 'noname' }], here, 5, [], 'lunch');
assert.deepStrictEqual(t.map(x => x.id), ['near']);
assert.strictEqual(F.tidy([p('near', 'cafe', 0.01), p('two', 'deli')], here, 5, t, 'lunch').length, 2, 'more places add on without repeats');

// picks: no repeats, crossed-off kinds never come up, null when nothing is left
const town = F.tidy([...Array(9)].map((_, i) => p('pz' + i, 'pizza_restaurant')).concat([p('taco', 'taco_restaurant')]), here, 5);
const seen = new Set(); let r;
while ((r = F.pick(town, new Set(), seen))) { assert(!seen.has(r.place.id)); assert(r.dish); seen.add(r.place.id); }
assert.strictEqual(seen.size, 10);
for (let i = 0; i < 50; i++) assert.strictEqual(F.pick(town, new Set(['pizza']), new Set()).place.id, 'taco');
assert.strictEqual(F.pick(town, new Set(['pizza', 'mexican']), new Set()), null);
assert.strictEqual(F.pick([], new Set(), new Set()), null);
// one taco place among nine pizza places still comes up about half the time
let tacos = 0; for (let i = 0; i < 2000; i++) tacos += F.pick(town, new Set(), new Set()).cat === 'mexican';
assert(tacos > 850 && tacos < 1150, 'kinds are even: ' + tacos);

const at = (h, m = 0) => F.mealAt(new Date(2027, 0, 1, h, m));
assert.deepStrictEqual([at(8), at(12), at(15), at(18), at(23), at(2)], ['breakfast', 'lunch', 'snack', 'dinner', 'snack', 'snack']);
assert(F.directions({ id: 'a&b', name: "Joe's & Co", addr: '1 Main' }).endsWith("destination=Joe's%20%26%20Co%2C%201%20Main&destination_place_id=a%26b"));
for (const m of F.MEALS) assert(F.board(F.sample(m)).length === F.STARTER[m].length);
console.log('food court: picker checks ok');
