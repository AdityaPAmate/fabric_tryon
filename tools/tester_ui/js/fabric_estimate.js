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
    if (values.garment === 'shirt') {
      const data = {
        garment_type: 'shirt',
        chest: Number(values.shirtChest),
        stomach: Number(values.shirtStomach),
        shirt_len: Number(values.shirtLen),
        sleeve_len: Number(values.shirtSleeveLen),
        shoulder: Number(values.shirtShoulder),
      };
      if (values.shirtFabricWidth !== '' && values.shirtFabricWidth != null) {
        data.fabric_width = Number(values.shirtFabricWidth);
      }
      if (values.shirtSafetyBuffer !== '' && values.shirtSafetyBuffer != null) {
        data.safety_buffer = Number(values.shirtSafetyBuffer);
      }
      return data;
    }
    const result = {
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
      const isShirt = garment.value === 'shirt';
      const isKurta = garment.value === 'kurta';
      const isPant = garment.value === 'pant';

      el('estimate-shirt-fields').hidden = !isShirt;
      el('estimate-kurta-fields').hidden = isShirt;

      for (const id of [
        'estimate-shirt-chest', 'estimate-shirt-stomach', 'estimate-shirt-len',
        'estimate-shirt-sleeve-len', 'estimate-shirt-shoulder',
      ]) {
        el(id).disabled = !isShirt;
        el(id).required = isShirt;
      }
      el('estimate-shirt-fabric-width').disabled = !isShirt;
      el('estimate-shirt-safety-buffer').disabled = !isShirt;

      el('estimate-height').disabled = isShirt;
      el('estimate-height').required = !isShirt;
      el('estimate-width').disabled = isShirt;
      el('estimate-width').required = !isShirt;

      el('estimate-style-field').hidden = isShirt || !isKurta;
      el('estimate-kurta-guide').hidden = isShirt || !isKurta;
      el('estimate-length-field').hidden = isShirt;
      el('estimate-length').disabled = isShirt;
      el('estimate-body-fieldset').hidden = isShirt;
      el('estimate-pre-shrunk-field').hidden = isShirt;
      el('estimate-length-label').textContent = isKurta
        ? 'Full kurta length — कुर्त्याची पूर्ण लांबी (cm, if known)' : 'Garment length (cm, if known)';
      el('estimate-sleeve-length-label').textContent = isKurta
        ? 'Kurta sleeve length — बाह्यांची लांबी (cm, if known)' : 'Sleeve length (cm, if known)';
      el('estimate-sleeve-field').hidden = isShirt || isPant;
      el('estimate-sleeve-length-field').hidden = isShirt || isPant;
      el('estimate-sleeve-length').disabled = isShirt || isPant;

      const custom = !isShirt && chestPreset.value === 'custom';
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
        const values = garment.value === 'shirt' ? {
          garment: 'shirt',
          shirtChest: el('estimate-shirt-chest').value,
          shirtStomach: el('estimate-shirt-stomach').value,
          shirtLen: el('estimate-shirt-len').value,
          shirtSleeveLen: el('estimate-shirt-sleeve-len').value,
          shirtShoulder: el('estimate-shirt-shoulder').value,
          shirtFabricWidth: el('estimate-shirt-fabric-width').value,
          shirtSafetyBuffer: el('estimate-shirt-safety-buffer').value,
        } : {
          height: el('estimate-height').value,
          width: el('estimate-width').value,
          chest: chestPreset.value === 'custom' ? el('estimate-chest-custom').value : chestPreset.value,
          garment: garment.value,
          style: el('estimate-style').value,
          sleeve: el('estimate-sleeve').value,
          body: form.querySelector('[name="estimate-body"]:checked').value,
          broad: el('estimate-broad').checked,
          length: el('estimate-length').value,
          sleeveLength: garment.value === 'pant' ? '' : el('estimate-sleeve-length').value,
          pattern: el('estimate-pattern').value,
          preShrunk: el('estimate-pre-shrunk').checked,
        };
        const data = await request(el('api-url').value.trim(), values);
        if (revision !== submittedRevision) {
          status.textContent = 'Values changed. Calculate again for the updated measurements.';
          return;
        }

        if (data.garment_type === 'shirt' && data.status === 'estimated' && data.final_length_meters != null) {
          const parts = Array.isArray(data.placed_parts) ? data.placed_parts : [];
          const cuttable = Number((data.fabric_width_cm - 4).toFixed(2));
          const bufferPct = Number(((data.safety_buffer ?? 0.05) * 100).toFixed(2));
          el('estimate-result-heading').textContent = 'Shirt fabric required (Regular-fit full-sleeve)';
          el('estimate-quantity').textContent = `${Number(data.final_length_meters).toFixed(2)} metres`;
          el('estimate-summary').textContent =
            `Fabric width: ${data.fabric_width_cm} cm (cuttable ${cuttable} cm) · Raw length: ${data.raw_length_cm} cm`;
          el('estimate-components').textContent =
            `Safety buffer: ${bufferPct}% · ${parts.length} pattern pieces placed`;
          el('estimate-message').textContent =
            'Works directly for plain, printed, striped, and check fabrics.';
          el('estimate-source').hidden = true;
          el('estimate-details-summary').textContent = `Placed pattern parts (${parts.length})`;
          el('estimate-assumptions').replaceChildren(...parts.map(part => {
            const item = doc.createElement('li');
            item.textContent = `${part.name}: x=${part.x} cm, y=${part.y} cm, size=${part.w} × ${part.l} cm`;
            return item;
          }));
          el('estimate-result').hidden = false;
          status.textContent = 'Shirt fabric calculation ready.';
          return;
        }

        if (data.status !== 'estimated' || !data.estimated_fabric) {
          const names = {
            chest_inches: 'actual chest circumference',
            garment_length_cm: garment.value === 'kurta' ? 'full kurta length' : 'garment length',
            sleeve_length_cm: 'intended sleeve length',
          };
          status.textContent = data.message + (data.missing_fields?.length
            ? ' Needed: ' + data.missing_fields.map(key => names[key] || key).join(', ') + '.' : '');
          return;
        }

        el('estimate-result-heading').textContent = 'Recommended planning quantity';
        el('estimate-quantity').textContent = `${data.estimated_fabric.recommended_metres.toFixed(2)} metres`;
        el('estimate-summary').textContent =
          `Source-based planning estimate · ${data.fabric_width_inches} inch fabric · no width discount`;
        el('estimate-message').textContent = data.message;
        el('estimate-components').textContent =
          `Formula: ${data.calculation.source_formula_metres.toFixed(4)} m + ` +
          `${data.calculation.extra_purchase_margin_metres.toFixed(2)} m purchase margin; rounded upward.`;
        const source = el('estimate-source');
        source.hidden = true;
        if (data.source && new URL(data.source.url).protocol === 'https:') {
          source.href = data.source.url;
          source.textContent = data.source.printed_page
            ? `${data.source.title} — page ${data.source.printed_page}`
            : `${data.source.title} — official chart`;
          source.hidden = false;
        }
        el('estimate-details-summary').textContent = 'Assumptions and exclusions';
        el('estimate-assumptions').replaceChildren(...data.assumptions.map(note => {
          const item = doc.createElement('li'); item.textContent = note; return item;
        }));
        el('estimate-result').hidden = false;
        status.textContent = 'Source-based estimate ready. Check the stated scope before purchase.';
      } catch (error) { status.textContent = error.message || 'Could not estimate fabric.'; }
      finally { button.disabled = false; }
    });
  }

  const api = {endpoint, payload, request, init};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.FabricEstimate = api; init(root.document); }
})(typeof globalThis !== 'undefined' ? globalThis : this);
