/* Independent tester panel. Does not read/write generation payloads or prompts. */
(function (root) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  const PART_GROUPS = [
    {match: /^Back_Pocket_Welt/, label: 'Back pocket welt', fill: 'rgba(99, 102, 241, 0.34)', stroke: '#4f46e5'},
    {match: /^Back/, label: 'Back', fill: 'rgba(59, 130, 246, 0.32)', stroke: '#2563eb'},
    {match: /^Front/, label: 'Front', fill: 'rgba(16, 185, 129, 0.32)', stroke: '#059669'},
    {match: /^Sleeve/, label: 'Sleeve', fill: 'rgba(245, 158, 11, 0.34)', stroke: '#d97706'},
    {match: /^(Yoke|Waistband)/, label: 'Yoke / Waistband', fill: 'rgba(139, 92, 246, 0.32)', stroke: '#7c3aed'},
    {match: /^(Collar|Fly)/, label: 'Collar / Fly', fill: 'rgba(236, 72, 153, 0.32)', stroke: '#db2777'},
    {match: /^(Band|Pocket_Facing)/, label: 'Band / Pocket facing', fill: 'rgba(6, 182, 212, 0.32)', stroke: '#0891b2'},
    {match: /^Pocket/, label: 'Pocket', fill: 'rgba(99, 102, 241, 0.34)', stroke: '#4f46e5'},
    {match: /^(Placket|Belt_Loops)/, label: 'Placket / Belt loops', fill: 'rgba(132, 204, 22, 0.36)', stroke: '#65a30d'},
    {match: /^Cuff/, label: 'Cuff', fill: 'rgba(249, 115, 22, 0.34)', stroke: '#ea580c'},
  ];

  function partStyle(name) {
    for (const group of PART_GROUPS) {
      if (group.match.test(name)) return group;
    }
    return {label: 'Other', fill: 'rgba(100, 116, 139, 0.32)', stroke: '#475569'};
  }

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
    if (values.garment === 'pant') {
      const data = {
        garment_type: 'pant',
        waist: Number(values.pantWaist),
        hip: Number(values.pantHip),
        pant_len: Number(values.pantLen),
      };
      if (values.pantFabricWidth !== '' && values.pantFabricWidth != null) {
        data.fabric_width = Number(values.pantFabricWidth);
      }
      if (values.pantSafetyBuffer !== '' && values.pantSafetyBuffer != null) {
        data.safety_buffer = Number(values.pantSafetyBuffer);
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

  function svgEl(doc, tag, attrs, text) {
    const node = doc.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [key, val] of Object.entries(attrs)) node.setAttribute(key, String(val));
    }
    if (text != null) node.textContent = String(text);
    return node;
  }

  function renderLayoutSvg(doc, layoutData, visibleCount) {
    const fabricWidth = Number(layoutData.fabric_width_cm) || 150;
    const rawLength = Math.max(Number(layoutData.raw_length_cm) || 100, 10);
    const parts = Array.isArray(layoutData.placed_parts) ? layoutData.placed_parts : [];
    const shownCount = Math.max(0, Math.min(visibleCount, parts.length));
    const scale = Math.max(2.6, Math.min(5.2, 540 / fabricWidth));
    const padLeft = 42;
    const padTop = 28;
    const padRight = 16;
    const padBottom = 18;
    const widthPx = fabricWidth * scale;
    const heightPx = rawLength * scale;
    const svgWidth = Math.round(padLeft + widthPx + padRight);
    const svgHeight = Math.round(padTop + heightPx + padBottom);
    const selvedgePx = 2 * scale;
    const cuttableWidth = Number((fabricWidth - 4).toFixed(2));

    const svg = svgEl(doc, 'svg', {
      viewBox: `0 0 ${svgWidth} ${svgHeight}`,
      class: 'estimate-layout-svg',
      role: 'img',
      'aria-label': `Fabric layout ${fabricWidth} cm wide by ${rawLength} cm long`,
    });

    // Fabric sheet background
    svg.appendChild(svgEl(doc, 'rect', {
      x: padLeft, y: padTop, width: widthPx, height: heightPx,
      fill: '#f8fafc', stroke: '#475569', 'stroke-width': 1.5,
    }));

    // Left and right 2 cm selvedge bands
    if (fabricWidth > 4) {
      svg.appendChild(svgEl(doc, 'rect', {
        x: padLeft, y: padTop, width: selvedgePx, height: heightPx,
        fill: 'rgba(148, 163, 184, 0.28)',
      }));
      svg.appendChild(svgEl(doc, 'rect', {
        x: padLeft + widthPx - selvedgePx, y: padTop, width: selvedgePx, height: heightPx,
        fill: 'rgba(148, 163, 184, 0.28)',
      }));
      svg.appendChild(svgEl(doc, 'line', {
        x1: padLeft + selvedgePx, y1: padTop, x2: padLeft + selvedgePx, y2: padTop + heightPx,
        stroke: '#64748b', 'stroke-dasharray': '4 3', 'stroke-width': 1,
      }));
      svg.appendChild(svgEl(doc, 'line', {
        x1: padLeft + widthPx - selvedgePx, y1: padTop, x2: padLeft + widthPx - selvedgePx, y2: padTop + heightPx,
        stroke: '#64748b', 'stroke-dasharray': '4 3', 'stroke-width': 1,
      }));
    }

    // 20 cm reference grid and ruler labels
    for (let xCm = 20; xCm < fabricWidth; xCm += 20) {
      const gx = padLeft + xCm * scale;
      svg.appendChild(svgEl(doc, 'line', {
        x1: gx, y1: padTop, x2: gx, y2: padTop + heightPx,
        stroke: '#e2e8f0', 'stroke-width': 0.8,
      }));
      svg.appendChild(svgEl(doc, 'text', {
        x: gx, y: padTop - 7, 'text-anchor': 'middle', 'font-size': 10, fill: 'var(--muted, #64748b)',
      }, `${xCm}`));
    }
    for (let yCm = 0; yCm <= rawLength; yCm += 25) {
      const gy = padTop + yCm * scale;
      svg.appendChild(svgEl(doc, 'line', {
        x1: padLeft, y1: gy, x2: padLeft + widthPx, y2: gy,
        stroke: '#e2e8f0', 'stroke-width': 0.8,
      }));
      svg.appendChild(svgEl(doc, 'text', {
        x: padLeft - 6, y: gy + 3, 'text-anchor': 'end', 'font-size': 10, fill: 'var(--muted, #64748b)',
      }, `${yCm}`));
    }
    svg.appendChild(svgEl(doc, 'text', {
      x: padLeft + widthPx / 2, y: 12, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': '600', fill: 'var(--ink, #334155)',
    }, `Width: ${fabricWidth} cm (cuttable ${cuttableWidth} cm) · Length: ${rawLength} cm`));

    // Placed rectangular pattern pieces
    const offsetX = fabricWidth > 4 ? 2 : 0;
    for (let idx = 0; idx < shownCount; idx++) {
      const part = parts[idx];
      const style = partStyle(part.name);
      const isCurrent = shownCount < parts.length && idx === shownCount - 1;
      const rx = padLeft + (offsetX + part.x) * scale;
      const ry = padTop + part.y * scale;
      const rw = Math.max(part.w * scale, 1);
      const rh = Math.max(part.l * scale, 1);

      const group = svgEl(doc, 'g');
      group.appendChild(svgEl(doc, 'title', null,
        `#${idx + 1} ${part.name}: ${part.w} × ${part.l} cm (x=${part.x}, y=${part.y})`));
      group.appendChild(svgEl(doc, 'rect', {
        x: rx, y: ry, width: rw, height: rh,
        fill: style.fill,
        stroke: isCurrent ? '#111827' : style.stroke,
        'stroke-width': isCurrent ? 2.5 : 1.2,
      }));

      const fullLabel = `#${idx + 1} ${part.name}`;
      const shortLabel = `#${idx + 1}`;
      const sizeLabel = `${part.w}×${part.l}`;
      const fitsFull = fullLabel.length * 5.8 <= rw - 6;
      const fitsSize = sizeLabel.length * 5.2 <= rw - 6;
      const fitsShort = shortLabel.length * 5.8 <= rw - 4;

      if (rh >= 26 && fitsFull) {
        group.appendChild(svgEl(doc, 'text', {
          x: rx + rw / 2, y: ry + rh / 2 - (rh >= 40 && fitsSize ? 4 : -3),
          'text-anchor': 'middle', 'font-size': rw >= 95 ? 11 : 9.5, 'font-weight': '600', fill: '#0f172a',
        }, fullLabel));
        if (rh >= 40 && fitsSize) {
          group.appendChild(svgEl(doc, 'text', {
            x: rx + rw / 2, y: ry + rh / 2 + 10,
            'text-anchor': 'middle', 'font-size': 9, fill: '#334155',
          }, sizeLabel));
        }
      } else if (rh >= 14 && fitsShort) {
        group.appendChild(svgEl(doc, 'text', {
          x: rx + rw / 2, y: ry + rh / 2 + 3,
          'text-anchor': 'middle', 'font-size': 8.5, 'font-weight': '600', fill: '#0f172a',
        }, shortLabel));
      }
      svg.appendChild(group);
    }
    return svg;
  }

  function init(doc) {
    const form = doc.getElementById('fabric-estimate-form');
    if (!form) return;
    const el = id => doc.getElementById(id);
    const garment = el('estimate-garment');
    const chestPreset = el('estimate-chest-preset');
    let revision = 0;

    let currentLayout = null;
    let currentStep = 0;
    let playTimer = null;

    function stopPlayback() {
      if (playTimer != null) {
        clearInterval(playTimer);
        playTimer = null;
      }
      const playBtn = el('estimate-layout-play');
      if (playBtn) playBtn.textContent = 'Play step-by-step';
    }

    function drawLayoutStep(step) {
      if (!currentLayout) return;
      const parts = Array.isArray(currentLayout.placed_parts) ? currentLayout.placed_parts : [];
      currentStep = Math.max(0, Math.min(step, parts.length));
      const canvas = el('estimate-layout-canvas');
      if (canvas && typeof doc.createElementNS === 'function') {
        canvas.replaceChildren(renderLayoutSvg(doc, currentLayout, currentStep));
      }
      const stepLabel = el('estimate-layout-step-label');
      if (stepLabel) {
        if (currentStep === 0) {
          stepLabel.textContent = `0 / ${parts.length} pieces`;
        } else if (currentStep === parts.length) {
          stepLabel.textContent = `All ${parts.length} pieces shown`;
        } else {
          const p = parts[currentStep - 1];
          stepLabel.textContent = `Step ${currentStep}/${parts.length}: ${p.name} (${p.w}×${p.l} cm @ x=${p.x}, y=${p.y})`;
        }
      }
      const prevBtn = el('estimate-layout-prev');
      const nextBtn = el('estimate-layout-next');
      if (prevBtn) prevBtn.disabled = currentStep <= 0;
      if (nextBtn) nextBtn.disabled = currentStep >= parts.length;
    }

    function renderLegend(parts) {
      const legend = el('estimate-layout-legend');
      if (!legend) return;
      const seen = new Map();
      for (const part of parts) {
        const style = partStyle(part.name);
        if (!seen.has(style.label)) seen.set(style.label, style);
      }
      const nodes = [];
      for (const style of seen.values()) {
        const item = doc.createElement('span');
        item.className = 'estimate-legend-item';
        const swatch = doc.createElement('span');
        swatch.className = 'estimate-legend-swatch';
        if (swatch.style) {
          swatch.style.background = style.fill;
          swatch.style.borderColor = style.stroke;
        }
        const label = doc.createElement('span');
        label.textContent = style.label;
        if (typeof item.append === 'function') item.append(swatch, label);
        nodes.push(item);
      }
      if (typeof legend.replaceChildren === 'function') legend.replaceChildren(...nodes);
    }

    function setupLayoutViewer(data) {
      stopPlayback();
      const box = el('estimate-layout-box');
      if (!box) return;
      const parts = Array.isArray(data.placed_parts) ? data.placed_parts : [];
      currentLayout = data;
      const dims = el('estimate-layout-dims');
      if (dims) dims.textContent = `${data.fabric_width_cm} cm × ${data.raw_length_cm} cm`;
      renderLegend(parts);
      box.hidden = false;
      drawLayoutStep(parts.length);
    }

    function hideLayoutViewer() {
      stopPlayback();
      currentLayout = null;
      const box = el('estimate-layout-box');
      if (box) box.hidden = true;
    }

    const playBtn = el('estimate-layout-play');
    const prevBtn = el('estimate-layout-prev');
    const nextBtn = el('estimate-layout-next');
    const allBtn = el('estimate-layout-all');

    if (playBtn) {
      playBtn.addEventListener('click', () => {
        if (!currentLayout) return;
        const parts = currentLayout.placed_parts || [];
        if (!parts.length) return;
        if (playTimer != null) {
          stopPlayback();
          return;
        }
        if (currentStep >= parts.length) drawLayoutStep(1);
        if (currentStep >= parts.length) return;
        playBtn.textContent = 'Pause';
        playTimer = setInterval(() => {
          if (!currentLayout || currentStep >= parts.length) {
            stopPlayback();
            return;
          }
          drawLayoutStep(currentStep + 1);
          if (currentStep >= parts.length) stopPlayback();
        }, 450);
      });
    }
    if (prevBtn) {
      prevBtn.addEventListener('click', () => { stopPlayback(); drawLayoutStep(currentStep - 1); });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', () => { stopPlayback(); drawLayoutStep(currentStep + 1); });
    }
    if (allBtn) {
      allBtn.addEventListener('click', () => {
        stopPlayback();
        if (currentLayout) drawLayoutStep((currentLayout.placed_parts || []).length);
      });
    }

    function refresh() {
      const mode = garment.value;
      const isShirt = mode === 'shirt';
      const isPant = mode === 'pant';
      const isLayout = isShirt || isPant;
      const isKurta = mode === 'kurta';

      el('estimate-shirt-fields').hidden = !isShirt;
      el('estimate-pant-fields').hidden = !isPant;
      el('estimate-kurta-fields').hidden = isLayout;

      for (const id of [
        'estimate-shirt-chest', 'estimate-shirt-stomach', 'estimate-shirt-len',
        'estimate-shirt-sleeve-len', 'estimate-shirt-shoulder',
      ]) {
        el(id).disabled = !isShirt;
        el(id).required = isShirt;
      }
      el('estimate-shirt-fabric-width').disabled = !isShirt;
      el('estimate-shirt-safety-buffer').disabled = !isShirt;

      for (const id of ['estimate-pant-waist', 'estimate-pant-hip', 'estimate-pant-len']) {
        el(id).disabled = !isPant;
        el(id).required = isPant;
      }
      el('estimate-pant-fabric-width').disabled = !isPant;
      el('estimate-pant-safety-buffer').disabled = !isPant;

      el('estimate-height').disabled = isLayout;
      el('estimate-height').required = !isLayout;
      el('estimate-width').disabled = isLayout;
      el('estimate-width').required = !isLayout;

      el('estimate-style-field').hidden = isLayout || !isKurta;
      el('estimate-kurta-guide').hidden = isLayout || !isKurta;
      el('estimate-length-field').hidden = isLayout;
      el('estimate-length').disabled = isLayout;
      el('estimate-body-fieldset').hidden = isLayout;
      el('estimate-pre-shrunk-field').hidden = isLayout;
      el('estimate-length-label').textContent = isKurta
        ? 'Full kurta length — कुर्त्याची पूर्ण लांबी (cm, if known)' : 'Garment length (cm, if known)';
      el('estimate-sleeve-length-label').textContent = isKurta
        ? 'Kurta sleeve length — बाह्यांची लांबी (cm, if known)' : 'Sleeve length (cm, if known)';
      el('estimate-sleeve-field').hidden = isLayout;
      el('estimate-sleeve-length-field').hidden = isLayout;
      el('estimate-sleeve-length').disabled = isLayout;

      const custom = !isLayout && chestPreset.value === 'custom';
      el('estimate-chest-custom-field').hidden = !custom;
      el('estimate-chest-custom').disabled = !custom;
      el('estimate-chest-custom').required = custom;
      el('estimate-result').hidden = true;
      hideLayoutViewer();
    }

    form.addEventListener('change', () => { revision++; refresh(); });
    form.addEventListener('input', () => {
      revision++;
      el('estimate-result').hidden = true;
      hideLayoutViewer();
    });
    refresh();

    form.addEventListener('submit', async event => {
      event.preventDefault();
      const status = el('estimate-status');
      const button = el('estimate-submit');
      if (button.disabled) return;
      el('estimate-result').hidden = true;
      hideLayoutViewer();
      status.textContent = 'Calculating fabric estimate…';
      button.disabled = true;
      const submittedRevision = revision;
      try {
        let values;
        if (garment.value === 'shirt') {
          values = {
            garment: 'shirt',
            shirtChest: el('estimate-shirt-chest').value,
            shirtStomach: el('estimate-shirt-stomach').value,
            shirtLen: el('estimate-shirt-len').value,
            shirtSleeveLen: el('estimate-shirt-sleeve-len').value,
            shirtShoulder: el('estimate-shirt-shoulder').value,
            shirtFabricWidth: el('estimate-shirt-fabric-width').value,
            shirtSafetyBuffer: el('estimate-shirt-safety-buffer').value,
          };
        } else if (garment.value === 'pant') {
          values = {
            garment: 'pant',
            pantWaist: el('estimate-pant-waist').value,
            pantHip: el('estimate-pant-hip').value,
            pantLen: el('estimate-pant-len').value,
            pantFabricWidth: el('estimate-pant-fabric-width').value,
            pantSafetyBuffer: el('estimate-pant-safety-buffer').value,
          };
        } else {
          values = {
            height: el('estimate-height').value,
            width: el('estimate-width').value,
            chest: chestPreset.value === 'custom' ? el('estimate-chest-custom').value : chestPreset.value,
            garment: garment.value,
            style: el('estimate-style').value,
            sleeve: el('estimate-sleeve').value,
            body: form.querySelector('[name="estimate-body"]:checked').value,
            broad: el('estimate-broad').checked,
            length: el('estimate-length').value,
            sleeveLength: el('estimate-sleeve-length').value,
            pattern: el('estimate-pattern').value,
            preShrunk: el('estimate-pre-shrunk').checked,
          };
        }
        const data = await request(el('api-url').value.trim(), values);
        if (revision !== submittedRevision) {
          status.textContent = 'Values changed. Calculate again for the updated measurements.';
          return;
        }

        const isLayoutResult = (data.garment_type === 'shirt' || data.garment_type === 'pant')
          && data.status === 'estimated' && data.final_length_meters != null;
        if (isLayoutResult) {
          const isPantResult = data.garment_type === 'pant';
          const parts = Array.isArray(data.placed_parts) ? data.placed_parts : [];
          const cuttable = Number((data.fabric_width_cm - 4).toFixed(2));
          const bufferPct = Number(((data.safety_buffer ?? 0.05) * 100).toFixed(2));
          el('estimate-result-heading').textContent = isPantResult
            ? 'Pant fabric required (Regular-fit formal trouser)'
            : 'Shirt fabric required (Regular-fit full-sleeve)';
          el('estimate-quantity').textContent = `${Number(data.final_length_meters).toFixed(2)} metres`;
          el('estimate-summary').textContent =
            `Fabric width: ${data.fabric_width_cm} cm (cuttable ${cuttable} cm) · Raw length: ${data.raw_length_cm} cm`;
          el('estimate-components').textContent =
            `Safety buffer: ${bufferPct}% · ${parts.length} pattern pieces placed`;
          el('estimate-message').textContent = isPantResult
            ? 'Covers main trouser panels & trims; lining/pocketing is separate.'
            : 'Works directly for plain, printed, striped, and check fabrics.';
          el('estimate-source').hidden = true;
          setupLayoutViewer(data);
          el('estimate-details-summary').textContent = `Placed pattern parts (${parts.length})`;
          el('estimate-assumptions').replaceChildren(...parts.map((part, idx) => {
            const item = doc.createElement('li');
            item.textContent = `#${idx + 1} ${part.name}: x=${part.x} cm, y=${part.y} cm, size=${part.w} × ${part.l} cm`;
            return item;
          }));
          el('estimate-result').hidden = false;
          status.textContent = isPantResult
            ? 'Pant fabric calculation ready.'
            : 'Shirt fabric calculation ready.';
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

  const api = {endpoint, payload, request, renderLayoutSvg, init};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.FabricEstimate = api; init(root.document); }
})(typeof globalThis !== 'undefined' ? globalThis : this);
