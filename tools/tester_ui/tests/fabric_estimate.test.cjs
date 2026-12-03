const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const estimator = require('../js/fabric_estimate.js');
const input = {height:'175',width:'44',chest:'',garment:'shirt',body:'regular',sleeve:'full',style:'plain'};

test('endpoint preserves deployment prefix and drops previous route/query', () => {
  assert.equal(estimator.endpoint('https://example.com/prefix/api/generate-catalog/?x=1#result'),
    'https://example.com/prefix/api/estimate-fabric/');
  assert.equal(estimator.endpoint('https://example.com'), 'https://example.com/api/estimate-fabric/');
  assert.throws(() => estimator.endpoint('file:///tmp/a'));
});

test('optional chest is omitted, custom value is numeric, irrelevant fields excluded', () => {
  const data = estimator.payload(input);
  assert.equal(data.height_cm, 175);
  assert.equal(data.fabric_width_inches, 44);
  assert.equal(data.body_type, 'regular');
  assert.ok(!('chest_inches' in data));
  assert.ok(!('garment_style' in data));
  assert.equal(estimator.payload({...input,chest:'40.5'}).chest_inches, 40.5);
  assert.ok(!('sleeve' in estimator.payload({...input,garment:'pant'})));
  assert.equal(estimator.payload({...input,garment:'kurta',style:'pathani'}).garment_style, 'pathani');
  assert.ok(!('garment_length_cm' in data));
  assert.ok(!('sleeve_length_cm' in data));
  assert.equal(data.fabric_pattern, 'unspecified');
  assert.equal(data.pre_shrunk, false);
  const measured = estimator.payload({...input,length:'80',sleeveLength:'60',pattern:'plain',preShrunk:true});
  assert.equal(measured.garment_length_cm,80);
  assert.equal(measured.sleeve_length_cm,60);
  assert.equal(measured.pre_shrunk,true);
});

test('request sends one JSON calculation request without generation fields or credentials', async () => {
  const calls = [];
  const result = await estimator.request('https://example.com/api/replace-fabric/', input, async (url, options) => {
    calls.push([url,options]);
    return {ok:true,json:async()=>({estimate_type:'rough'})};
  });
  assert.equal(result.estimate_type, 'rough');
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'https://example.com/api/estimate-fabric/');
  assert.deepEqual(calls[0][1].headers, {'Content-Type':'application/json'});
  const data = JSON.parse(calls[0][1].body);
  assert.ok(!('fabric_image' in data));
  assert.ok(!('video_motion' in data));
});

test('backend validation and non JSON deployment errors are readable', async () => {
  await assert.rejects(estimator.request('https://example.com',input,async()=>({ok:false,status:400,
    json:async()=>({message:'Check values.',errors:{height_cm:['Out of range.']}})})), /height_cm: Out of range/);
  await assert.rejects(estimator.request('https://example.com',input,async()=>({ok:false,status:404,
    json:async()=>{throw Error('HTML');}})), /HTTP 404/);
});

test('calculator form is separate from the generation form and assets are installed', () => {
  const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  assert.ok(html.indexOf('id="fabric-estimate-form"') < html.indexOf('id="tryon-form"'));
  assert.ok(html.indexOf('</form>',html.indexOf('id="fabric-estimate-form"')) < html.indexOf('id="tryon-form"'));
  assert.ok(html.includes('js/fabric_estimate.js?v=4'));
  assert.ok(html.includes('css/fabric_estimate.css?v=1'));
  const installer = fs.readFileSync(path.join(__dirname,'../../install_tester_ui.py'),'utf8');
  assert.ok(installer.includes('js/fabric_estimate.js'));
  assert.ok(installer.includes('css/fabric_estimate.css'));
});

function uiFixture(initialReply) {
  const elements = new Map(); let reply = initialReply;
  const el = id => {
    if (!elements.has(id)) elements.set(id, {value:'',hidden:false,disabled:false,checked:false,
      textContent:'',events:{},addEventListener(name,fn){this.events[name]=fn;},
      querySelector(){return {value:'regular'};},replaceChildren(...children){this.children=children;}});
    return elements.get(id);
  };
  const values = {'api-url':'https://example.com/api/replace-fabric/', 'estimate-height':'175','estimate-method':'measured',
    'estimate-width':'44','estimate-garment':'shirt','estimate-chest-preset':'40',
    'estimate-length':'80','estimate-sleeve-length':'60','estimate-pattern':'plain',
    'estimate-sleeve':'full','estimate-style':'plain'};
  Object.entries(values).forEach(([key,value]) => { el(key).value=value; });
  el('estimate-pre-shrunk').checked=true;
  const doc = {getElementById:el,createElement:()=>({textContent:''})};
  const context = vm.createContext({document:doc,URL,fetch:async()=>({ok:true,json:async()=>reply})});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/fabric_estimate.js'),'utf8'),context);
  return {el,setReply:value=>{reply=value;},submit:()=>el('fabric-estimate-form').events.submit({preventDefault(){}})};
}

test('UI shows the single recommended quantity, policy and official source', async () => {
  const f = uiFixture({status:'estimated',estimated_fabric:{recommended_metres:2.75},fabric_width_inches:44,
    calculation:{source_formula_metres:2.3016,extra_purchase_margin_metres:.25},
    source:{url:'https://scert.kerala.gov.in/book.pdf#page=88',title:'SCERT Kerala',printed_page:88},
    assumptions:['Basic cut'],message:'Check layout.'});
  await f.submit();
  assert.equal(f.el('estimate-result').hidden,false);
  assert.equal(f.el('estimate-quantity').textContent,'2.75 metres');
  assert.match(f.el('estimate-components').textContent,/2.3016 m.*0.25 m purchase margin/);
  assert.equal(f.el('estimate-source').hidden,false);
  assert.match(f.el('estimate-source').textContent,/SCERT Kerala.*88/);
  f.setReply({status:'needs_measurements',estimated_fabric:null,missing_fields:['chest_inches'],message:'Measure first.'});
  await f.submit();
  assert.equal(f.el('estimate-result').hidden,true);
  assert.match(f.el('estimate-status').textContent,/Measure first.*chest/);
});

test('unknown-shrinkage or unsupported requests never display a quantity', async () => {
  const f = uiFixture({status:'needs_tailor_review',estimated_fabric:null,message:'Unknown shrinkage.'});
  await f.submit();
  assert.equal(f.el('estimate-result').hidden,true);
  assert.equal(f.el('estimate-quantity').textContent,'');
  assert.equal(f.el('estimate-submit').disabled,false);
  assert.match(f.el('estimate-status').textContent,/Unknown shrinkage/);
});

test('kurta guidance is specific and never fills source example measurements into the form', () => {
  const f = uiFixture({});
  assert.equal(f.el('estimate-kurta-guide').hidden,true);
  f.el('estimate-garment').value='kurta';
  f.el('fabric-estimate-form').events.change();
  assert.equal(f.el('estimate-kurta-guide').hidden,false);
  assert.match(f.el('estimate-length-label').textContent,/Full kurta length/);
  assert.equal(f.el('estimate-length').value,'80');
  assert.equal(f.el('estimate-sleeve-length').value,'60');
  assert.equal(f.el('estimate-chest-preset').value,'40');
  f.el('estimate-garment').value='shirt';
  f.el('fabric-estimate-form').events.change();
  assert.equal(f.el('estimate-kurta-guide').hidden,true);
  assert.equal(f.el('estimate-length-label').textContent,'Garment length (cm, if known)');
});

test('lookup sends only its own fields and omits unknown width', () => {
  const data=estimator.payload({...input,method:'lookup',bodyGroup:'larger',lookupWidth:'',length:'80'});
  assert.equal(data.method,'lookup');
  assert.equal(data.body_group,'larger');
  assert.equal(data.lookup_profile,'fairfield_shirt_v1');
  for (const key of ['fabric_width_inches','fabric_width_cm','body_type','garment_length_cm','sleeve']) {
    assert.ok(!(key in data),key);
  }
  assert.equal(estimator.payload({...input,method:'lookup',lookupWidth:'115'}).fabric_width_cm,115);
});

test('simple mode hides measured fields and clearly labels reference values and assumed width', async () => {
  const f=uiFixture({status:'reference_only',estimated_fabric:null,
    reference_fabric:{published_metres:2.1,planning_metres:2.5},body_group:'average',
    fabric_width_cm:150,width_source:'assumed',chart_width_cm:150,reference_size:null,
    calculation:{extra_purchase_margin_metres:.25},
    source:{title:'Thread Theory - Fairfield',url:'https://threadtheory.ca/chart'},
    assumptions:['Named pattern only'],message:'Not a personal quote.'});
  f.el('estimate-method').value='lookup';
  f.el('fabric-estimate-form').events.change();
  assert.equal(f.el('estimate-lookup-settings').hidden,false);
  assert.equal(f.el('estimate-width').disabled,true);
  assert.equal(f.el('estimate-width').required,false);
  assert.equal(f.el('estimate-length-field').hidden,true);
  await f.submit();
  assert.equal(f.el('estimate-result').hidden,false);
  assert.equal(f.el('estimate-quantity').textContent,'2.50 metres — planning reference');
  assert.match(f.el('estimate-summary').textContent,/150 cm width \(assumed\)/);
  assert.match(f.el('estimate-components').textContent,/Published table: 2.10/);
  assert.doesNotMatch(f.el('estimate-source').textContent,/undefined/);
});
