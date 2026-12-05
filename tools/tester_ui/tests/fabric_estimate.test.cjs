const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const estimator = require('../js/fabric_estimate.js');

const shirtInput = {
  garment: 'shirt',
  shirtChest: '100',
  shirtStomach: '95',
  shirtLen: '74',
  shirtSleeveLen: '62',
  shirtShoulder: '46',
  shirtFabricWidth: '150',
  shirtSafetyBuffer: '0.05',
};

const pantInput = {
  garment: 'pant',
  pantWaist: '86',
  pantHip: '102',
  pantLen: '102',
  pantFabricWidth: '150',
  pantSafetyBuffer: '0.05',
};

const kurtaInput = {
  height: '175',
  width: '44',
  chest: '',
  garment: 'kurta',
  body: 'regular',
  sleeve: 'full',
  style: 'plain',
};

test('endpoint preserves deployment prefix and drops previous route/query', () => {
  assert.equal(
    estimator.endpoint('https://example.com/prefix/api/generate-catalog/?x=1#result'),
    'https://example.com/prefix/api/estimate-fabric/',
  );
  assert.equal(estimator.endpoint('https://example.com'), 'https://example.com/api/estimate-fabric/');
  assert.throws(() => estimator.endpoint('file:///tmp/a'));
});

test('shirt and pant payloads send only cm measurements and optional width/buffer', () => {
  const shirt = estimator.payload(shirtInput);
  assert.deepEqual(shirt, {
    garment_type: 'shirt',
    chest: 100,
    stomach: 95,
    shirt_len: 74,
    sleeve_len: 62,
    shoulder: 46,
    fabric_width: 150,
    safety_buffer: 0.05,
  });

  const pant = estimator.payload(pantInput);
  assert.deepEqual(pant, {
    garment_type: 'pant',
    waist: 86,
    hip: 102,
    pant_len: 102,
    fabric_width: 150,
    safety_buffer: 0.05,
  });

  const withoutOptional = estimator.payload({
    ...pantInput,
    pantFabricWidth: '',
    pantSafetyBuffer: '',
  });
  assert.ok(!('fabric_width' in withoutOptional));
  assert.ok(!('safety_buffer' in withoutOptional));
  assert.ok(!('height_cm' in withoutOptional));
});

test('kurta payload preserves measured fields and excludes irrelevant fields', () => {
  const data = estimator.payload(kurtaInput);
  assert.equal(data.height_cm, 175);
  assert.equal(data.fabric_width_inches, 44);
  assert.equal(data.body_type, 'regular');
  assert.equal(data.garment_style, 'plain');
  assert.ok(!('chest_inches' in data));
  assert.ok(!('garment_length_cm' in data));
  assert.ok(!('sleeve_length_cm' in data));
  assert.equal(estimator.payload({...kurtaInput, chest: '36'}).chest_inches, 36);
  assert.equal(estimator.payload({...kurtaInput, style: 'pathani'}).garment_style, 'pathani');
  const measured = estimator.payload({
    ...kurtaInput,
    length: '88.9',
    sleeveLength: '58.42',
    pattern: 'plain',
    preShrunk: true,
  });
  assert.equal(measured.garment_length_cm, 88.9);
  assert.equal(measured.sleeve_length_cm, 58.42);
  assert.equal(measured.pre_shrunk, true);
});

test('request sends one JSON calculation request without generation fields or credentials', async () => {
  const calls = [];
  const result = await estimator.request(
    'https://example.com/api/replace-fabric/',
    pantInput,
    async (url, options) => {
      calls.push([url, options]);
      return {ok: true, json: async () => ({status: 'estimated', garment_type: 'pant', final_length_meters: 1.48})};
    },
  );
  assert.equal(result.final_length_meters, 1.48);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'https://example.com/api/estimate-fabric/');
  assert.deepEqual(calls[0][1].headers, {'Content-Type': 'application/json'});
  const data = JSON.parse(calls[0][1].body);
  assert.equal(data.garment_type, 'pant');
  assert.ok(!('fabric_image' in data));
  assert.ok(!('video_motion' in data));
});

test('backend validation and non-JSON deployment errors are readable', async () => {
  await assert.rejects(
    estimator.request('https://example.com', pantInput, async () => ({
      ok: false,
      status: 400,
      json: async () => ({message: 'Check values.', errors: {waist: ['Out of range.']}}),
    })),
    /waist: Out of range/,
  );
  await assert.rejects(
    estimator.request('https://example.com', shirtInput, async () => ({
      ok: false,
      status: 404,
      json: async () => { throw Error('HTML'); },
    })),
    /HTTP 404/,
  );
});

test('calculator form includes pant fields, layout viewer and updated assets', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.ok(html.indexOf('id="fabric-estimate-form"') < html.indexOf('id="tryon-form"'));
  assert.ok(html.indexOf('</form>', html.indexOf('id="fabric-estimate-form"')) < html.indexOf('id="tryon-form"'));
  assert.ok(!html.includes('Fairfield'));
  assert.ok(html.includes('id="estimate-shirt-fields"'));
  assert.ok(html.includes('id="estimate-pant-fields"'));
  assert.ok(html.includes('id="estimate-layout-box"'));
  assert.ok(html.includes('js/fabric_estimate.js?v=6'));
  assert.ok(html.includes('css/fabric_estimate.css?v=3'));
  const installer = fs.readFileSync(path.join(__dirname, '../../install_tester_ui.py'), 'utf8');
  assert.ok(installer.includes('js/fabric_estimate.js'));
  assert.ok(installer.includes('css/fabric_estimate.css'));
});

function makeSvgNode(tag) {
  return {
    tagName: tag,
    attrs: {},
    children: [],
    textContent: '',
    setAttribute(k, v) { this.attrs[k] = v; },
    appendChild(child) { this.children.push(child); return child; },
  };
}

function uiFixture(initialReply) {
  const elements = new Map();
  let reply = initialReply;
  const el = id => {
    if (!elements.has(id)) {
      elements.set(id, {
        value: '',
        hidden: false,
        disabled: false,
        required: false,
        checked: false,
        textContent: '',
        className: '',
        style: {},
        children: [],
        events: {},
        addEventListener(name, fn) { this.events[name] = fn; },
        querySelector() { return {value: 'regular'}; },
        replaceChildren(...children) { this.children = children; },
        append(...children) { this.children.push(...children); },
      });
    }
    return elements.get(id);
  };
  const values = {
    'api-url': 'https://example.com/api/replace-fabric/',
    'estimate-garment': 'shirt',
    'estimate-shirt-chest': '100',
    'estimate-shirt-stomach': '95',
    'estimate-shirt-len': '74',
    'estimate-shirt-sleeve-len': '62',
    'estimate-shirt-shoulder': '46',
    'estimate-shirt-fabric-width': '150',
    'estimate-shirt-safety-buffer': '0.05',
    'estimate-pant-waist': '86',
    'estimate-pant-hip': '102',
    'estimate-pant-len': '102',
    'estimate-pant-fabric-width': '150',
    'estimate-pant-safety-buffer': '0.05',
    'estimate-height': '175',
    'estimate-width': '44',
    'estimate-chest-preset': '36',
    'estimate-length': '88.9',
    'estimate-sleeve-length': '58.42',
    'estimate-pattern': 'plain',
    'estimate-sleeve': 'full',
    'estimate-style': 'plain',
  };
  Object.entries(values).forEach(([key, value]) => { el(key).value = value; });
  el('estimate-pre-shrunk').checked = true;
  const doc = {
    getElementById: el,
    createElement: () => ({textContent: '', className: '', style: {}, children: [], append(...c) { this.children.push(...c); }}),
    createElementNS: (_ns, tag) => makeSvgNode(tag),
  };
  const context = vm.createContext({
    document: doc,
    URL,
    fetch: async () => ({ok: true, json: async () => reply}),
    setInterval,
    clearInterval,
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/fabric_estimate.js'), 'utf8'), context);
  return {
    el,
    setReply: value => { reply = value; },
    submit: () => el('fabric-estimate-form').events.submit({preventDefault() {}}),
  };
}

test('shirt mode renders SVG layout viewer and step-by-step controls', async () => {
  const f = uiFixture({
    status: 'estimated',
    garment_type: 'shirt',
    fabric_width_cm: 150,
    raw_length_cm: 185,
    final_length_meters: 1.94,
    safety_buffer: 0.05,
    placed_parts: [
      {name: 'Back', x: 0, y: 0, w: 58, l: 80},
      {name: 'Front_L', x: 58, y: 0, w: 33, l: 80},
      {name: 'Cuff_1', x: 91, y: 0, w: 28, l: 9},
    ],
  });
  assert.equal(f.el('estimate-shirt-fields').hidden, false);
  assert.equal(f.el('estimate-pant-fields').hidden, true);
  assert.equal(f.el('estimate-kurta-fields').hidden, true);

  await f.submit();
  assert.equal(f.el('estimate-result').hidden, false);
  assert.equal(f.el('estimate-layout-box').hidden, false);
  assert.equal(f.el('estimate-layout-dims').textContent, '150 cm × 185 cm');
  assert.equal(f.el('estimate-layout-step-label').textContent, 'All 3 pieces shown');
  const svg = f.el('estimate-layout-canvas').children[0];
  assert.equal(svg.tagName, 'svg');
  const partGroups = svg.children.filter(c => c.tagName === 'g');
  assert.equal(partGroups.length, 3);

  // Step backward/forward using Prev and Next buttons
  f.el('estimate-layout-prev').events.click();
  assert.match(f.el('estimate-layout-step-label').textContent, /Step 2\/3: Front_L/);
  assert.equal(f.el('estimate-layout-canvas').children[0].children.filter(c => c.tagName === 'g').length, 2);

  f.el('estimate-layout-next').events.click();
  assert.equal(f.el('estimate-layout-step-label').textContent, 'All 3 pieces shown');
  assert.equal(f.el('estimate-layout-canvas').children[0].children.filter(c => c.tagName === 'g').length, 3);

  // Clicking Play from All-shown jumps immediately to Step 1
  f.el('estimate-layout-play').events.click();
  assert.match(f.el('estimate-layout-step-label').textContent, /Step 1\/3: Back/);
  f.el('estimate-layout-play').events.click(); // pause cleanup
  assert.equal(f.el('estimate-layout-play').textContent, 'Play step-by-step');

  // Narrow long-named part uses compact #index label instead of overflowing box width
  const narrowSvg = estimator.renderLayoutSvg(
    {createElementNS: (_ns, tag) => makeSvgNode(tag)},
    {fabric_width_cm: 150, raw_length_cm: 50, placed_parts: [{name: 'Back_Pocket_Welt_1', x: 0, y: 0, w: 18, l: 8}]},
    1,
  );
  const narrowTexts = narrowSvg.children.find(c => c.tagName === 'g').children.filter(c => c.tagName === 'text');
  assert.equal(narrowTexts.length, 1);
  assert.equal(narrowTexts[0].textContent, '#1');
});

test('pant mode toggles fields, submits cm payload and renders layout viewer', async () => {
  const f = uiFixture({
    status: 'estimated',
    garment_type: 'pant',
    fabric_width_cm: 150,
    raw_length_cm: 141,
    final_length_meters: 1.48,
    safety_buffer: 0.05,
    placed_parts: [
      {name: 'Back_L', x: 0, y: 0, w: 34.64, l: 107},
      {name: 'Back_R', x: 34.64, y: 0, w: 34.64, l: 107},
    ],
  });
  f.el('estimate-garment').value = 'pant';
  f.el('fabric-estimate-form').events.change();

  assert.equal(f.el('estimate-shirt-fields').hidden, true);
  assert.equal(f.el('estimate-pant-fields').hidden, false);
  assert.equal(f.el('estimate-kurta-fields').hidden, true);
  assert.equal(f.el('estimate-pant-waist').disabled, false);
  assert.equal(f.el('estimate-pant-waist').required, true);
  assert.equal(f.el('estimate-shirt-chest').disabled, true);
  assert.equal(f.el('estimate-height').disabled, true);

  await f.submit();
  assert.equal(f.el('estimate-result').hidden, false);
  assert.equal(f.el('estimate-quantity').textContent, '1.48 metres');
  assert.match(f.el('estimate-result-heading').textContent, /Pant fabric required/);
  assert.equal(f.el('estimate-status').textContent, 'Pant fabric calculation ready.');
  assert.equal(f.el('estimate-layout-box').hidden, false);
  assert.equal(f.el('estimate-layout-dims').textContent, '150 cm × 141 cm');
  assert.equal(f.el('estimate-assumptions').children.length, 2);
});

test('kurta mode hides layout viewer and keeps SCERT guidance and official source', async () => {
  const f = uiFixture({
    status: 'estimated',
    estimated_fabric: {recommended_metres: 2.75},
    fabric_width_inches: 44,
    calculation: {source_formula_metres: 2.4638, extra_purchase_margin_metres: 0.25},
    source: {url: 'https://scert.kerala.gov.in/book.pdf#page=94', title: 'SCERT Kerala', printed_page: 94},
    assumptions: ['Basic cut'],
    message: 'Check layout.',
  });
  f.el('estimate-garment').value = 'kurta';
  f.el('fabric-estimate-form').events.change();

  assert.equal(f.el('estimate-shirt-fields').hidden, true);
  assert.equal(f.el('estimate-pant-fields').hidden, true);
  assert.equal(f.el('estimate-kurta-fields').hidden, false);
  assert.equal(f.el('estimate-kurta-guide').hidden, false);

  await f.submit();
  assert.equal(f.el('estimate-result').hidden, false);
  assert.equal(f.el('estimate-layout-box').hidden, true);
  assert.equal(f.el('estimate-quantity').textContent, '2.75 metres');
  assert.equal(f.el('estimate-source').hidden, false);
});
