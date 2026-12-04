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

test('shirt payload sends only cm measurements and optional width/buffer', () => {
  const data = estimator.payload(shirtInput);
  assert.deepEqual(data, {
    garment_type: 'shirt',
    chest: 100,
    stomach: 95,
    shirt_len: 74,
    sleeve_len: 62,
    shoulder: 46,
    fabric_width: 150,
    safety_buffer: 0.05,
  });
  const withoutOptional = estimator.payload({
    ...shirtInput,
    shirtFabricWidth: '',
    shirtSafetyBuffer: '',
  });
  assert.ok(!('fabric_width' in withoutOptional));
  assert.ok(!('safety_buffer' in withoutOptional));
  assert.ok(!('height_cm' in withoutOptional));
  assert.ok(!('method' in withoutOptional));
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
  assert.ok(!('sleeve' in estimator.payload({...kurtaInput, garment: 'pant'})));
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
    shirtInput,
    async (url, options) => {
      calls.push([url, options]);
      return {ok: true, json: async () => ({status: 'estimated', final_length_meters: 2.05})};
    },
  );
  assert.equal(result.final_length_meters, 2.05);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'https://example.com/api/estimate-fabric/');
  assert.deepEqual(calls[0][1].headers, {'Content-Type': 'application/json'});
  const data = JSON.parse(calls[0][1].body);
  assert.ok(!('fabric_image' in data));
  assert.ok(!('video_motion' in data));
});

test('backend validation and non-JSON deployment errors are readable', async () => {
  await assert.rejects(
    estimator.request('https://example.com', shirtInput, async () => ({
      ok: false,
      status: 400,
      json: async () => ({message: 'Check values.', errors: {chest: ['Out of range.']}}),
    })),
    /chest: Out of range/,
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

test('calculator form is separate from the generation form and removes Fairfield lookup', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.ok(html.indexOf('id="fabric-estimate-form"') < html.indexOf('id="tryon-form"'));
  assert.ok(html.indexOf('</form>', html.indexOf('id="fabric-estimate-form"')) < html.indexOf('id="tryon-form"'));
  assert.ok(!html.includes('Fairfield'));
  assert.ok(!html.includes('estimate-method'));
  assert.ok(html.includes('id="estimate-shirt-fields"'));
  assert.ok(html.includes('js/fabric_estimate.js?v=5'));
  assert.ok(html.includes('css/fabric_estimate.css?v=2'));
  const installer = fs.readFileSync(path.join(__dirname, '../../install_tester_ui.py'), 'utf8');
  assert.ok(installer.includes('js/fabric_estimate.js'));
  assert.ok(installer.includes('css/fabric_estimate.css'));
});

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
        events: {},
        addEventListener(name, fn) { this.events[name] = fn; },
        querySelector() { return {value: 'regular'}; },
        replaceChildren(...children) { this.children = children; },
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
  const doc = {getElementById: el, createElement: () => ({textContent: ''})};
  const context = vm.createContext({document: doc, URL, fetch: async () => ({ok: true, json: async () => reply})});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/fabric_estimate.js'), 'utf8'), context);
  return {
    el,
    setReply: value => { reply = value; },
    submit: () => el('fabric-estimate-form').events.submit({preventDefault() {}}),
  };
}

test('shirt mode hides kurta fields and renders cutting layout result', async () => {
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
    ],
  });
  assert.equal(f.el('estimate-shirt-fields').hidden, false);
  assert.equal(f.el('estimate-kurta-fields').hidden, true);
  assert.equal(f.el('estimate-shirt-chest').disabled, false);
  assert.equal(f.el('estimate-shirt-chest').required, true);
  assert.equal(f.el('estimate-height').disabled, true);
  assert.equal(f.el('estimate-width').disabled, true);

  await f.submit();
  assert.equal(f.el('estimate-result').hidden, false);
  assert.equal(f.el('estimate-quantity').textContent, '1.94 metres');
  assert.match(f.el('estimate-summary').textContent, /150 cm \(cuttable 146 cm\).*185 cm/);
  assert.match(f.el('estimate-components').textContent, /5%.*2 pattern pieces placed/);
  assert.equal(f.el('estimate-source').hidden, true);
  assert.equal(f.el('estimate-details-summary').textContent, 'Placed pattern parts (2)');
  assert.equal(f.el('estimate-assumptions').children.length, 2);
});

test('kurta mode keeps SCERT guidance, measured fields and official source', async () => {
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
  assert.equal(f.el('estimate-kurta-fields').hidden, false);
  assert.equal(f.el('estimate-kurta-guide').hidden, false);
  assert.equal(f.el('estimate-shirt-chest').disabled, true);
  assert.equal(f.el('estimate-shirt-chest').required, false);
  assert.equal(f.el('estimate-height').disabled, false);
  assert.equal(f.el('estimate-height').required, true);
  assert.match(f.el('estimate-length-label').textContent, /Full kurta length/);

  await f.submit();
  assert.equal(f.el('estimate-result').hidden, false);
  assert.equal(f.el('estimate-quantity').textContent, '2.75 metres');
  assert.match(f.el('estimate-components').textContent, /2.4638 m.*0.25 m purchase margin/);
  assert.equal(f.el('estimate-source').hidden, false);
  assert.match(f.el('estimate-source').textContent, /SCERT Kerala.*94/);
  assert.equal(f.el('estimate-details-summary').textContent, 'Assumptions and exclusions');

  f.setReply({status: 'needs_tailor_review', estimated_fabric: null, message: 'Unknown shrinkage.'});
  await f.submit();
  assert.equal(f.el('estimate-result').hidden, true);
  assert.match(f.el('estimate-status').textContent, /Unknown shrinkage/);
});
