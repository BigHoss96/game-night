// Food court: pure logic (no page code), shared by foodcourt.html and scripts/test-food.js.
// Places come from Google through worker/bug-report-worker.js (POST /food). Google's rules: never save
// names or addresses, so everything here lives in memory until the page closes.
(function (root) {
  'use strict';
  const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];
  const MEAL_NAMES = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks' };
  const MILES = [2, 5, 10, 25];

  // What goes on the menu board. First match wins, so specific kinds come before broad ones.
  // ids: Google place types that belong here · dishes: ideas printed on the receipt (our guess, not the real menu)
  const CATS = [
    { id: 'icecream', name: 'Ice cream', ids: ['ice_cream_shop', 'frozen_yogurt_shop'], dishes: ['a scoop of the weirdest flavor', 'a sundae with everything', 'a milkshake'] },
    { id: 'sweets', name: 'Sweets', ids: ['dessert_shop', 'dessert_restaurant'], dishes: ['the richest dessert they have', 'something sweet to share', 'a treat you’ve never tried'] },
    { id: 'donuts', name: 'Donuts', ids: ['donut_shop'], dishes: ['a glazed donut', 'a half dozen to share', 'an apple fritter'] },
    { id: 'bakery', name: 'Bakery', ids: ['bakery', 'bagel_shop', 'cake_shop', 'pastry_shop'], dishes: ['whatever just came out of the oven', 'a cinnamon roll', 'a bagel with the works'] },
    { id: 'candy', name: 'Candy', ids: ['candy_store', 'chocolate_shop', 'chocolate_factory', 'confectionery'], dishes: ['a bag of mixed candy', 'fudge', 'something chocolate'] },
    { id: 'juice', name: 'Smoothies', ids: ['juice_shop', 'acai_shop'], dishes: ['a smoothie', 'an acai bowl'] },
    { id: 'pizza', name: 'Pizza', ids: ['pizza_restaurant', 'pizza_delivery'], dishes: ['a pepperoni pizza', 'the house special pie', 'two slices and a soda'] },
    { id: 'burgers', name: 'Burgers', ids: ['hamburger_restaurant', 'hot_dog_restaurant', 'hot_dog_stand'], dishes: ['a cheeseburger and fries', 'a double with bacon', 'a burger with a shake'] },
    { id: 'bbq', name: 'BBQ', ids: ['barbecue_restaurant'], dishes: ['a pulled pork plate', 'ribs and two sides', 'a brisket sandwich'] },
    { id: 'wings', name: 'Chicken', ids: ['chicken_restaurant', 'chicken_wings_restaurant'], dishes: ['a basket of wings', 'a chicken sandwich', 'tenders and sauce'] },
    { id: 'mexican', name: 'Mexican', ids: ['mexican_restaurant', 'taco_restaurant', 'burrito_restaurant', 'tex_mex_restaurant', 'latin_american_restaurant'], dishes: ['three tacos', 'a burrito', 'chips, queso and enchiladas'] },
    { id: 'japanese', name: 'Sushi & ramen', ids: ['sushi_restaurant', 'ramen_restaurant', 'japanese_restaurant', 'japanese_izakaya_restaurant', 'hawaiian_restaurant'], dishes: ['a bowl of ramen', 'a couple of sushi rolls', 'a teriyaki plate'] },
    { id: 'chinese', name: 'Chinese', ids: ['chinese_restaurant', 'dim_sum_restaurant', 'chinese_noodle_restaurant', 'cantonese_restaurant', 'dumpling_restaurant'], dishes: ['dumplings', 'lo mein', 'orange chicken and fried rice'] },
    { id: 'asian', name: 'Thai & more', ids: ['thai_restaurant', 'vietnamese_restaurant', 'korean_restaurant', 'korean_barbecue_restaurant', 'asian_restaurant', 'asian_fusion_restaurant', 'noodle_shop'], dishes: ['a noodle dish', 'a curry', 'the spiciest thing you can handle'] },
    { id: 'indian', name: 'Indian', ids: ['indian_restaurant', 'pakistani_restaurant', 'tibetan_restaurant'], dishes: ['a curry with naan', 'biryani', 'samosas to start'] },
    { id: 'italian', name: 'Italian', ids: ['italian_restaurant'], dishes: ['a big plate of pasta', 'lasagna', 'chicken parm'] },
    { id: 'med', name: 'Mediterranean', ids: ['mediterranean_restaurant', 'greek_restaurant', 'middle_eastern_restaurant', 'lebanese_restaurant', 'turkish_restaurant', 'gyro_restaurant', 'falafel_restaurant', 'shawarma_restaurant', 'kebab_shop', 'halal_restaurant'], dishes: ['a gyro', 'a falafel plate', 'hummus and a kebab'] },
    { id: 'seafood', name: 'Seafood', ids: ['seafood_restaurant', 'fish_and_chips_restaurant', 'oyster_bar_restaurant'], dishes: ['fish and chips', 'the catch of the day', 'a shrimp basket'] },
    { id: 'steak', name: 'Steakhouse', ids: ['steak_house'], dishes: ['a steak and a baked potato', 'prime rib'] },
    { id: 'subs', name: 'Sandwiches', ids: ['sandwich_shop', 'deli', 'salad_shop', 'soup_restaurant'], dishes: ['an Italian sub', 'a hot sandwich', 'soup and half a sandwich'] },
    { id: 'breakfast', name: 'Breakfast', ids: ['breakfast_restaurant', 'brunch_restaurant', 'pancake_restaurant', 'diner'], dishes: ['pancakes', 'eggs, bacon and toast', 'biscuits and gravy'] },
    { id: 'coffee', name: 'Coffee & cafe', ids: ['coffee_shop', 'cafe', 'tea_house', 'coffee_roastery', 'coffee_stand', 'cat_cafe', 'dog_cafe', 'internet_cafe'], dishes: ['a latte and a pastry', 'an iced coffee', 'tea and a muffin'] },
    { id: 'pub', name: 'Pub food', ids: ['bar_and_grill', 'pub', 'sports_bar', 'gastropub', 'brewpub', 'irish_pub', 'bar', 'brewery', 'wine_bar', 'cocktail_bar'], dishes: ['loaded nachos', 'a pretzel with beer cheese', 'a burger at the bar'] },
    { id: 'gas', name: 'Gas station run', ids: ['convenience_store', 'gas_station'], dishes: ['a fountain drink and a bag of chips', 'a slushie', 'one candy bar you have never tried'] },
    { id: 'fast', name: 'Fast food', ids: ['fast_food_restaurant', 'food_court', 'snack_bar', 'cafeteria'], dishes: ['a combo meal', 'whatever the sign is advertising', 'fries, at minimum'] },
    { id: 'american', name: 'American', ids: ['american_restaurant', 'family_restaurant', 'buffet_restaurant', 'southern_restaurant', 'soul_food_restaurant', 'cajun_restaurant'], dishes: ['the daily special', 'comfort food', 'a plate with two sides'] },
  ];
  const OTHER = { id: 'other', name: 'Surprise', ids: [], dishes: ['whatever the server recommends', 'the house special'] };
  const BY_ID = Object.fromEntries(CATS.concat([OTHER]).map(c => [c.id, c]));
  // the board before any places are loaded
  const STARTER = {
    breakfast: ['breakfast', 'donuts', 'bakery', 'coffee', 'juice', 'fast'],
    lunch: ['burgers', 'pizza', 'subs', 'mexican', 'chinese', 'bbq', 'wings', 'med', 'fast'],
    dinner: ['pizza', 'italian', 'mexican', 'japanese', 'bbq', 'steak', 'asian', 'indian', 'pub'],
    snack: ['icecream', 'sweets', 'donuts', 'bakery', 'juice', 'coffee', 'candy', 'gas'],
  };

  // Which board entry a place belongs to for this meal, or null if it doesn't belong on that menu.
  // Google's main type decides. The extra types are only a fallback, and for meals they can't make a place a
  // treat shop: a brewpub that also serves dessert is not "Ice cream".
  const TREATS = ['icecream', 'sweets', 'donuts', 'bakery', 'candy', 'juice', 'coffee', 'gas'];
  const MEAL_TREATS = { breakfast: ['donuts', 'bakery', 'juice', 'coffee'], lunch: ['bakery', 'coffee'], dinner: [] };
  function catOf(p, meal) {
    const has = (c, t) => c.ids.includes(t), extra = p.types || [];
    const main = CATS.find(c => has(c, p.type));
    if (meal === 'snack') {
      if (main) return TREATS.includes(main.id) ? main.id : null;
      if (/restaurant|bar$|pub$|grill|grocery|supermarket/.test(p.type || '')) return null;
      const t = CATS.find(c => TREATS.includes(c.id) && extra.some(x => has(c, x)));
      return t ? t.id : null;
    }
    if (main) return !TREATS.includes(main.id) || (MEAL_TREATS[meal] || []).includes(main.id) ? main.id : null;
    if (/store|market|shop/.test(p.type || '')) return null;
    const c = CATS.find(k => !TREATS.includes(k.id) && extra.some(x => has(k, x)));
    return (c || OTHER).id;
  }
  // miles between two {lat,lng} points
  function miles(a, b) {
    const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
    return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  // Google searches a square; trim it to the circle, drop repeats, tag each place with its board entry
  function tidy(list, center, maxMiles, already, meal) {
    const out = (already || []).slice(), ids = new Set(out.map(p => p.id));
    for (const p of list || []) {
      if (!p || !p.id || !p.name || ids.has(p.id)) continue;
      const mi = center && p.lat != null ? miles(center, p) : null;
      if (mi != null && mi > maxMiles) continue;
      const cat = catOf(p, meal);
      if (!cat) continue;
      ids.add(p.id); out.push({ ...p, mi, cat });
    }
    return out;
  }
  // [{id,name,n}] in board order, "Surprise" last
  function board(places) {
    return CATS.concat([OTHER]).map(c => ({ id: c.id, name: c.name, n: places.filter(p => p.cat === c.id).length })).filter(c => c.n);
  }
  // Pick a kind of food first, then a place, so a town with nine pizza places doesn't always say pizza.
  // off: crossed-off kinds · seen: place ids already served. Returns null when nothing is left.
  function pick(places, off, seen, rnd) {
    rnd = rnd || Math.random;
    const left = places.filter(p => !off.has(p.cat) && !seen.has(p.id));
    if (!left.length) return null;
    const cats = [...new Set(left.map(p => p.cat))], cat = cats[Math.floor(rnd() * cats.length)];
    const here = left.filter(p => p.cat === cat), place = here[Math.floor(rnd() * here.length)];
    const dishes = BY_ID[cat].dishes;
    return { place, cat, dish: dishes[Math.floor(rnd() * dishes.length)] };
  }
  function mealAt(date) {
    const h = date.getHours() + date.getMinutes() / 60;
    return h < 4 ? 'snack' : h < 10.5 ? 'breakfast' : h < 14.5 ? 'lunch' : h < 16.5 ? 'snack' : h < 21 ? 'dinner' : 'snack';
  }
  function directions(p) {
    return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(p.name + (p.addr ? ', ' + p.addr : '')) + '&destination_place_id=' + encodeURIComponent(p.id);
  }
  // Made-up places, used until the Google key is connected so the page can still be tried out
  function sample(meal) {
    return STARTER[meal].flatMap((c, i) => [1, 2].map(n => ({ id: `sample-${c}-${n}`, name: `Sample ${BY_ID[c].name} ${n}`, type: BY_ID[c].ids[0], types: [], addr: `${i * 100 + n} Example Street`, sample: true, cat: c, mi: 0.4 + i * 0.7 + n * 0.3 })));
  }

  const api = { MEALS, MEAL_NAMES, MILES, CATS, OTHER, BY_ID, STARTER, catOf, miles, tidy, board, pick, mealAt, directions, sample };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FOOD = api;
})(this);
