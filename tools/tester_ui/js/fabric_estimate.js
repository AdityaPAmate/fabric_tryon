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
    if (values.method === 'lookup') {
      const data = {method:'lookup', lookup_profile:'fairfield_shirt_v1',
        height_cm:Number(values.height), garment_type:values.garment,
        body_group:values.bodyGroup || 'average', fabric_pattern:values.pattern || 'unspecified'};
      if (values.chest !== '' && values.chest != null) data.chest_inches=Number(values.chest);
      if (values.lookupWidth !== '' && values.lookupWidth != null) data.fabric_width_cm=Number(values.lookupWidth);
      return data;
    }
    const result = {
      method:'measured',
      height_cm: Number(values.height),
      fabric_width_inches: Number(values.width),
      garment_type: values.garment,
      body_type: values.body,
      broad_shoulders: Boolean(values.broad),
      fabric_pattern: values.pattern || 'unspecified',
      pre_shrunk: Boolean(values.preShrunk),
    };
    if (values.chest !== '' && values.chest != null) result.chest_inches = Number(values.chest);
    if (values.length !== '' && values.length != null) result.garment_length_cm = Number(values.length);
    if (values.sleeveLength !== '' && values.sleeveLength != null) result.sleeve_length_cm = Number(values.sleeveLength);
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
      const isLookup = el('estimate-method').value === 'lookup';
      const isKurta = garment.value === 'kurta';
      el('estimate-lookup-settings').hidden = !isLookup;
      el('estimate-measured-width-field').hidden = isLookup;
      el('estimate-width').disabled = isLookup;
      el('estimate-width').required = !isLookup;
      el('estimate-lookup-width').disabled = !isLookup;
      el('estimate-style-field').hidden = isLookup || !isKurta;
      el('estimate-kurta-guide').hidden = isLookup || !isKurta;
      el('estimate-length-field').hidden = isLookup;
      el('estimate-length').disabled = isLookup;
      el('estimate-body-fieldset').hidden = isLookup;
      el('estimate-pre-shrunk-field').hidden = isLookup;
      el('estimate-length-label').textContent = isKurta
        ? 'Full kurta length — कुर्त्याची पूर्ण लांबी (cm, if known)' : 'Garment length (cm, if known)';
      el('estimate-sleeve-length-label').textContent = isKurta
        ? 'Kurta sleeve length — बाह्यांची लांबी (cm, if known)' : 'Sleeve length (cm, if known)';
      el('estimate-sleeve-field').hidden = isLookup || garment.value === 'pant';
      el('estimate-sleeve-length-field').hidden = isLookup || garment.value === 'pant';
      el('estimate-sleeve-length').disabled = isLookup || garment.value === 'pant';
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
          method: el('estimate-method').value, bodyGroup:el('estimate-body-group').value,
          lookupWidth:el('estimate-lookup-width').value,
          height: el('estimate-height').value, width: el('estimate-width').value,
          chest: chestPreset.value === 'custom' ? el('estimate-chest-custom').value : chestPreset.value,
          garment: garment.value, style: el('estimate-style').value,
          sleeve: el('estimate-sleeve').value,
          body: form.querySelector('[name="estimate-body"]:checked').value,
          broad: el('estimate-broad').checked,
          length: el('estimate-length').value,
          sleeveLength: garment.value === 'pant' ? '' : el('estimate-sleeve-length').value,
          pattern: el('estimate-pattern').value, preShrunk: el('estimate-pre-shrunk').checked,
        });
        if (revision !== submittedRevision) {
          status.textContent = 'Values changed. Calculate again for the updated measurements.';
          return;
        }
        const isReference = data.status === 'reference_only' && data.reference_fabric;
        if (!isReference && (data.status !== 'estimated' || !data.estimated_fabric)) {
          const names = {chest_inches:'actual chest circumference',
            garment_length_cm:garment.value === 'kurta' ? 'full kurta length' : 'garment length',
            sleeve_length_cm:'intended sleeve length'};
          status.textContent = data.message + (data.missing_fields?.length
            ? ' Needed: ' + data.missing_fields.map(key => names[key] || key).join(', ') + '.' : '');
          return;
        }
        el('estimate-result-heading').textContent = isReference ? 'Published-pattern reference — not a personal quote' : 'Recommended planning quantity';
        el('estimate-quantity').textContent = isReference
          ? `${data.reference_fabric.planning_metres.toFixed(2)} metres — planning reference`
          : `${data.estimated_fabric.recommended_metres.toFixed(2)} metres`;
        el('estimate-summary').textContent = isReference
          ? `${data.body_group} group · ${data.fabric_width_cm} cm width (${data.width_source}) · chart row ${data.chart_width_cm} cm · size ${data.reference_size || 'not checked — chest unknown'}`
          : `Source-based planning estimate · ${data.fabric_width_inches} inch fabric · no width discount`;
        el('estimate-message').textContent = data.message;
        el('estimate-components').textContent = (isReference
          ? `Published table: ${data.reference_fabric.published_metres.toFixed(2)} m + `
          : `Formula: ${data.calculation.source_formula_metres.toFixed(4)} m + `)
          + `${data.calculation.extra_purchase_margin_metres.toFixed(2)} m purchase margin; rounded upward.`;
        const source = el('estimate-source');
        source.hidden = true;
        if (data.source && new URL(data.source.url).protocol === 'https:') {
          source.href = data.source.url;
          source.textContent = data.source.printed_page ? `${data.source.title} — page ${data.source.printed_page}` : `${data.source.title} — official chart`;
          source.hidden = false;
        }
        el('estimate-assumptions').replaceChildren(...data.assumptions.map(note => {
          const item = doc.createElement('li'); item.textContent = note; return item;
        }));
        el('estimate-result').hidden = false;
        status.textContent = isReference ? 'Reference ready. Confirm the named pattern and actual fabric width before purchase.'
          : 'Source-based estimate ready. Check the stated scope before purchase.';
      } catch (error) { status.textContent = error.message || 'Could not estimate fabric.'; }
      finally { button.disabled = false; }
    });
  }

  const api = {endpoint, payload, request, init};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.FabricEstimate = api; init(root.document); }
})(typeof globalThis !== 'undefined' ? globalThis : this);
