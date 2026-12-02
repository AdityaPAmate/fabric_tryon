/* Independent tester panel. Does not read/write generation payloads or prompts. */
(function (root) {
  'use strict';

  function endpoint(apiUrl) {
    const url = new URL(apiUrl);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Use an HTTP(S) backend URL.');
    const marker = url.pathname.lastIndexOf('/api/');
    url.pathname = (marker >= 0 ? url.pathname.slice(0, marker) : '') + '/api/estimate-fabric/';
    url.search = ''; url.hash = '';
    return url.href;
  }

  function payload(values) {
    const result = {
      height_cm: Number(values.height),
      fabric_width_inches: Number(values.width),
      garment_type: values.garment,
      body_type: values.body,
      broad_shoulders: Boolean(values.broad),
    };
    if (values.chest !== '' && values.chest != null) result.chest_inches = Number(values.chest);
    if (values.garment === 'kurta') result.garment_style = values.style;
    if (values.garment !== 'pant') result.sleeve = values.sleeve;
    return result;
  }

  async function request(apiUrl, values, fetcher = root.fetch.bind(root)) {
    const response = await fetcher(endpoint(apiUrl), {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload(values)),
    });
    let data;
    try { data = await response.json(); }
    catch (_) { throw new Error(`Backend returned HTTP ${response.status}, without JSON. Deploy the estimator endpoint first.`); }
    if (!response.ok) {
      const detail = data.errors ? ' ' + Object.entries(data.errors)
        .map(([key, value]) => key + ': ' + (Array.isArray(value) ? value.join(' ') : value)).join(' ') : '';
      throw new Error((data.message || data.detail || `HTTP ${response.status}`) + detail);
    }
    return data;
  }

  function init(doc) {
    const form = doc.getElementById('fabric-estimate-form');
    if (!form) return;
    const el = id => doc.getElementById(id);
    const garment = el('estimate-garment');
    const chestPreset = el('estimate-chest-preset');
    let revision = 0;
    function refresh() {
      el('estimate-style-field').hidden = garment.value !== 'kurta';
      el('estimate-sleeve-field').hidden = garment.value === 'pant';
      const custom = chestPreset.value === 'custom';
      el('estimate-chest-custom-field').hidden = !custom;
      el('estimate-chest-custom').disabled = !custom;
      el('estimate-chest-custom').required = custom;
      el('estimate-result').hidden = true;
    }
    form.addEventListener('change', () => { revision++; refresh(); });
    form.addEventListener('input', () => { revision++; el('estimate-result').hidden = true; });
    refresh();
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const status = el('estimate-status');
      const button = el('estimate-submit');
      if (button.disabled) return;
      el('estimate-result').hidden = true;
      status.textContent = 'Calculating fabric estimate…';
      button.disabled = true;
      const submittedRevision = revision;
      try {
        const data = await request(el('api-url').value.trim(), {
          height: el('estimate-height').value, width: el('estimate-width').value,
          chest: chestPreset.value === 'custom' ? el('estimate-chest-custom').value : chestPreset.value,
          garment: garment.value, style: el('estimate-style').value,
          sleeve: el('estimate-sleeve').value,
          body: form.querySelector('[name="estimate-body"]:checked').value,
          broad: el('estimate-broad').checked,
        });
        if (revision !== submittedRevision) {
          status.textContent = 'Values changed. Calculate again for the updated measurements.';
          return;
        }
        const range = data.estimated_fabric;
        el('estimate-quantity').textContent = `${range.min_metres.toFixed(2)}–${range.max_metres.toFixed(2)} metres`;
        el('estimate-summary').textContent = `Rough estimate · ${data.fabric_width_inches} inch fabric · chest ${data.chest_source}`;
        el('estimate-message').textContent = data.message;
        el('estimate-components').textContent = data.components.length > 1
          ? data.components.map(p => `${p.garment}: ${p.min_metres.toFixed(2)}–${p.max_metres.toFixed(2)} m`).join(' + ') : '';
        el('estimate-assumptions').replaceChildren(...data.assumptions.map(note => {
          const item = doc.createElement('li'); item.textContent = note; return item;
        }));
        el('estimate-result').hidden = false;
        status.textContent = 'Estimate ready. No image/video was generated.';
      } catch (error) { status.textContent = error.message || 'Could not estimate fabric.'; }
      finally { button.disabled = false; }
    });
  }

  const api = {endpoint, payload, request, init};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.FabricEstimate = api; init(root.document); }
})(typeof globalThis !== 'undefined' ? globalThis : this);
