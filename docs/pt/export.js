/* ===========================================================================
   Periodic Table — offline PNG / PDF export engine
   =========================================================================== */
(function () {
  'use strict';

  const ELEMENTS = window.ELEMENTS || [];
  const FIELDS = window.PT_FIELDS || [];
  const CATEGORIES = window.PT_CATEGORIES || {};
  const PALETTES = window.PT_PALETTES || {};
  const META = window.DATA_META || {};

  const FIELD_BY_ID = new Map(FIELDS.map((field) => [field.id, field]));
  const F_BLOCK = new Set();
  for (let z = 57; z <= 71; z += 1) F_BLOCK.add(z);
  for (let z = 89; z <= 103; z += 1) F_BLOCK.add(z);

  const PAPER = '#ffffff';
  const INK = '#111827';
  const MUTED = '#6b7280';
  const LINE = '#d1d5db';
  const LIGHT = '#f3f4f6';
  const FONT = '"Source Han Sans SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';

  const MAIN_LOOKUP = new Map();
  ELEMENTS.forEach((element) => {
    if (F_BLOCK.has(element.z) || !element.group) return;
    MAIN_LOOKUP.set(`${element.period}:${element.group}`, element);
  });
  const FBLOCK_LAN = ELEMENTS.filter((element) => element.z >= 57 && element.z <= 71);
  const FBLOCK_ACT = ELEMENTS.filter((element) => element.z >= 89 && element.z <= 103);

  const SPECTRA = new Map();
  let spectraPromise = null;

  function ensureSpectra() {
    if (spectraPromise) return spectraPromise;
    spectraPromise = Promise.all(
      ELEMENTS.filter((element) => element.emissionSpectrum).map(
        (element) =>
          new Promise((resolve) => {
            const image = new Image();
            image.onload = () => {
              SPECTRA.set(element.z, image);
              resolve();
            };
            image.onerror = () => resolve();
            image.src = element.emissionSpectrum;
          }),
      ),
    ).then(() => true);
    return spectraPromise;
  }

  function categoryColor(categoryId) {
    const palette = PALETTES[state.palette] || PALETTES.standard;
    return palette?.colors?.[categoryId] || CATEGORIES[categoryId]?.color || '#64748b';
  }

  function exportUnit(element, fieldId) {
    if (fieldId === 'density') return element.phase === '气态' ? 'g/m³' : 'g/cm³';
    if (fieldId === 'mass') return 'g/mol';
    return FIELD_BY_ID.get(fieldId)?.unit || '';
  }

  const PAGE_WIDTH_PX = 2339;
  const PAGE_HEIGHT_PX = 1654;
  const PAGE_WIDTH_PT = 841.89;
  const PAGE_HEIGHT_PT = 595.28;
  const PDF_FONT_DATA = window.PDF_FONT_DATA || null;
  const PDF_FONT_SCALE = PAGE_WIDTH_PT / PAGE_WIDTH_PX;

  const state = {
    fields: [],
    palette: 'standard',
    unitFields: new Set(FIELDS.filter((field) => field.unit).map((field) => field.id)),
    hPosition: 'aboveLi',
    discovererMode: 'en',
    includeNotes: true,
    includeSample: true,
    includeHeader: true,
    keepMargins: true,
    customPdfPages: false,
    pdfPages: [],
    previewPage: 1,
    previewTotal: 0,
    layout: 'periodic',
    layoutTouched: false,
    onNotify: null,
    busy: false,
    previewToken: 0,
  };

  const dom = {};

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    dom.dialog = document.getElementById('exportDialog');
    dom.layoutSwitch = document.getElementById('layoutSwitch');
    dom.fieldChips = document.getElementById('exportFieldChips');
    dom.fieldCount = document.getElementById('exportFieldCount');
    dom.includeNotes = document.getElementById('includeNotes');
    dom.includeSample = document.getElementById('includeSample');
    dom.includeHeader = document.getElementById('includeHeader');
    dom.keepMargins = document.getElementById('keepMargins');
    dom.customPdfPages = document.getElementById('customPdfPages');
    dom.pdfPagesEditor = document.getElementById('pdfPagesEditor');
    dom.pdfPagesList = document.getElementById('pdfPagesList');
    dom.addPdfPageBtn = document.getElementById('addPdfPageBtn');
    dom.preview = document.getElementById('exportPreview');
    dom.previewMeta = document.getElementById('previewMeta');
    dom.previewLoading = document.getElementById('previewLoading');
    dom.previewFrame = document.getElementById('previewFrame');
    dom.previewPager = document.getElementById('previewPager');
    dom.previewPrev = document.getElementById('previewPrev');
    dom.previewNext = document.getElementById('previewNext');
    dom.previewPageInfo = document.getElementById('previewPageInfo');
    dom.status = document.getElementById('exportStatus');
    dom.pngBtn = document.getElementById('downloadPngBtn');
    dom.pdfBtn = document.getElementById('downloadPdfBtn');

    if (!dom.dialog) return;
    ensureSpectra();

    dom.layoutSwitch.addEventListener('click', (event) => {
      const button = event.target.closest('[data-layout]');
      if (!button) return;
      state.layoutTouched = true;
      setLayout(button.dataset.layout);
    });

    dom.pngBtn.addEventListener('click', () => downloadPNG());
    dom.pdfBtn.addEventListener('click', () => downloadPDF());
    dom.includeNotes?.addEventListener('change', () => {
      state.includeNotes = dom.includeNotes.checked;
      if (dom.dialog && dom.dialog.open) refreshPreview();
    });
    dom.includeSample?.addEventListener('change', () => {
      state.includeSample = dom.includeSample.checked;
      if (dom.dialog && dom.dialog.open) refreshPreview();
    });
    dom.includeHeader?.addEventListener('change', () => {
      state.includeHeader = dom.includeHeader.checked;
      if (dom.dialog && dom.dialog.open) refreshPreview();
    });
    dom.keepMargins?.addEventListener('change', () => {
      state.keepMargins = dom.keepMargins.checked;
      if (dom.dialog && dom.dialog.open) refreshPreview();
    });
    dom.customPdfPages?.addEventListener('change', () => {
      state.customPdfPages = dom.customPdfPages.checked;
      if (state.customPdfPages) {
        ensurePdfPages();
        state.previewPage = 1;
      }
      renderPdfPagesEditor();
      if (dom.dialog && dom.dialog.open) refreshPreview();
    });
    dom.addPdfPageBtn?.addEventListener('click', () => {
      state.pdfPages.push({ layout: state.layout, fields: state.fields.slice(), open: true });
      renderPdfPagesEditor();
      if (dom.dialog && dom.dialog.open) refreshPreview();
    });
    dom.pdfPagesList?.addEventListener('click', handlePdfPagesClick);
    dom.pdfPagesList?.addEventListener('change', handlePdfPagesChange);
    dom.previewPrev?.addEventListener('click', () => changePreviewPage(-1));
    dom.previewNext?.addEventListener('click', () => changePreviewPage(1));

    dom.dialog.addEventListener('close', () => {
      state.busy = false;
      dom.preview.removeAttribute('src');
      dom.previewLoading.hidden = false;
    });
  }

  async function open(options = {}) {
    if (!dom.dialog) return;
    const requested = Array.isArray(options.fields) ? options.fields : [];
    const valid = new Set(FIELDS.map((field) => field.id));
    state.fields = requested.filter((id) => valid.has(id));
    state.palette = options.palette && PALETTES[options.palette] ? options.palette : 'standard';
    state.hPosition = options.hPosition === 'top' ? 'top' : 'aboveLi';
    state.discovererMode = options.discovererMode === 'zh' || options.discovererMode === 'both'
      ? options.discovererMode
      : 'en';
    const unitValid = new Set(FIELDS.filter((field) => field.unit).map((field) => field.id));
    state.unitFields = Array.isArray(options.unitFields)
      ? new Set(options.unitFields.filter((id) => unitValid.has(id)))
      : new Set(unitValid);
    if (typeof options.includeNotes === 'boolean') state.includeNotes = options.includeNotes;
    if (dom.includeNotes) dom.includeNotes.checked = state.includeNotes;
    if (typeof options.includeSample === 'boolean') state.includeSample = options.includeSample;
    if (dom.includeSample) dom.includeSample.checked = state.includeSample;
    if (typeof options.includeHeader === 'boolean') state.includeHeader = options.includeHeader;
    if (dom.includeHeader) dom.includeHeader.checked = state.includeHeader;
    if (typeof options.keepMargins === 'boolean') state.keepMargins = options.keepMargins;
    if (dom.keepMargins) dom.keepMargins.checked = state.keepMargins;
    if (typeof options.customPdfPages === 'boolean') state.customPdfPages = options.customPdfPages;
    if (dom.customPdfPages) dom.customPdfPages.checked = state.customPdfPages;
    ensurePdfPages();
    state.previewPage = 1;
    state.onNotify = typeof options.onNotify === 'function' ? options.onNotify : null;
    if (!state.layoutTouched) state.layout = state.fields.length > 4 ? 'table' : 'periodic';
    setStatus('');
    renderFieldChips();
    renderPdfPagesEditor();
    setLayout(state.layout || 'periodic');
    if (!dom.dialog.open) dom.dialog.showModal();
    await refreshPreview();
  }

  function setLayout(layout) {
    if (layout !== 'periodic' && layout !== 'table') return;
    state.layout = layout;
    Array.from(dom.layoutSwitch.querySelectorAll('[data-layout]')).forEach((button) => {
      button.classList.toggle('is-active', button.dataset.layout === layout);
      button.setAttribute('aria-pressed', button.dataset.layout === layout ? 'true' : 'false');
    });
    if (dom.dialog && dom.dialog.open) refreshPreview();
  }

  function renderFieldChips() {
    const selected = state.fields.map((id) => FIELD_BY_ID.get(id)).filter(Boolean);
    dom.fieldCount.textContent = String(selected.length);
    dom.fieldChips.innerHTML = selected.length
      ? selected.map((field) => `<span class="export-chip">${escapeHtml(field.label)}</span>`).join('')
      : '<span class="export-chip">仅符号与原子序数</span>';
  }

  function ensurePdfPages() {
    const valid = new Set(FIELDS.map((field) => field.id));
    state.pdfPages = (state.pdfPages || [])
      .filter((page) => page && typeof page === 'object')
      .map((page) => ({
        layout: page.layout === 'table' ? 'table' : 'periodic',
        fields: (Array.isArray(page.fields) ? page.fields : []).filter((id) => valid.has(id)),
        open: page.open !== false,
      }));
    if (state.customPdfPages && !state.pdfPages.length) {
      state.pdfPages.push({ layout: state.layout, fields: state.fields.slice(), open: true });
    }
  }

  function renderPdfPagesEditor() {
    if (!dom.pdfPagesEditor || !dom.pdfPagesList) return;
    dom.pdfPagesEditor.hidden = !state.customPdfPages;
    if (dom.customPdfPages) dom.customPdfPages.checked = state.customPdfPages;
    if (!state.customPdfPages) return;
    ensurePdfPages();
    dom.pdfPagesList.innerHTML = state.pdfPages
      .map((page, index) => {
        const fieldGrid = FIELDS.map(
          (field) => `<label class="pdf-field">
            <input type="checkbox" data-page-field="${field.id}" ${page.fields.includes(field.id) ? 'checked' : ''}>
            <span>${escapeHtml(field.label)}</span>
          </label>`,
        ).join('');
        return `<div class="pdf-page-card${page.open ? ' is-open' : ''}" data-page-index="${index}">
          <div class="pdf-page-head">
            <span class="pdf-page-title">第 ${index + 1} 页</span>
            <select data-page-layout aria-label="第 ${index + 1} 页版式">
              <option value="periodic" ${page.layout === 'periodic' ? 'selected' : ''}>周期表</option>
              <option value="table" ${page.layout === 'table' ? 'selected' : ''}>数据表</option>
            </select>
            <button type="button" class="plain-btn pdf-page-fields-toggle" data-page-toggle-fields aria-expanded="${page.open}">字段 ${page.fields.length}</button>
            ${state.pdfPages.length > 1 ? '<button type="button" class="plain-btn pdf-page-remove" data-page-remove>移除</button>' : ''}
          </div>
          <div class="pdf-page-fields"${page.open ? '' : ' hidden'}>
            <div class="pdf-page-field-actions">
              <button type="button" data-page-fields-all>全选</button>
              <button type="button" data-page-fields-none>清空</button>
            </div>
            <div class="pdf-page-field-grid">${fieldGrid}</div>
          </div>
        </div>`;
      })
      .join('');
  }

  function handlePdfPagesClick(event) {
    const card = event.target.closest('.pdf-page-card');
    if (!card) return;
    const index = Number(card.dataset.pageIndex);
    const page = state.pdfPages[index];
    if (!page) return;
    if (event.target.closest('[data-page-toggle-fields]')) {
      page.open = !page.open;
      renderPdfPagesEditor();
      return;
    }
    if (event.target.closest('[data-page-remove]')) {
      if (state.pdfPages.length <= 1) return;
      state.pdfPages.splice(index, 1);
      renderPdfPagesEditor();
      if (dom.dialog && dom.dialog.open) refreshPreview();
      return;
    }
    if (event.target.closest('[data-page-fields-all]')) {
      page.fields = FIELDS.map((field) => field.id);
      renderPdfPagesEditor();
      if (dom.dialog && dom.dialog.open) refreshPreview();
      return;
    }
    if (event.target.closest('[data-page-fields-none]')) {
      page.fields = [];
      renderPdfPagesEditor();
      if (dom.dialog && dom.dialog.open) refreshPreview();
    }
  }

  function handlePdfPagesChange(event) {
    const card = event.target.closest('.pdf-page-card');
    if (!card) return;
    const index = Number(card.dataset.pageIndex);
    const page = state.pdfPages[index];
    if (!page) return;
    if (event.target.matches('[data-page-layout]')) {
      page.layout = event.target.value === 'table' ? 'table' : 'periodic';
      if (dom.dialog && dom.dialog.open) refreshPreview();
      return;
    }
    if (event.target.matches('[data-page-field]')) {
      const checked = new Set(
        Array.from(card.querySelectorAll('[data-page-field]:checked')).map((input) => input.dataset.pageField),
      );
      const order = page.fields.filter((id) => checked.has(id));
      FIELDS.forEach((field) => {
        if (checked.has(field.id) && !order.includes(field.id)) order.push(field.id);
      });
      page.fields = order;
      const toggle = card.querySelector('[data-page-toggle-fields]');
      if (toggle) toggle.textContent = `字段 ${page.fields.length}`;
      if (dom.dialog && dom.dialog.open) refreshPreview();
    }
  }

  async function refreshPreview() {
    if (!dom.dialog) return;
    const token = ++state.previewToken;
    dom.previewLoading.hidden = false;
    dom.preview.removeAttribute('src');
    dom.previewMeta.textContent = '生成中';
    await ensureFonts();
    await ensureSpectra();
    await nextFrame();
    if (token !== state.previewToken) return;

    try {
      if (state.customPdfPages && state.pdfPages.length) {
        const preview = renderPdfPreview(state.previewPage - 1);
        if (token !== state.previewToken) return;
        if (!preview) throw new Error('没有可预览的 PDF 页面');
        state.previewPage = preview.page;
        state.previewTotal = preview.total;
        dom.preview.src = preview.canvas.toDataURL('image/png');
        dom.previewMeta.textContent = `PDF 第 ${preview.page} / ${preview.total} 页`;
        updatePreviewPager(preview.total, preview.page);
        if (dom.previewFrame) dom.previewFrame.scrollTop = 0;
        dom.previewLoading.hidden = true;
        return;
      }
      state.previewTotal = 0;
      state.previewPage = 1;
      updatePreviewPager(0, 1);
      const canvas =
        state.layout === 'periodic'
          ? renderPeriodicPNG(state.fields, 1500)
          : renderDataTablePNG(state.fields, 1320);
      if (token !== state.previewToken) return;
      dom.preview.src = canvas.toDataURL('image/png');
      dom.previewMeta.textContent = `${canvas.width} × ${canvas.height}`;
      dom.previewLoading.hidden = true;
    } catch (error) {
      console.error(error);
      dom.previewMeta.textContent = '生成失败';
      setStatus('预览生成失败。', true);
      dom.previewLoading.hidden = true;
    }
  }

  /* --------------------------------------------------------------- downloads */

  async function downloadPNG() {
    if (state.busy) return;
    setBusy(true);
    setStatus('正在生成 PNG…');
    await ensureFonts();
    await ensureSpectra();
    await nextFrame();
    try {
      const canvas =
        state.layout === 'periodic'
          ? renderPeriodicPNG(state.fields, 2400)
          : renderDataTablePNG(state.fields, 2200);
      const blob = await canvasToBlob(canvas, 'image/png');
      downloadBlob(blob, `${fileStem()}-${dateStamp()}.png`);
      setStatus('PNG 已下载。');
      notify('PNG 已生成');
    } catch (error) {
      console.error(error);
      setStatus('PNG 生成失败。', true);
      notify('PNG 生成失败', true);
    } finally {
      setBusy(false);
    }
  }

  async function downloadPDF() {
    if (state.busy) return;
    setBusy(true);
    setStatus('正在生成 PDF…');
    await ensureFonts();
    await ensureSpectra();
    await nextFrame();
    try {
      const { specs, total } = buildPdfPageSpecs();
      const pdf = buildVectorPDF(specs, total);
      downloadBlob(new Blob([pdf], { type: 'application/pdf' }), `${fileStem()}-${dateStamp()}.pdf`);
      setStatus(`PDF 已下载（${total} 页，文本可选中）。`);
      notify(`PDF 已生成：${total} 页（文本）`);
    } catch (error) {
      console.error(error);
      setStatus('PDF 生成失败。', true);
      notify('PDF 生成失败', true);
    } finally {
      setBusy(false);
    }
  }

  function setBusy(busy) {
    state.busy = busy;
    [dom.pngBtn, dom.pdfBtn].forEach((button) => {
      if (button) button.disabled = busy;
    });
  }

  function setStatus(message, isError = false) {
    if (!dom.status) return;
    dom.status.textContent = message;
    dom.status.classList.toggle('is-error', Boolean(isError));
  }

  function notify(message, isError = false) {
    if (state.onNotify) state.onNotify(message, isError);
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  function canvasToBlob(canvas, type) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Canvas export failed'))), type);
    });
  }

  /* -------------------------------------------------------------- H sample */

  function exportChrome() {
    return { header: state.includeHeader !== false, trim: state.keepMargins === false };
  }

  function pageHeaderTop(u, trim) {
    return (trim ? 10 : 22) * u;
  }

  function pageContentTop(u, header, trim) {
    if (header) return (trim ? 82 : 94) * u;
    return (trim ? 10 : 22) * u;
  }

  function buildSampleLayout(width, u, fields) {
    const hydrogen = ELEMENTS.find((element) => element.z === 1);
    if (!hydrogen) return null;
    const mapW = 420 * u;
    const labelW = 110 * u;
    const rows = [
      { kind: 'title', h: 24 * u },
      { kind: 'stat', label: '原子序数', value: String(hydrogen.z), h: 20 * u },
      { kind: 'stat', label: '符号', value: hydrogen.symbol, h: 20 * u, bold: true },
    ];
    fields.forEach((id) => {
      const field = FIELD_BY_ID.get(id);
      if (!field) return;
      let rowH = 20 * u;
      if (id === 'valence') rowH = 22 * u;
      else if (id === 'oxidationStates') rowH = 24 * u;
      else if (id === 'emissionSpectrum') rowH = 30 * u;
      else if (id === 'discoverer') rowH = 24 * u;
      rows.push({ kind: 'field', id, label: field.label, h: rowH });
    });
    const mapH = rows.reduce((sum, row) => sum + row.h, 0);
    return {
      width,
      u,
      fields,
      hydrogen,
      mapW,
      labelW,
      rows,
      mapH,
      blockH: mapH,
    };
  }

  function drawSampleMapping(ctx, layout, mapX, top) {
    const { u, hydrogen, mapW, labelW, rows } = layout;
    let y = top;
    rows.forEach((row) => {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      if (row.kind === 'title') {
        ctx.fillStyle = INK;
        ctx.font = `700 ${14 * u}px ${FONT}`;
        ctx.fillText('H 样例', mapX, y + 3 * u);
        y += row.h;
        return;
      }

      const labelSize = 11 * u;
      ctx.fillStyle = MUTED;
      ctx.font = `400 ${labelSize}px ${FONT}`;
      ctx.fillText(row.label, mapX, y + (row.h - labelSize) / 2);

      const valueX = mapX + labelW;
      if (row.kind === 'stat') {
        const valueSize = row.bold ? 14 * u : 12.5 * u;
        ctx.fillStyle = INK;
        ctx.font = `${row.bold ? 700 : 400} ${valueSize}px ${FONT}`;
        ctx.fillText(row.value, valueX, y + (row.h - valueSize) / 2);
        y += row.h;
        return;
      }

      if (row.id === 'valence') {
        drawValenceTokens(ctx, hydrogen.valenceOrbitals || [], valueX, y + 4 * u, 12 * u, false, 'left');
      } else if (row.id === 'oxidationStates') {
        drawOxidationStates(ctx, hydrogen, valueX, y, 12 * u, {
          align: 'left',
          onColor: false,
          maxWidth: mapW - labelW,
          height: row.h,
        });
      } else if (row.id === 'emissionSpectrum') {
        drawSpectrum(ctx, hydrogen, valueX, y + 3 * u, Math.min(200 * u, mapW - labelW), 22 * u, u, false);
      } else {
        let value = exportValue(hydrogen, row.id);
        if (value !== null && value !== '' && state.unitFields.has(row.id)) {
          const unit = exportUnit(hydrogen, row.id);
          if (unit) value = `${value} ${unit}`;
        }
        const missing = value === null || value === '';
        const valueSize = 12.5 * u;
        ctx.fillStyle = missing ? MUTED : INK;
        ctx.font = `400 ${valueSize}px ${FONT}`;
        ctx.fillText(
          fitText(ctx, missing ? '—' : String(value), mapW - labelW),
          valueX,
          y + (row.h - valueSize) / 2,
        );
      }
      y += row.h;
    });
  }

  function drawSampleBlock(ctx, layout, top) {
    const startX = Math.max(48 * layout.u, (layout.width - layout.mapW) / 2);
    drawSampleMapping(ctx, layout, startX, top);
  }

  function drawSampleInGap(ctx, layout, geometry) {
    const beRight = xForGroup(geometry, 2) + geometry.cellW;
    const bLeft = xForGroup(geometry, 13);
    const centerX = (beRight + bLeft) / 2;
    const gapTop = geometry.rowsTop + geometry.cellH + geometry.gap;
    const gapH = geometry.cellH * 2 + geometry.gap;
    const top = gapTop + Math.max(0, (gapH - layout.mapH) / 2);
    drawSampleMapping(ctx, layout, centerX - layout.mapW / 2, top);
  }

  /* ------------------------------------------------------------- periodic PNG */

  function renderPeriodicPNG(fields, width) {
    const u = width / 2400;
    const { header, trim } = exportChrome();
    const headerTop = pageHeaderTop(u, trim);
    const contentTop = pageContentTop(u, header, trim);
    const sampleLayout = state.includeSample ? buildSampleLayout(width, u, fields) : null;
    const geometry = periodicGeometry(width, fields, { contentTop, hTopEnabled: true });
    const rows = periodicRows('all');
    const contentHeight = periodicContentHeight(geometry, rows);
    const contentBottom = geometry.rowsTop + contentHeight;
    const notesLayout = state.includeNotes ? buildNotesLayout(width, u) : null;
    const notesHeight = notesLayout ? notesBlockHeight(notesLayout, u) : 0;
    const height = trim
      ? (notesLayout ? contentBottom + 42 * u + notesHeight : contentBottom + 24 * u) + 34 * u
      : contentBottom + 66 * u + (notesLayout ? notesHeight + 16 * u : 0);

    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    drawPaper(ctx, width, height);
    if (header) drawHeader(ctx, width, fields, u, '元素周期表', '118 元素', headerTop);
    if (sampleLayout) drawSampleInGap(ctx, sampleLayout, geometry);
    drawTopH(ctx, width, geometry, fields);
    const bottom = drawPeriodicRows(ctx, geometry, rows, fields);
    drawLegend(ctx, geometry.margin, bottom + 14 * u, width - geometry.margin * 2, u);
    if (notesLayout) {
      drawNotesBlock(ctx, geometry.margin, contentBottom + 42 * u, width - geometry.margin * 2, notesLayout, u);
    }
    drawFooter(ctx, width, height, u, notesLayout ? '缺失实验值以 — 表示；含数据说明' : '缺失实验值以 — 表示', 1, 1);
    return canvas;
  }

  function periodicRows(which) {
    const raw = which === 'all' ? [1, 2, 3, 4, 5, 6, 7, 'lan', 'act'] : which;
    return raw.map((row) => (typeof row === 'number' ? { type: 'main', period: row } : { type: 'fblock', block: row }));
  }

  const CELL_SYMBOL_SIZE = 34;
  const CELL_NUMBER_SIZE = 11;
  const CELL_VALUE_SIZE = 12.5;

  function fieldLineHeight(id, u) {
    if (id === 'name') return 18.4 * u;
    if (id === 'emissionSpectrum') return 26 * u;
    if (id === 'valence') return 19 * u;
    if (id === 'oxidationStates') return 15.5 * u;
    if (id === 'discoverer') return (state.discovererMode === 'both' ? 52 : 34) * u;
    return 15.5 * u;
  }

  function discovererText(element, mode = state.discovererMode) {
    const en = element.discoverer || '';
    const zh = element.discovererZh || '';
    if (mode === 'zh') return zh || en;
    if (mode === 'both') return zh ? `${en} / ${zh}` : en;
    return en;
  }

  function periodicGeometry(width, fields, options = {}) {
    const u = width / 2400;
    const margin = 48 * u;
    const labelW = 22 * u;
    const gap = 3 * u;
    const cellW = (width - margin * 2 - labelW - gap * 18) / 18;
    const contentHeight =
      8 + CELL_SYMBOL_SIZE * 1.15 + fields.reduce((sum, id) => sum + fieldLineHeight(id, 1), 0) + 8;
    const cellH = fields.length <= 1 ? cellW : Math.max(cellW, contentHeight * u);
    const hTop = options.contentTop ?? 94 * u;
    const topH = state.hPosition === 'top' && options.hTopEnabled !== false;
    const rowsTop = topH ? hTop + cellH + 18 * u : hTop;
    return {
      u,
      margin,
      labelW,
      gap,
      cellW,
      cellH,
      hTop,
      topH,
      rowsTop,
    };
  }

  function periodicContentHeight(geometry, rows) {
    const fblocks = rows.filter((row) => row.type === 'fblock');
    const gap = fblocks.length ? 10 * geometry.u : 0;
    return rows.length * geometry.cellH + (rows.length - 1) * geometry.gap + gap;
  }

  function xForGroup(geometry, group) {
    return geometry.margin + geometry.labelW + geometry.gap + (group - 1) * (geometry.cellW + geometry.gap);
  }

  function drawTopH(ctx, width, geometry, fields) {
    if (!geometry.topH) return;
    const hydrogen = ELEMENTS.find((element) => element.z === 1);
    if (!hydrogen) return;
    const x = (width - geometry.cellW) / 2;
    drawElementCell(ctx, hydrogen, x, geometry.hTop, geometry.cellW, geometry.cellH, fields, geometry.u);
  }

  function drawPeriodicRows(ctx, geometry, rows, fields) {
    const normalized = rows.map((row) => (typeof row === 'number' ? { type: 'main', period: row } : row));
    const { u, margin, labelW, cellW, cellH, gap } = geometry;
    let y = geometry.rowsTop;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = MUTED;
    ctx.font = `400 ${8.5 * u}px ${FONT}`;
    for (let group = 1; group <= 18; group += 1) {
      ctx.fillText(String(group), xForGroup(geometry, group) + cellW / 2, y - 7 * u);
    }

    normalized.forEach((row, index) => {
      if (row.type === 'fblock' && index > 0 && normalized[index - 1].type === 'main') y += 10 * u;

      if (row.type === 'main') {
        ctx.fillStyle = MUTED;
        ctx.font = `400 ${8.5 * u}px ${FONT}`;
        ctx.fillText(String(row.period), margin + labelW / 2, y + cellH / 2);
        for (let group = 1; group <= 18; group += 1) {
          const x = xForGroup(geometry, group);
          const element = MAIN_LOOKUP.get(`${row.period}:${group}`);
          if (element && !(element.z === 1 && state.hPosition === 'top')) {
            drawElementCell(ctx, element, x, y, cellW, cellH, fields, u);
          } else if (element) {
            /* H is rendered above the grid in top-position mode. */
          } else if (row.period === 6 && group === 3) {
            drawPlaceholder(ctx, x, y, cellW, cellH, '57–71', '镧系', u);
          } else if (row.period === 7 && group === 3) {
            drawPlaceholder(ctx, x, y, cellW, cellH, '89–103', '锕系', u);
          }
        }
      } else {
        const labelWidth = labelW + (cellW + gap) * 2;
        ctx.fillStyle = MUTED;
        ctx.font = `400 ${10.5 * u}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(row.block === 'lan' ? '镧系' : '锕系', margin + labelWidth / 2, y + cellH / 2 - 7 * u);
        ctx.fillText(row.block === 'lan' ? '57–71' : '89–103', margin + labelWidth / 2, y + cellH / 2 + 7 * u);
        const elements = row.block === 'lan' ? FBLOCK_LAN : FBLOCK_ACT;
        elements.forEach((element, elementIndex) => {
          drawElementCell(ctx, element, xForGroup(geometry, 4 + elementIndex), y, cellW, cellH, fields, u);
        });
      }

      y += cellH + gap;
    });

    return y - gap;
  }

  function fitText(ctx, text, maxWidth) {
    let output = String(text);
    if (ctx.measureText(output).width <= maxWidth) return output;
    while (output.length > 1 && ctx.measureText(`${output}…`).width > maxWidth) output = output.slice(0, -1);
    return `${output}…`;
  }

  function wrapTextLines(ctx, text, maxWidth) {
    const raw = String(text ?? '').replace(/\s+/g, ' ').trim();
    if (!raw) return [''];
    const lines = [];
    let line = '';
    const flush = () => {
      if (line) {
        lines.push(line.replace(/\s+$/, ''));
        line = '';
      }
    };
    const appendWord = (word) => {
      if (!word) return;
      if (ctx.measureText(line + word).width <= maxWidth) {
        line += word;
        return;
      }
      if (line) {
        flush();
        if (ctx.measureText(word).width <= maxWidth) {
          line = word;
          return;
        }
      }
      let chunk = '';
      for (const ch of Array.from(word)) {
        if (chunk && ctx.measureText(chunk + ch).width > maxWidth) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      line = chunk;
    };
    raw.split(' ').forEach((word, index) => {
      if (index === 0) {
        appendWord(word);
        return;
      }
      const withSpace = ` ${word}`;
      if (ctx.measureText(line + withSpace).width <= maxWidth) {
        line += withSpace;
        return;
      }
      if (line) {
        flush();
        if (ctx.measureText(word).width <= maxWidth) {
          line = word;
          return;
        }
      }
      let chunk = '';
      for (const ch of Array.from(word)) {
        if (chunk && ctx.measureText(chunk + ch).width > maxWidth) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      line = chunk;
    });
    flush();
    if (!lines.length) lines.push('');
    return lines;
  }

  function drawDiscovererCell(ctx, element, centerX, top, width, height, u) {
    const text = discovererText(element) || '—';
    const twoLang = state.discovererMode === 'both';
    const maxLines = twoLang ? 5 : 3;
    let size = 9.5 * u;
    let lines = [];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    for (let attempt = 0; attempt < 7; attempt += 1) {
      ctx.font = `400 ${size}px ${FONT}`;
      lines = wrapTextLines(ctx, text, width);
      if (lines.length <= maxLines) break;
      size = Math.max(7.2 * u, size * 0.92);
    }
    const lineHeight = size * 1.2;
    const total = lines.length * lineHeight;
    let y = top + Math.max(0, (height - total) / 2);
    lines.forEach((line) => {
      ctx.fillText(line, centerX, y);
      y += lineHeight;
    });
  }

  function drawDiscovererInTable(ctx, element, x, rowY, width, height, u) {
    const text = discovererText(element) || '—';
    const twoLang = state.discovererMode === 'both';
    const maxLines = twoLang ? 4 : 3;
    let size = 9.5 * u;
    let lines = [];
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = INK;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      ctx.font = `400 ${size}px ${FONT}`;
      lines = wrapTextLines(ctx, text, width);
      if (lines.length <= maxLines) break;
      size = Math.max((twoLang ? 6.4 : 7.2) * u, size * 0.92);
    }
    const lineHeight = size * 1.2;
    const total = lines.length * lineHeight;
    let y = rowY + Math.max(0, (height - total) / 2);
    lines.forEach((line) => {
      ctx.fillText(line, x, y);
      y += lineHeight;
    });
  }

  /* --------------------------------------------------------- data notes */

  let notesMeasureCtx = null;

  function notesContext() {
    if (!notesMeasureCtx) notesMeasureCtx = createCanvas(8, 8).getContext('2d');
    return notesMeasureCtx;
  }

  function buildNotesLayout(width, u) {
    const ctx = notesContext();
    const margin = 48 * u;
    const contentWidth = width - margin * 2;
    const titleSize = 24 * u;
    const dateSize = 11 * u;
    const sectionSize = 18 * u;
    const labelSize = 14 * u;
    const bodySize = 14 * u;
    const lineH = 22 * u;
    const nameLineH = 21 * u;
    const headingH = 36 * u;
    const itemGap = 11 * u;
    const titleH = 66 * u;
    const labelW = 180 * u;

    ctx.font = `700 ${labelSize}px ${FONT}`;
    const sourceItems = (META.sources || []).map((source, index) => {
      ctx.font = `700 ${labelSize}px ${FONT}`;
      const nameLines = wrapTextLines(ctx, `${index + 1}. ${source.name}`, contentWidth);
      ctx.font = `400 ${bodySize}px ${FONT}`;
      const usedLines = wrapTextLines(ctx, source.used || '', contentWidth - 18 * u);
      return {
        nameLines,
        usedLines,
        height: nameLines.length * nameLineH + 2 * u + usedLines.length * lineH,
      };
    });
    const sourcesHeight = headingH + sourceItems.reduce((sum, item) => sum + item.height + itemGap, 0);

    ctx.font = `400 ${bodySize}px ${FONT}`;
    const missingLines = wrapTextLines(ctx, META.missingPolicy || '实验值缺失时显示 —。', contentWidth);
    const missingHeight = headingH + missingLines.length * lineH + 6 * u;

    const definitionEntries = Object.entries(META.definitions || {});
    const definitionRows = definitionEntries.map(([key, text]) => {
      const label = FIELD_BY_ID.get(key)?.label || key;
      ctx.font = `700 ${labelSize}px ${FONT}`;
      const labelLines = wrapTextLines(ctx, label, labelW);
      ctx.font = `400 ${bodySize}px ${FONT}`;
      const textLines = wrapTextLines(ctx, text, contentWidth - labelW - 14 * u);
      return {
        labelLines,
        textLines,
        height: Math.max(labelLines.length, textLines.length) * lineH,
      };
    });
    const definitionsHeight =
      headingH + definitionRows.reduce((sum, row) => sum + row.height + itemGap, 0);

    return {
      margin,
      contentWidth,
      titleSize,
      dateSize,
      sectionSize,
      labelSize,
      bodySize,
      lineH,
      nameLineH,
      headingH,
      itemGap,
      titleH,
      labelW,
      sourceItems,
      sourcesHeight,
      missingLines,
      missingHeight,
      definitionRows,
      definitionsHeight,
    };
  }

  function notesBlockHeight(layout, u) {
    return (
      layout.titleH +
      layout.sourcesHeight +
      16 * u +
      layout.missingHeight +
      24 * u +
      layout.definitionsHeight
    );
  }
  function drawNotesHeading(ctx, x, y, width, layout, u, rightText = '') {
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${layout.titleSize}px ${FONT}`;
    ctx.fillText('数据来源与口径', x, y);
    ctx.fillStyle = MUTED;
    ctx.font = `400 ${layout.dateSize}px ${FONT}`;
    ctx.fillText(`数据核验日期：${META.generatedAt || '2026-12-19'}`, x, y + 30 * u);
    if (rightText) {
      ctx.textAlign = 'right';
      ctx.font = `500 ${10 * u}px ${FONT}`;
      ctx.fillText(rightText, x + width, y + 3 * u);
    }
    ctx.strokeStyle = LINE;
    ctx.lineWidth = Math.max(1, u);
    ctx.beginPath();
    ctx.moveTo(x, y + 50 * u);
    ctx.lineTo(x + width, y + 50 * u);
    ctx.stroke();
    return y + layout.titleH;
  }

  function drawSourcesSection(ctx, x, y, layout, u) {
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${layout.sectionSize}px ${FONT}`;
    ctx.fillText('数据来源', x, y);
    y += layout.headingH;
    layout.sourceItems.forEach((item) => {
      ctx.fillStyle = INK;
      ctx.font = `700 ${layout.labelSize}px ${FONT}`;
      item.nameLines.forEach((line) => {
        ctx.fillText(line, x, y);
        y += layout.nameLineH;
      });
      y += 2 * u;
      ctx.fillStyle = MUTED;
      ctx.font = `400 ${layout.bodySize}px ${FONT}`;
      item.usedLines.forEach((line) => {
        ctx.fillText(line, x + 18 * u, y);
        y += layout.lineH;
      });
      y += layout.itemGap;
    });
    return y;
  }

  function drawMissingSection(ctx, x, y, layout, u) {
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${layout.sectionSize}px ${FONT}`;
    ctx.fillText('缺失值与预测值', x, y);
    y += layout.headingH;
    ctx.fillStyle = MUTED;
    ctx.font = `400 ${layout.bodySize}px ${FONT}`;
    layout.missingLines.forEach((line) => {
      ctx.fillText(line, x, y);
      y += layout.lineH;
    });
    return y + 6 * u;
  }

  function drawDefinitionsSection(ctx, x, y, layout, u) {
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${layout.sectionSize}px ${FONT}`;
    ctx.fillText('字段口径', x, y);
    y += layout.headingH;
    layout.definitionRows.forEach((row) => {
      ctx.fillStyle = INK;
      ctx.font = `700 ${layout.labelSize}px ${FONT}`;
      row.labelLines.forEach((line, index) => {
        ctx.fillText(line, x, y + index * layout.lineH);
      });
      ctx.fillStyle = MUTED;
      ctx.font = `400 ${layout.bodySize}px ${FONT}`;
      row.textLines.forEach((line, index) => {
        ctx.fillText(line, x + layout.labelW + 14 * u, y + index * layout.lineH);
      });
      y += row.height + layout.itemGap;
    });
    return y;
  }

  function drawNotesBlock(ctx, x, y, width, layout, u) {
    let cursor = drawNotesHeading(ctx, x, y, width, layout, u);
    cursor = drawSourcesSection(ctx, x, cursor, layout, u);
    cursor += 16 * u;
    cursor = drawMissingSection(ctx, x, cursor, layout, u);
    cursor += 24 * u;
    cursor = drawDefinitionsSection(ctx, x, cursor, layout, u);
    return cursor;
  }

  function drawNotesPage(ctx, width, height, u, layout, kind, page, pageCount, top = 48 * u) {
    drawPaper(ctx, width, height);
    let cursor = drawNotesHeading(ctx, layout.margin, top, width - layout.margin * 2, layout, u, '附录');
    if (kind === 'sources') {
      cursor = drawSourcesSection(ctx, layout.margin, cursor, layout, u);
      cursor += 16 * u;
      cursor = drawMissingSection(ctx, layout.margin, cursor, layout, u);
    } else {
      cursor = drawDefinitionsSection(ctx, layout.margin, cursor, layout, u);
    }
    drawFooter(ctx, width, height, u, '数据说明', page, pageCount);
    return cursor;
  }

  function drawOxidationStates(ctx, element, x, y, size, options = {}) {
    const { align = 'left', onColor = false, maxWidth = Infinity, height = 0 } = options;
    const states = element.oxidationStates || [];
    const common = element.mostCommonOxidationState;
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.lineJoin = 'round';

    if (!states.length) {
      ctx.fillStyle = onColor ? 'rgba(255,255,255,0.52)' : MUTED;
      ctx.font = `400 ${size}px ${FONT}`;
      ctx.textAlign = align;
      const drawY = height ? y + (height - size) / 2 : y;
      ctx.fillText('—', x, drawY);
      ctx.restore();
      return;
    }

    const many = states.length >= 5;
    let fs = many
      ? size * (states.length >= 7 ? 0.78 : states.length >= 6 ? 0.9 : 1.08)
      : size;
    const gapFactor = many ? (states.length >= 7 ? 0.28 : states.length >= 6 ? 0.32 : 0.42) : 0.24;
    const gap = () => fs * gapFactor;
    const measure = (currentSize) => {
      let total = 0;
      states.forEach((state, index) => {
        ctx.font = `${state === common ? 700 : 400} ${currentSize}px ${FONT}`;
        total += ctx.measureText(state).width;
        if (index) total += gap();
      });
      return total;
    };
    const minSize = many ? size * 0.32 : size * 0.7;
    while (measure(fs) > maxWidth && fs > minSize) fs *= 0.94;

    const lineHeight = fs * 1.15;
    const drawY = height ? y + Math.max(0, (height - lineHeight) / 2) : y;
    const totalWidth = measure(fs);
    let cursor = align === 'center' ? x - totalWidth / 2 : align === 'right' ? x - totalWidth : x;
    const mainColor = onColor ? '#fef08a' : '#b45309';

    states.forEach((state, index) => {
      const isMain = state === common;
      ctx.font = `${isMain ? 700 : 400} ${fs}px ${FONT}`;
      const stateWidth = ctx.measureText(state).width;
      ctx.fillStyle = isMain ? mainColor : onColor ? '#ffffff' : INK;
      ctx.fillText(state, cursor, drawY);
      if (isMain && !onColor) {
        ctx.strokeStyle = mainColor;
        ctx.lineWidth = Math.max(1, fs * 0.08);
        ctx.beginPath();
        ctx.moveTo(cursor, drawY + fs * 1.05);
        ctx.lineTo(cursor + stateWidth, drawY + fs * 1.05);
        ctx.stroke();
      }
      cursor += stateWidth + (index < states.length - 1 ? gap() : 0);
    });
    ctx.restore();
  }

  function drawSpectrum(ctx, element, x, y, w, h, u, onColor) {
    const image = SPECTRA.get(element.z);
    ctx.save();
    if (!image) {
      ctx.fillStyle = onColor ? 'rgba(255,255,255,0.52)' : MUTED;
      ctx.font = `400 ${10.5 * u}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('—', x + w / 2, y + h / 2);
      ctx.restore();
      return;
    }
    ctx.fillStyle = '#000000';
    ctx.fillRect(x, y, w, h);
    ctx.drawImage(image, x, y, w, h);
    ctx.restore();
  }

  function drawElementCell(ctx, element, x, y, w, h, fields, u) {
    ctx.fillStyle = categoryColor(element.category);
    ctx.fillRect(x, y, w, h);

    const numSize = CELL_NUMBER_SIZE * u;
    const symSize = CELL_SYMBOL_SIZE * u;
    const valueSize = CELL_VALUE_SIZE * u;
    const contentH = symSize * 1.15 + fields.reduce((sum, id) => sum + fieldLineHeight(id, u), 0);
    let cy = y + (h - contentH) / 2;
    const cx = x + w / 2;

    // Atomic number in the top-left corner.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = `400 ${numSize}px ${FONT}`;
    const zText = String(element.z) + (element.predicted ? '†' : '');
    ctx.fillText(zText, x + 6 * u, y + 5 * u);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${symSize}px ${FONT}`;
    ctx.fillText(element.symbol, cx, cy);
    cy += symSize * 1.15;

    fields.forEach((id) => {
      if (id === 'name') {
        ctx.fillStyle = '#ffffff';
        ctx.font = `400 ${15 * u}px ${FONT}`;
        ctx.fillText(fitText(ctx, element.nameZh, w - 12 * u), cx, cy);
        cy += 18.4 * u;
        return;
      }
      if (id === 'nameEn') {
        ctx.fillStyle = '#ffffff';
        ctx.font = `400 ${11.5 * u}px ${FONT}`;
        ctx.fillText(fitText(ctx, element.nameEn, w - 12 * u), cx, cy);
        cy += 15.5 * u;
        return;
      }
      if (id === 'valence') {
        drawValenceTokens(ctx, element.valenceOrbitals || [], cx, cy + 3 * u, valueSize);
        cy += 19 * u;
        return;
      }
      if (id === 'oxidationStates') {
        drawOxidationStates(ctx, element, cx, cy, valueSize, {
          align: 'center',
          onColor: true,
          maxWidth: w - 8 * u,
          height: 15.5 * u,
        });
        cy += 15.5 * u;
        return;
      }
      if (id === 'emissionSpectrum') {
        drawSpectrum(ctx, element, x + 8 * u, cy + 2 * u, w - 16 * u, 20 * u, u, true);
        cy += 26 * u;
        return;
      }
      if (id === 'discoverer') {
        const discovererHeight = fieldLineHeight('discoverer', u);
        drawDiscovererCell(ctx, element, cx, cy, w - 12 * u, discovererHeight, u);
        cy += discovererHeight;
        return;
      }
      let value = exportValue(element, id);
      if (value !== null && value !== '' && state.unitFields.has(id)) {
        const unit = exportUnit(element, id);
        if (unit) value = `${value} ${unit}`;
      }
      const missing = value === null || value === '';
      const valueColor = missing ? 'rgba(255,255,255,0.52)' : '#ffffff';
      drawFitted(
        ctx,
        missing ? '—' : String(value),
        cx,
        cy,
        w - 12 * u,
        valueSize,
        9.6 * u,
        valueColor,
        'center',
      );
      cy += 15.5 * u;
    });
  }

  function drawValenceTokens(ctx, orbitals, centerX, top, baseSize, onColor = true, align = 'center') {
    const countSize = baseSize * 0.62;
    const parts = orbitals.map((item) => ({
      text: item.orbital,
      size: baseSize,
      count: String(item.count),
    }));
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    let total = 0;
    parts.forEach((part) => {
      ctx.font = `400 ${part.size}px ${FONT}`;
      total += ctx.measureText(part.text).width;
      ctx.font = `400 ${countSize}px ${FONT}`;
      total += ctx.measureText(part.count).width + baseSize * 0.06;
    });
    let x = align === 'left' ? centerX : centerX - total / 2;
    ctx.fillStyle = onColor ? '#ffffff' : INK;
    parts.forEach((part) => {
      ctx.font = `400 ${part.size}px ${FONT}`;
      ctx.fillText(part.text, x, top);
      x += ctx.measureText(part.text).width + baseSize * 0.06;
      ctx.font = `400 ${countSize}px ${FONT}`;
      ctx.fillText(part.count, x, top - baseSize * 0.3);
      x += ctx.measureText(part.count).width;
    });
    ctx.restore();
  }

  function drawPlaceholder(ctx, x, y, w, h, range, label, u) {
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#374151';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `400 ${11.5 * u}px ${FONT}`;
    ctx.fillText(range, x + w / 2, y + h / 2 - 7 * u);
    ctx.fillStyle = MUTED;
    ctx.font = `400 ${10.5 * u}px ${FONT}`;
    ctx.fillText(label, x + w / 2, y + h / 2 + 7 * u);
  }

  /* -------------------------------------------------------------- data table */

  function tableColumns(fields) {
    const columns = [
      { id: 'z', label: 'Z', sub: '原子序数', weight: 0.5, align: 'center' },
      { id: 'symbol', label: '符号', sub: 'Symbol', weight: 0.65, align: 'center' },
    ];
    fields.forEach((id) => {
      const field = FIELD_BY_ID.get(id);
      if (!field) return;
      columns.push({
        id,
        label: field.label,
        sub: state.unitFields.has(id) ? field.unit || '' : '',
        weight: columnWeight(id),
        align:
          id === 'name' ||
          id === 'nameEn' ||
          id === 'discovered' ||
          id === 'valence' ||
          id === 'oxidationStates' ||
          id === 'discoverer' ||
          id === 'emissionSpectrum' ||
          id === 'crystalStructure'
            ? 'left'
            : 'right',
      });
    });
    return columns;
  }

  function columnWeight(id) {
    return {
      name: 0.9,
      nameEn: 1.3,
      mass: 1.2,
      valence: 1.45,
      electronegativity: 0.95,
      density: 1.0,
      atomicRadius: 0.9,
      vdwRadius: 0.95,
      covalentRadius: 0.95,
      thermalConductivity: 1.1,
      mohs: 0.8,
      meltingPoint: 0.85,
      boilingPoint: 0.85,
      discovered: 0.8,
      oxidationStates: 1.5,
      ionizationEnergy: 1.0,
      crystalStructure: 1.3,
      latticeConstant: 0.9,
      discoverer: 1.6,
      emissionSpectrum: 1.8,
    }[id] || 1;
  }

  function tableGeometry(width, fields, options = {}) {
    const u = width / 2200;
    const margin = 48 * u;
    const columns = tableColumns(fields);
    const totalWeight = columns.reduce((sum, column) => sum + column.weight, 0);
    let cursor = margin;
    const available = width - margin * 2;
    columns.forEach((column) => {
      column.width = (column.weight / totalWeight) * available;
      column.x = cursor;
      cursor += column.width;
    });
    const sampleHeight = options.sampleHeight || 0;
    return {
      u,
      margin,
      width,
      columns,
      tableTop: (options.contentTop ?? 94 * u) + (sampleHeight ? sampleHeight + 18 * u : 0),
      headerH: 44 * u,
      rowH: 36 * u,
    };
  }

  function renderDataTablePNG(fields, width) {
    const u = width / 2200;
    const { header, trim } = exportChrome();
    const headerTop = pageHeaderTop(u, trim);
    const contentTop = pageContentTop(u, header, trim);
    const sampleLayout = state.includeSample ? buildSampleLayout(width, u, fields) : null;
    const geometry = tableGeometry(width, fields, {
      contentTop,
      sampleHeight: sampleLayout ? sampleLayout.mapH : 0,
    });
    const { columns, tableTop, headerH, rowH, margin } = geometry;
    const tableBottom = tableTop + headerH + ELEMENTS.length * rowH;
    const notesLayout = state.includeNotes ? buildNotesLayout(width, u) : null;
    const notesHeight = notesLayout ? notesBlockHeight(notesLayout, u) : 0;
    const notesBottom = tableBottom + 30 * u + notesHeight;
    const height = trim
      ? (notesLayout ? notesBottom : tableBottom) + 34 * u
      : tableBottom + 45 * u + (notesLayout ? notesHeight + 16 * u : 0);
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    drawPaper(ctx, width, height);
    if (header) drawHeader(ctx, width, fields, u, '元素数据表', '118 元素', headerTop);
    if (sampleLayout) drawSampleBlock(ctx, sampleLayout, contentTop);
    drawTablePage(ctx, width, tableTop, columns, ELEMENTS, u, { headerH, rowH, margin });
    if (notesLayout) {
      drawNotesBlock(ctx, margin, tableBottom + 30 * u, width - margin * 2, notesLayout, u);
    }
    drawFooter(ctx, width, height, u, notesLayout ? '缺失实验值以 — 表示；含数据说明' : '缺失实验值以 — 表示', 1, 1);
    return canvas;
  }

  function drawTablePage(ctx, width, y, columns, rows, u, options) {
    const { headerH, rowH, margin } = options;
    const tableWidth = width - margin * 2;

    ctx.fillStyle = LIGHT;
    ctx.fillRect(margin, y, tableWidth, headerH);
    ctx.strokeStyle = LINE;
    ctx.lineWidth = Math.max(1, u);
    ctx.strokeRect(margin, y, tableWidth, headerH);

    ctx.textBaseline = 'middle';
    columns.forEach((column) => {
      const align = column.align === 'right' ? 'right' : column.align === 'center' ? 'center' : 'left';
      const x =
        align === 'right'
          ? column.x + column.width - 6 * u
          : align === 'center'
            ? column.x + column.width / 2
            : column.x + 6 * u;
      ctx.textAlign = align;
      ctx.fillStyle = INK;
      ctx.font = `500 ${12 * u}px ${FONT}`;
      ctx.fillText(column.label, x, y + headerH * 0.36);
      if (column.sub) {
        ctx.fillStyle = MUTED;
        ctx.font = `400 ${8 * u}px ${FONT}`;
        ctx.fillText(column.sub, x, y + headerH * 0.7);
      }
    });

    rows.forEach((element, index) => {
      const rowY = y + headerH + index * rowH;
      if (index % 2 === 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(margin, rowY, tableWidth, rowH);
      }
      ctx.strokeStyle = LINE;
      ctx.lineWidth = Math.max(1, 0.8 * u);
      ctx.beginPath();
      ctx.moveTo(margin, rowY + rowH);
      ctx.lineTo(margin + tableWidth, rowY + rowH);
      ctx.stroke();

      columns.forEach((column) => {
        const value = dataTableValue(element, column.id);
        const missing = value === null || value === '';
        const align = column.align === 'right' ? 'right' : column.align === 'center' ? 'center' : 'left';
        const x =
          align === 'right'
            ? column.x + column.width - 6 * u
            : align === 'center'
              ? column.x + column.width / 2
              : column.x + 6 * u;
        ctx.fillStyle = missing ? MUTED : INK;
        if (column.id === 'symbol') {
          ctx.font = `700 ${14 * u}px ${FONT}`;
        } else if (column.id === 'z') {
          ctx.font = `400 ${11 * u}px ${FONT}`;
        } else {
          ctx.font = `400 ${11.5 * u}px ${FONT}`;
        }
        if (column.id === 'valence') {
          drawValenceTokens(ctx, element.valenceOrbitals || [], x, rowY + rowH / 2 - 6 * u, 11.5 * u, false, 'left');
        } else if (column.id === 'oxidationStates') {
          drawOxidationStates(ctx, element, x, rowY, 11.5 * u, {
            align: 'left',
            onColor: false,
            maxWidth: column.width - 8 * u,
            height: rowH,
          });
        } else if (column.id === 'emissionSpectrum') {
          drawSpectrum(ctx, element, x, rowY + rowH / 2 - 11 * u, column.width - 12 * u, 22 * u, u, false);
        } else if (column.id === 'discoverer') {
          drawDiscovererInTable(ctx, element, x, rowY, column.width - 12 * u, rowH, u);
        } else {
          ctx.textAlign = align;
          ctx.textBaseline = 'middle';
          ctx.fillText(fitText(ctx, missing ? '—' : String(value), column.width - 12 * u), x, rowY + rowH / 2);
        }
      });
    });

    ctx.strokeStyle = LINE;
    ctx.lineWidth = Math.max(1, u);
    ctx.strokeRect(margin, y, tableWidth, headerH + rows.length * rowH);
  }

  function dataTableValue(element, id) {
    if (id === 'z') return String(element.z);
    if (id === 'symbol') return element.symbol;
    return exportValue(element, id);
  }

  /* -------------------------------------------------------------- formatting */

  function exportValue(element, fieldId) {
    switch (fieldId) {
      case 'name':
        return element.nameZh;
      case 'nameEn':
        return element.nameEn;
      case 'mass':
        return element.mass;
      case 'valence':
        return element.valenceConfig;
      case 'electronegativity':
        return number(element.electronegativity, 2);
      case 'density':
        return densityValue(element);
      case 'atomicRadius':
        return int(element.atomicRadius);
      case 'vdwRadius':
        return int(element.vdwRadius);
      case 'covalentRadius':
        return int(element.covalentRadius);
      case 'thermalConductivity':
        return number(element.thermalConductivity, 4);
      case 'mohs':
        return number(element.mohs, 2);
      case 'meltingPoint':
        return number(element.meltingPoint, 1);
      case 'boilingPoint':
        return number(element.boilingPoint, 1);
      case 'discovered':
        return element.discovered && element.discovered !== '—' ? element.discovered : null;
      case 'oxidationStates':
        return element.oxidationStates && element.oxidationStates.length ? element.oxidationStates.join(' ') : null;
      case 'ionizationEnergy':
        return number(element.ionizationEnergy, 3);
      case 'crystalStructure':
        return element.crystalStructure || null;
      case 'latticeConstant':
        return number(element.latticeConstant, 3);
      case 'discoverer':
        return discovererText(element) || null;
      case 'emissionSpectrum':
        return element.emissionSpectrum ? '光谱图' : null;
      default:
        return null;
    }
  }

  function densityValue(element) {
    if (element.density === null || element.density === undefined) return null;
    const value = element.phase === '气态' ? Number(element.density) * 1e6 : Number(element.density);
    return number(value, 4);
  }

  function number(value, digits) {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    if (!Number.isFinite(n)) return null;
    if (n > 0 && n < 0.001) return n.toExponential(2);
    return String(Number(n.toFixed(digits)));
  }

  function int(value) {
    if (value === null || value === undefined) return null;
    return String(Math.round(Number(value)));
  }

  function fieldSummary(fields) {
    const labels = fields
      .map((id) => FIELD_BY_ID.get(id))
      .filter(Boolean)
      .map((field) => (field.unit && state.unitFields.has(field.id) ? `${field.label}（${field.unit}）` : field.label));
    return labels.length ? `字段：${labels.join(' · ')}` : '字段：符号与原子序数';
  }

  function today() {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function dateStamp() {
    return today().replaceAll('-', '');
  }

  function fileStem() {
    return state.layout === 'table' ? 'periodic-table-data' : 'periodic-table';
  }

  /* ---------------------------------------------------------------- drawing */

  function createCanvas(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width);
    canvas.height = Math.ceil(height);
    return canvas;
  }

  function drawPaper(ctx, width, height) {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, width, height);
  }

  function drawHeader(ctx, width, fields, u, title, rightText, top = 22 * u) {
    const margin = 48 * u;
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${28 * u}px ${FONT}`;
    ctx.fillText(title, margin, top);

    ctx.font = `400 ${10 * u}px ${FONT}`;
    ctx.fillStyle = MUTED;
    ctx.fillText(`IUPAC/CIAAW 2024 · NUBASE2026 · ${META.generatedAt || '2026-12-19'}`, margin, top + 33 * u);

    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.font = `500 ${11 * u}px ${FONT}`;
    ctx.fillText(rightText, width - margin, top + 4 * u);

    drawFitted(ctx, fieldSummary(fields), margin, top + 46 * u, width - margin * 2, 9.5 * u, 6.5 * u, MUTED, 'left');

    ctx.strokeStyle = LINE;
    ctx.lineWidth = Math.max(1, u);
    ctx.beginPath();
    ctx.moveTo(margin, top + 60 * u);
    ctx.lineTo(width - margin, top + 60 * u);
    ctx.stroke();
  }

  function drawFooter(ctx, width, height, u, note, page, pageCount) {
    const margin = 48 * u;
    ctx.strokeStyle = LINE;
    ctx.lineWidth = Math.max(1, 0.8 * u);
    ctx.beginPath();
    ctx.moveTo(margin, height - 24 * u);
    ctx.lineTo(width - margin, height - 24 * u);
    ctx.stroke();

    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = MUTED;
    ctx.font = `400 ${7.8 * u}px ${FONT}`;
    ctx.fillText('IUPAC/CIAAW · NUBASE2026 · CRC Handbook · PubChem · NIST · komed3 spectrum', margin, height - 18 * u);
    ctx.textAlign = 'right';
    ctx.fillText(`${note} · ${today()} · 第 ${page} / ${pageCount} 页`, width - margin, height - 18 * u);
  }

  function drawLegend(ctx, x, y, width, u) {
    let cursorX = x;
    const cursorY = y + 5 * u;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    Object.entries(CATEGORIES).forEach(([id, category]) => {
      const fblock = id === 'lanthanide' || id === 'actinide';
      const fontSize = (fblock ? 9.5 : 8) * u;
      ctx.font = `400 ${fontSize}px ${FONT}`;
      const textWidth = ctx.measureText(category.label).width;
      if (cursorX + 9 * u + textWidth > x + width) return;
      ctx.fillStyle = categoryColor(id);
      ctx.fillRect(cursorX, cursorY - 3.5 * u, 7 * u, 7 * u);
      ctx.fillStyle = MUTED;
      ctx.fillText(category.label, cursorX + 10 * u, cursorY);
      cursorX += 10 * u + textWidth + 14 * u;
    });
  }

  function drawFitted(ctx, text, x, y, maxWidth, size, minSize, color, align) {
    let current = size;
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'top';
    ctx.font = `400 ${current}px ${FONT}`;
    while (ctx.measureText(String(text)).width > maxWidth && current > minSize) {
      current -= 0.4;
      ctx.font = `400 ${Math.max(minSize, current)}px ${FONT}`;
    }
    let output = String(text);
    if (ctx.measureText(output).width > maxWidth) {
      while (output.length > 1 && ctx.measureText(`${output}…`).width > maxWidth) output = output.slice(0, -1);
      output = `${output}…`;
    }
    ctx.fillText(output, x, y);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  async function ensureFonts() {
    if (document.fonts && document.fonts.ready) {
      try {
        await document.fonts.ready;
      } catch (error) {
        /* use fallback */
      }
    }
  }

  function nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }

  /* ------------------------------------------------------------ vector PDF */

  const PDF_FONT_RE = /(\d+)\s+([\d.]+)px/;
  const spectrumRunsCache = new WeakMap();

  function pdfNumber(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '0';
    return String(Math.round(n * 1000) / 1000);
  }

  function parsePdfColor(value) {
    const raw = String(value || '#000000').trim();
    if (raw.startsWith('#')) {
      let hex = raw.slice(1);
      if (hex.length === 3) hex = hex.split('').map((ch) => ch + ch).join('');
      if (hex.length >= 6) {
        return {
          r: parseInt(hex.slice(0, 2), 16) / 255,
          g: parseInt(hex.slice(2, 4), 16) / 255,
          b: parseInt(hex.slice(4, 6), 16) / 255,
          a: 1,
        };
      }
    }
    const match = /^rgba?\(([^)]+)\)$/.exec(raw);
    if (match) {
      const parts = match[1].split(',').map((part) => parseFloat(part));
      return {
        r: (parts[0] || 0) / 255,
        g: (parts[1] || 0) / 255,
        b: (parts[2] || 0) / 255,
        a: parts.length > 3 && Number.isFinite(parts[3]) ? parts[3] : 1,
      };
    }
    return { r: 0, g: 0, b: 0, a: 1 };
  }

  function spectrumRuns(image) {
    if (!image) return [];
    if (spectrumRunsCache.has(image)) return spectrumRunsCache.get(image);
    const width = image.naturalWidth || image.width || 1024;
    const height = image.naturalHeight || image.height || 128;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return [];
    ctx.drawImage(image, 0, 0);
    const data = ctx.getImageData(0, 0, width, height).data;
    const row = Math.floor(height / 2);
    const runs = [];
    let current = null;
    for (let x = 0; x < width; x += 1) {
      const index = (row * width + x) * 4;
      const a = data[index + 3];
      if (!a) {
        current = null;
        continue;
      }
      const r = data[index];
      const g = data[index + 1];
      const b = data[index + 2];
      if (current && current.r === r && current.g === g && current.b === b) {
        current.end = x;
      } else {
        current = { start: x, end: x, r, g, b, width, height };
        runs.push(current);
      }
    }
    spectrumRunsCache.set(image, runs);
    return runs;
  }

  class PdfTextContext {
    constructor(width, height, alphaRegistry) {
      this.widthPx = width;
      this.heightPx = height;
      this.ptHeight = height * PDF_FONT_SCALE;
      this.alphaRegistry = alphaRegistry;
      this.ops = [];
      this.state = {
        fillStyle: '#000000',
        strokeStyle: '#000000',
        lineWidth: 1,
        lineJoin: 'miter',
        font: '400 10px sans-serif',
        textAlign: 'start',
        textBaseline: 'alphabetic',
      };
      this.stack = [];
      this.path = [];
      this.lastAlpha = null;
    }

    get fillStyle() { return this.state.fillStyle; }
    set fillStyle(value) { this.state.fillStyle = value; }
    get strokeStyle() { return this.state.strokeStyle; }
    set strokeStyle(value) { this.state.strokeStyle = value; }
    get lineWidth() { return this.state.lineWidth; }
    set lineWidth(value) { this.state.lineWidth = value; }
    get lineJoin() { return this.state.lineJoin; }
    set lineJoin(value) { this.state.lineJoin = value; }
    get font() { return this.state.font; }
    set font(value) { this.state.font = value; }
    get textAlign() { return this.state.textAlign; }
    set textAlign(value) { this.state.textAlign = value; }
    get textBaseline() { return this.state.textBaseline; }
    set textBaseline(value) { this.state.textBaseline = value; }

    save() { this.stack.push({ ...this.state }); }
    restore() { if (this.stack.length) this.state = this.stack.pop(); }

    _fontInfo(fontString) {
      const match = PDF_FONT_RE.exec(String(fontString || ''));
      const weight = match ? Number(match[1]) : 400;
      const size = match ? Number(match[2]) : 10;
      const bold = weight >= 600;
      const data = PDF_FONT_DATA ? (bold ? PDF_FONT_DATA.bold : PDF_FONT_DATA.regular) : null;
      return { data, size, bold, key: bold ? 'F2' : 'F1' };
    }

    _gid(data, ch) {
      const cp = ch.codePointAt(0);
      const gid = data.cmap[String(cp)];
      return gid === undefined ? 0 : gid;
    }

    _measure(text, data, size) {
      let total = 0;
      for (const ch of String(text)) {
        const gid = this._gid(data, ch);
        total += data.widths[gid] || 0;
      }
      return (total / data.unitsPerEm) * size;
    }

    _encode(text, data) {
      let hex = '';
      for (const ch of String(text)) {
        const gid = this._gid(data, ch);
        hex += (gid & 0xffff).toString(16).padStart(4, '0');
      }
      return hex;
    }

    _alpha(alpha) {
      const name = this.alphaRegistry.name(alpha);
      if (this.lastAlpha !== name) {
        this.ops.push(`/${name} gs`);
        this.lastAlpha = name;
      }
    }

    _setFill(style) {
      const color = parsePdfColor(style);
      this._alpha(color.a);
      this.ops.push(`${pdfNumber(color.r)} ${pdfNumber(color.g)} ${pdfNumber(color.b)} rg`);
    }

    _setStroke(style) {
      const color = parsePdfColor(style);
      this._alpha(color.a);
      this.ops.push(`${pdfNumber(color.r)} ${pdfNumber(color.g)} ${pdfNumber(color.b)} RG`);
    }

    _lineState() {
      const width = Math.max(0, Number(this.state.lineWidth) || 1);
      this.ops.push(`${pdfNumber(width * PDF_FONT_SCALE)} w`);
      const join = this.state.lineJoin === 'round' ? 1 : this.state.lineJoin === 'bevel' ? 2 : 0;
      this.ops.push(`${join} j`);
    }

    beginPath() { this.path = []; }
    moveTo(x, y) { this.path.push(['m', x, y]); }
    lineTo(x, y) { this.path.push(['l', x, y]); }

    fillRect(x, y, w, h) {
      if (!(w > 0) || !(h > 0)) return;
      this._setFill(this.state.fillStyle);
      const px = x * PDF_FONT_SCALE;
      const py = this.ptHeight - (y + h) * PDF_FONT_SCALE;
      this.ops.push(`${pdfNumber(px)} ${pdfNumber(py)} ${pdfNumber(w * PDF_FONT_SCALE)} ${pdfNumber(h * PDF_FONT_SCALE)} re f`);
    }

    strokeRect(x, y, w, h) {
      if (!(w > 0) || !(h > 0)) return;
      this._setStroke(this.state.strokeStyle);
      this._lineState();
      const px = x * PDF_FONT_SCALE;
      const py = this.ptHeight - (y + h) * PDF_FONT_SCALE;
      this.ops.push(`${pdfNumber(px)} ${pdfNumber(py)} ${pdfNumber(w * PDF_FONT_SCALE)} ${pdfNumber(h * PDF_FONT_SCALE)} re S`);
    }

    stroke() {
      if (!this.path.length) return;
      this._setStroke(this.state.strokeStyle);
      this._lineState();
      this.path.forEach(([op, x, y]) => {
        const px = x * PDF_FONT_SCALE;
        const py = this.ptHeight - y * PDF_FONT_SCALE;
        this.ops.push(`${pdfNumber(px)} ${pdfNumber(py)} ${op}`);
      });
      this.ops.push('S');
      this.path = [];
    }

    _textMetrics(text, x, y, mode) {
      const { data, size, bold, key } = this._fontInfo(this.state.font);
      if (!data) return null;
      const width = this._measure(text, data, size);
      let xLeft = x;
      if (this.state.textAlign === 'center') xLeft -= width / 2;
      else if (this.state.textAlign === 'right' || this.state.textAlign === 'end') xLeft -= width;
      const asc = (data.typoAscent ?? data.ascent) / data.unitsPerEm;
      const desc = (data.typoDescent ?? data.descent) / data.unitsPerEm;
      let baseline = y;
      if (this.state.textBaseline === 'top' || this.state.textBaseline === 'hanging') baseline = y + asc * size;
      else if (this.state.textBaseline === 'middle') baseline = y + ((asc + desc) / 2) * size;
      else if (this.state.textBaseline === 'bottom') baseline = y - desc * size;
      const xpt = xLeft * PDF_FONT_SCALE;
      const ypt = this.ptHeight - baseline * PDF_FONT_SCALE;
      return { data, size, bold, key, width, xpt, ypt, hex: this._encode(text, data), mode };
    }

    fillText(text, x, y) {
      if (!text) return;
      const info = this._textMetrics(text, x, y, 0);
      if (!info) return;
      this._setFill(this.state.fillStyle);
      this.ops.push('BT');
      this.ops.push(`/${info.key} ${pdfNumber(info.size * PDF_FONT_SCALE)} Tf`);
      this.ops.push('0 Tr');
      this.ops.push(`1 0 0 1 ${pdfNumber(info.xpt)} ${pdfNumber(info.ypt)} Tm`);
      this.ops.push(`<${info.hex}> Tj`);
      this.ops.push('ET');
    }

    measureText(text) {
      const { data, size } = this._fontInfo(this.state.font);
      return { width: data ? this._measure(String(text ?? ''), data, size) : 0 };
    }

    drawImage(image, x, y, w, h) {
      const runs = spectrumRuns(image);
      if (!runs.length) return;
      this._alpha(1);
      for (const run of runs) {
        const totalWidth = run.width || 1024;
        const x0 = x + (run.start / totalWidth) * w;
        const runWidth = ((run.end - run.start + 1) / totalWidth) * w;
        this.ops.push(`${pdfNumber(run.r / 255)} ${pdfNumber(run.g / 255)} ${pdfNumber(run.b / 255)} rg`);
        const px = x0 * PDF_FONT_SCALE;
        const py = this.ptHeight - (y + h) * PDF_FONT_SCALE;
        this.ops.push(`${pdfNumber(px)} ${pdfNumber(py)} ${pdfNumber(runWidth * PDF_FONT_SCALE)} ${pdfNumber(h * PDF_FONT_SCALE)} re f`);
      }
    }

    toContent() {
      return this.ops.join('\n');
    }
  }

  function utf16BeHex(cp) {
    const value = cp > 0xffff ? cp - 0x10000 : cp;
    if (cp > 0xffff) {
      const high = 0xd800 + (value >> 10);
      const low = 0xdc00 + (value & 0x3ff);
      return `${high.toString(16).padStart(4, '0')}${low.toString(16).padStart(4, '0')}`;
    }
    return cp.toString(16).padStart(4, '0');
  }

  function buildPdfFontObjects(addObject, fontData) {
    const binary = atob(fontData.base64);
    const fontBytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) fontBytes[i] = binary.charCodeAt(i);
    const encoder = new TextEncoder();
    const baseName = `AAAAAA+${fontData.name}`;
    const fontFile = addObject([
      encoder.encode(`<< /Length ${fontBytes.length} /Length1 ${fontBytes.length} >>\nstream\n`),
      fontBytes,
      encoder.encode('\nendstream'),
    ]);
    const descriptor = addObject([
      encoder.encode(
        `<< /Type /FontDescriptor /FontName /${baseName} /Flags 4 ` +
          `/FontBBox [${fontData.bbox.join(' ')}] /ItalicAngle 0 /Ascent ${fontData.ascent} /Descent ${fontData.descent} ` +
          `/CapHeight ${fontData.capHeight} /StemV 80 /FontFile2 ${fontFile} 0 R >>`,
      ),
    ]);
    const widths = fontData.widths.join(' ');
    const cidFont = addObject([
      encoder.encode(
        `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${baseName} ` +
          `/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> ` +
          `/FontDescriptor ${descriptor} 0 R /DW 1000 /W [0 [${widths}]] /CIDToGIDMap /Identity >>`,
      ),
    ]);
    const reverse = new Map();
    Object.entries(fontData.cmap).forEach(([cp, gid]) => {
      if (!reverse.has(gid)) reverse.set(gid, Number(cp));
    });
    const items = Array.from(reverse.entries()).sort((a, b) => a[0] - b[0]);
    const cmapLines = [
      '/CIDInit /ProcSet findresource begin',
      '12 dict begin',
      'begincmap',
      '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
      '/CMapName /Adobe-Identity-UCS def',
      '/CMapType 2 def',
      '1 begincodespacerange',
      '<0000> <FFFF>',
      'endcodespacerange',
    ];
    for (let i = 0; i < items.length; i += 100) {
      const chunk = items.slice(i, i + 100);
      cmapLines.push(`${chunk.length} beginbfchar`);
      chunk.forEach(([gid, cp]) => cmapLines.push(`<${gid.toString(16).padStart(4, '0')}> <${utf16BeHex(cp)}>`));
      cmapLines.push('endbfchar');
    }
    cmapLines.push('endcmap', 'CMapName currentdict /CMap defineresource pop', 'end', 'end');
    const cmapBytes = encoder.encode(cmapLines.join('\n'));
    const toUnicode = addObject([
      encoder.encode(`<< /Length ${cmapBytes.length} >>\nstream\n`),
      cmapBytes,
      encoder.encode('\nendstream'),
    ]);
    const type0 = addObject([
      encoder.encode(
        `<< /Type /Font /Subtype /Type0 /BaseFont /${baseName} /Encoding /Identity-H ` +
          `/DescendantFonts [${cidFont} 0 R] /ToUnicode ${toUnicode} 0 R >>`,
      ),
    ]);
    return type0;
  }

  function buildVectorPDF(specs, total) {
    if (!PDF_FONT_DATA) throw new Error('PDF 字体数据未加载');
    const encoder = new TextEncoder();
    const objects = [null, null, null];
    const addObject = (chunks) => {
      let length = 0;
      for (const chunk of chunks) length += chunk.length;
      const merged = new Uint8Array(length);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.length;
      }
      objects.push(merged);
      return objects.length - 1;
    };

    const fontRegular = buildPdfFontObjects(addObject, PDF_FONT_DATA.regular);
    const fontBold = buildPdfFontObjects(addObject, PDF_FONT_DATA.bold);

    const alphaStates = new Map();
    const alphaRegistry = {
      name(alpha) {
        const key = String(Math.round(alpha * 1000) / 1000);
        if (!alphaStates.has(key)) {
          alphaStates.set(key, { name: `GS${alphaStates.size + 1}`, value: Number(key) });
        }
        return alphaStates.get(key).name;
      },
    };

    const contents = [];
    const pageHeights = [];
    for (let index = 0; index < specs.length; index += 1) {
      const pageHeight = specs[index].height || PAGE_HEIGHT_PX;
      pageHeights.push(pageHeight);
      const ctx = new PdfTextContext(PAGE_WIDTH_PX, pageHeight, alphaRegistry);
      specs[index].draw(ctx, index + 1, total || specs.length);
      contents.push(ctx.toContent());
    }

    const alphaIds = new Map();
    alphaStates.forEach(({ name, value }) => {
      alphaIds.set(
        name,
        addObject([
          encoder.encode(
            `<< /Type /ExtGState /ca ${pdfNumber(value)} /CA ${pdfNumber(value)} >>`,
          ),
        ]),
      );
    });
    const alphaResources = Array.from(alphaIds.entries())
      .map(([name, id]) => `/${name} ${id} 0 R`)
      .join(' ');
    const fontResources = `/F1 ${fontRegular} 0 R /F2 ${fontBold} 0 R`;
    const extResources = alphaResources ? `/ExtGState << ${alphaResources} >>` : '';

    const pageIds = [];
    contents.forEach((content, index) => {
      const contentBytes = encoder.encode(content);
      const contentId = addObject([
        encoder.encode(`<< /Length ${contentBytes.length} >>\nstream\n`),
        contentBytes,
        encoder.encode('\nendstream'),
      ]);
      const pageHeightPt = PDF_FONT_SCALE * (pageHeights[index] || PAGE_HEIGHT_PX);
      const pageId = addObject([
        encoder.encode(
          `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pdfNumber(PAGE_WIDTH_PT)} ${pdfNumber(pageHeightPt)}] ` +
            `/Resources << /Font << ${fontResources} >> ${extResources} /ProcSet [/PDF /Text] >> ` +
            `/Contents ${contentId} 0 R >>`,
        ),
      ]);
      pageIds.push(pageId);
    });

    objects[1] = encoder.encode('<< /Type /Catalog /Pages 2 0 R >>');
    objects[2] = encoder.encode(
      `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`,
    );

    const chunks = [];
    const offsets = [];
    let length = 0;
    const push = (value) => {
      const bytes = typeof value === 'string' ? encoder.encode(value) : value;
      chunks.push(bytes);
      length += bytes.length;
    };
    push('%PDF-1.4\n');
    push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
    for (let id = 1; id < objects.length; id += 1) {
      offsets[id] = length;
      push(`${id} 0 obj\n`);
      push(objects[id]);
      push('\nendobj\n');
    }
    const xref = length;
    push(`xref\n0 ${objects.length}\n`);
    push('0000000000 65535 f \n');
    for (let id = 1; id < objects.length; id += 1) {
      push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
    }
    push(`trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const output = new Uint8Array(length);
    let cursor = 0;
    chunks.forEach((chunk) => {
      output.set(chunk, cursor);
      cursor += chunk.length;
    });
    return output;
  }

  function buildPeriodicGroupSpecs(fields) {
    const width = PAGE_WIDTH_PX;
    const height = PAGE_HEIGHT_PX;
    const u = width / 2400;
    const { header, trim } = exportChrome();
    const headerTop = pageHeaderTop(u, trim);
    const contentTop = pageContentTop(u, header, trim);
    const sampleLayout = state.includeSample ? buildSampleLayout(width, u, fields) : null;
    const geometry = periodicGeometry(width, fields, { contentTop, hTopEnabled: true });
    const rows = periodicRows('all');
    const laterGeometry = periodicGeometry(width, fields, { contentTop, hTopEnabled: false });
    const reserve = (trim ? 58 : 46) * u;
    const firstAvailable = height - geometry.rowsTop - reserve;
    const laterAvailable = height - laterGeometry.rowsTop - reserve;
    const chunks = [];
    let current = [];
    let used = 0;
    const rowHeight = (row, index) => {
      const prev = current[current.length - 1];
      const gap = index > 0 ? geometry.gap : 0;
      const fgap = prev && prev.type === 'main' && row.type === 'fblock' ? 10 * u : 0;
      return geometry.cellH + gap + fgap;
    };
    rows.forEach((row, index) => {
      const available = chunks.length === 0 ? firstAvailable : laterAvailable;
      const h = rowHeight(row, index);
      if (current.length && used + h > available) {
        chunks.push(current);
        current = [row];
        used = geometry.cellH;
      } else {
        current.push(row);
        used += h;
      }
    });
    if (current.length) chunks.push(current);

    return chunks.map((rowsForPage, pageIndex) => {
      const pageGeometry = pageIndex === 0 ? geometry : laterGeometry;
      const rowsBottom = pageGeometry.rowsTop + periodicContentHeight(pageGeometry, rowsForPage);
      const pageHeight = trim ? rowsBottom + 58 * u : height;
      return {
        kind: 'periodic',
        fields,
        height: pageHeight,
        draw(ctx, pageNo, total) {
          const pageSample = Boolean(sampleLayout && pageIndex === 0);
          drawPaper(ctx, width, pageHeight);
          if (header) drawHeader(ctx, width, fields, u, '元素周期表', `第 ${pageNo} / ${total} 页`, headerTop);
          if (pageSample) drawSampleInGap(ctx, sampleLayout, pageGeometry);
          if (pageIndex === 0) drawTopH(ctx, width, pageGeometry, fields);
          const bottom = drawPeriodicRows(ctx, pageGeometry, rowsForPage, fields);
          drawLegend(
            ctx,
            geometry.margin,
            Math.min(rowsBottom + 14 * u, pageHeight - 24 * u - 12 * u),
            width - geometry.margin * 2,
            u,
          );
          drawFooter(ctx, width, pageHeight, u, '缺失实验值以 — 表示', pageNo, total);
        },
      };
    });
  }

  function buildTableGroupSpecs(fields) {
    const width = PAGE_WIDTH_PX;
    const height = PAGE_HEIGHT_PX;
    const u = width / 2200;
    const { header, trim } = exportChrome();
    const headerTop = pageHeaderTop(u, trim);
    const contentTop = pageContentTop(u, header, trim);
    const sampleLayout = state.includeSample ? buildSampleLayout(width, u, fields) : null;
    const firstGeometry = tableGeometry(width, fields, {
      contentTop,
      sampleHeight: sampleLayout ? sampleLayout.mapH : 0,
    });
    const laterGeometry = tableGeometry(width, fields, { contentTop });
    const { columns, headerH, rowH, margin } = laterGeometry;
    const firstAvailable = height - firstGeometry.tableTop - headerH - 34 * u;
    const laterAvailable = height - laterGeometry.tableTop - headerH - 34 * u;
    const firstRows = Math.max(1, Math.floor(firstAvailable / rowH));
    const laterRows = Math.max(1, Math.floor(laterAvailable / rowH));
    const pageDefs = [];
    let start = 0;
    if (sampleLayout) {
      pageDefs.push({
        rows: ELEMENTS.slice(0, firstRows),
        top: firstGeometry.tableTop,
        sample: true,
      });
      start = firstRows;
    }
    for (; start < ELEMENTS.length; start += laterRows) {
      pageDefs.push({
        rows: ELEMENTS.slice(start, start + laterRows),
        top: laterGeometry.tableTop,
        sample: false,
      });
    }
    return pageDefs.map((pageDef) => {
      const tableBottom = pageDef.top + headerH + pageDef.rows.length * rowH;
      const pageHeight = trim ? tableBottom + 34 * u : height;
      return {
        kind: 'table',
        fields,
        height: pageHeight,
        draw(ctx, pageNo, total) {
          drawPaper(ctx, width, pageHeight);
          if (header) drawHeader(ctx, width, fields, u, '元素数据表', `第 ${pageNo} / ${total} 页`, headerTop);
          if (pageDef.sample) drawSampleBlock(ctx, sampleLayout, contentTop);
          drawTablePage(ctx, width, pageDef.top, columns, pageDef.rows, u, { headerH, rowH, margin });
          drawFooter(ctx, width, pageHeight, u, '缺失实验值以 — 表示', pageNo, total);
        },
      };
    });
  }

  function pdfPageGroups() {
    if (state.customPdfPages && state.pdfPages.length) {
      return state.pdfPages.map((page) => ({
        layout: page.layout === 'table' ? 'table' : 'periodic',
        fields: (page.fields || []).filter((id) => FIELD_BY_ID.has(id)),
      }));
    }
    return [{ layout: state.layout === 'table' ? 'table' : 'periodic', fields: state.fields.slice() }];
  }

  function buildPdfPageSpecs() {
    const groups = pdfPageGroups();
    const specs = [];
    groups.forEach((group) => {
      if (group.layout === 'periodic') specs.push(...buildPeriodicGroupSpecs(group.fields));
      else specs.push(...buildTableGroupSpecs(group.fields));
    });
    if (state.includeNotes) {
      const notesU = PAGE_WIDTH_PX / 2400;
      const notesLayout = buildNotesLayout(PAGE_WIDTH_PX, notesU);
      const { trim } = exportChrome();
      const notesTop = trim ? 10 * notesU : 48 * notesU;
      const sourcesHeight =
        notesLayout.titleH + notesLayout.sourcesHeight + 16 * notesU + notesLayout.missingHeight;
      const definitionsHeight = notesLayout.titleH + notesLayout.definitionsHeight;
      const notesPageHeight = (contentHeight) =>
        trim ? notesTop + contentHeight + 34 * notesU : PAGE_HEIGHT_PX;
      specs.push({
        kind: 'notes',
        height: notesPageHeight(sourcesHeight),
        draw(ctx, pageNo, total) {
          drawNotesPage(
            ctx,
            PAGE_WIDTH_PX,
            notesPageHeight(sourcesHeight),
            notesU,
            notesLayout,
            'sources',
            pageNo,
            total,
            notesTop,
          );
        },
      });
      specs.push({
        kind: 'notes',
        height: notesPageHeight(definitionsHeight),
        draw(ctx, pageNo, total) {
          drawNotesPage(
            ctx,
            PAGE_WIDTH_PX,
            notesPageHeight(definitionsHeight),
            notesU,
            notesLayout,
            'definitions',
            pageNo,
            total,
            notesTop,
          );
        },
      });
    }
    return { specs, total: specs.length };
  }

  function renderPdfPreview(pageIndex = 0) {
    const { specs, total } = buildPdfPageSpecs();
    if (!specs.length) return null;
    const index = Math.min(Math.max(0, Number(pageIndex) || 0), specs.length - 1);
    const pageHeight = specs[index].height || PAGE_HEIGHT_PX;
    const canvas = createCanvas(PAGE_WIDTH_PX, pageHeight);
    const ctx = canvas.getContext('2d');
    specs[index].draw(ctx, index + 1, total);
    return { canvas, total, page: index + 1 };
  }

  function updatePreviewPager(total, page) {
    if (!dom.previewPager) return;
    if (!state.customPdfPages || total <= 1) {
      dom.previewPager.hidden = true;
      dom.previewPrev.disabled = true;
      dom.previewNext.disabled = true;
      return;
    }
    dom.previewPager.hidden = false;
    dom.previewPageInfo.textContent = `第 ${page} / ${total} 页`;
    dom.previewPrev.disabled = page <= 1;
    dom.previewNext.disabled = page >= total;
  }

  function changePreviewPage(delta) {
    if (!state.customPdfPages || !state.previewTotal) return;
    const next = Math.min(Math.max(1, state.previewPage + delta), state.previewTotal);
    if (next === state.previewPage) return;
    state.previewPage = next;
    refreshPreview();
  }

  /* --------------------------------------------------------------- public API */

  window.ExportEngine = {
    open,
    setLayout,
    downloadPNG,
    downloadPDF,
    ready: ensureSpectra,
    getState: () => ({
      fields: state.fields.slice(),
      palette: state.palette,
      units: Array.from(state.unitFields),
      hPosition: state.hPosition,
      discovererMode: state.discovererMode,
      includeNotes: state.includeNotes,
      includeSample: state.includeSample,
      includeHeader: state.includeHeader,
      keepMargins: state.keepMargins,
      customPdfPages: state.customPdfPages,
      pdfPages: state.pdfPages.map((page) => ({
        layout: page.layout,
        fields: page.fields.slice(),
      })),
      layout: state.layout,
      busy: state.busy,
    }),
    __test: {
      renderPeriodicPNG,
      renderDataTablePNG,
      buildPdfPageSpecs,
      buildVectorPDF,
      PAGE_WIDTH_PX,
      PAGE_HEIGHT_PX,
    },
  };
})();
