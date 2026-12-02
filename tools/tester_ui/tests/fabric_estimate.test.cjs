const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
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
  assert.ok(html.includes('js/fabric_estimate.js?v=1'));
  assert.ok(html.includes('css/fabric_estimate.css?v=1'));
  const installer = fs.readFileSync(path.join(__dirname,'../../install_tester_ui.py'),'utf8');
  assert.ok(installer.includes('js/fabric_estimate.js'));
  assert.ok(installer.includes('css/fabric_estimate.css'));
});
