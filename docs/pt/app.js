/* ===========================================================================
   Periodic Table — interaction layer
   =========================================================================== */
(function () {
  'use strict';

  const ELEMENTS = window.ELEMENTS || [];
  const META = window.DATA_META || { sources: [], definitions: {} };
  const FIELDS = window.PT_FIELDS || [];
  const CATEGORIES = window.PT_CATEGORIES || {};
  const PALETTES = window.PT_PALETTES || {};
  const DEFAULT_FIELDS = window.PT_DEFAULT_FIELDS || [];

  const STORE_FIELDS = 'pt.fields.v4';
  const STORE_PALETTE = 'pt.palette.v1';
  const STORE_UNITS = 'pt.units.v1';
  const STORE_HPOS = 'pt.hpos.v1';
  const STORE_DISC = 'pt.discoverer.v1';
  const STORE_ZOOM = 'pt.zoom.v1';
  const ZOOM_MIN = 0.7;
  const ZOOM_MAX = 1.75;
  const ZOOM_STEP = 0.15;

  const BY_Z = new Map(ELEMENTS.map((el) => [el.z, el]));
  const F_BLOCK = new Set();
  for (let z = 57; z <= 71; z += 1) F_BLOCK.add(z);
  for (let z = 89; z <= 103; z += 1) F_BLOCK.add(z);

  const F_BY_ID = new Map(FIELDS.map((field) => [field.id, field]));
  const SHELL_NAMES = ['K', 'L', 'M', 'N', 'O', 'P', 'Q'];

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const state = {
    fields: new Set(),
    fieldOrder: [],
    unitFields: new Set(),
    palette: 'standard',
    hPosition: 'aboveLi',
    discovererMode: 'en',
    tableZoom: 1,
    rotating: false,
    rotateScroll: { left: 0, top: 0 },
    rotateTopH: null,
    dragField: null,
    dragTarget: null,
    query: '',
    selectedZ: null,
    visibleCount: ELEMENTS.length,
    lastFocused: null,
    closeTimer: 0,
  };

  const dom = {};

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    cacheDom();
    restoreFields();
    persistFields();
    restoreUnits();
    restorePalette();
    restoreHPosition();
    restoreDiscoverer();
    restoreZoom();
    renderPaletteOptions();
    renderHPositionOptions();
    renderFieldToggles();
    renderLegend();
    renderZoomControls();
    bindEvents();
    observeGridSize();
    renderTable();
    renderAbout();
    updateSummary();

    const starting = elementFromHash(location.hash);
    if (starting) window.setTimeout(() => openDetail(starting.z), 120);
  }

  function cacheDom() {
    dom.fieldToggles = $('#fieldToggles');
    dom.periodicGrid = $('#periodicGrid');
    dom.tableScroll = $('#tableScroll');
    dom.searchInput = $('#searchInput');
    dom.fieldCount = $('#fieldCount');
    dom.visibleCount = $('#visibleCount');
    dom.exportBtn = $('#exportBtn');
    dom.drawer = $('#detailDrawer');
    dom.drawerContent = $('#drawerContent');
    dom.drawerBackdrop = $('#drawerBackdrop');
    dom.exportDialog = $('#exportDialog');
    dom.aboutDialog = $('#aboutDialog');
    dom.aboutBody = $('#aboutBody');
    dom.toast = $('#toast');
    dom.legend = $('#legend');
    dom.sampleTileSlot = $('#sampleTileSlot');
    dom.sampleRows = $('#sampleRows');
    dom.paletteSelect = $('#paletteSelect');
    dom.hPositionSelect = $('#hPositionSelect');
    dom.sampleTitle = $('#sampleTitle');
    dom.unitRow = $('#unitRow');
    dom.unitToggles = $('#unitToggles');
    dom.mainContent = $('#mainContent');
    dom.siteHeader = $('.site-header');
    dom.siteFooter = $('.site-footer');
    dom.rotateOverlay = $('#rotateOverlay');
    dom.rotateStage = $('#rotateStage');
    dom.rotateTableBtn = $('#rotateTableBtn');
    dom.rotateExitBtn = $('#rotateExitBtn');
  }

  /* ---------------------------------------------------------------- fields */

  function fieldIds() {
    return FIELDS.map((field) => field.id);
  }

  function unitFieldIds() {
    return FIELDS.filter((field) => field.unit).map((field) => field.id);
  }

  function restoreUnits() {
    let saved = null;
    try {
      const raw = localStorage.getItem(STORE_UNITS);
      if (raw) saved = JSON.parse(raw);
    } catch (error) {
      saved = null;
    }
    const valid = new Set(unitFieldIds());
    if (Array.isArray(saved)) {
      state.unitFields = new Set(saved.filter((id) => valid.has(id)));
    } else {
      state.unitFields = new Set(unitFieldIds());
    }
  }

  function persistUnits() {
    try {
      localStorage.setItem(STORE_UNITS, JSON.stringify(Array.from(state.unitFields)));
    } catch (error) {
      /* ignore */
    }
  }

  function restorePalette() {
    let saved = null;
    try {
      saved = localStorage.getItem(STORE_PALETTE);
    } catch (error) {
      saved = null;
    }
    state.palette = saved && PALETTES[saved] ? saved : 'standard';
  }

  function categoryColor(categoryId) {
    const palette = PALETTES[state.palette] || PALETTES.standard;
    return palette?.colors?.[categoryId] || CATEGORIES[categoryId]?.color || '#64748b';
  }

  function renderPaletteOptions() {
    if (!dom.paletteSelect) return;
    dom.paletteSelect.innerHTML = Object.entries(PALETTES)
      .map(([id, palette]) => `<option value="${id}">${escapeHtml(palette.label)}</option>`)
      .join('');
    dom.paletteSelect.value = state.palette;
  }

  function restoreHPosition() {
    let saved = null;
    try {
      saved = localStorage.getItem(STORE_HPOS);
    } catch (error) {
      saved = null;
    }
    state.hPosition = saved === 'top' ? 'top' : 'aboveLi';
  }

  function renderHPositionOptions() {
    if (!dom.hPositionSelect) return;
    dom.hPositionSelect.value = state.hPosition;
  }

  function setHPosition(position) {
    state.hPosition = position === 'top' ? 'top' : 'aboveLi';
    try {
      localStorage.setItem(STORE_HPOS, state.hPosition);
    } catch (error) {
      /* ignore */
    }
    renderHPositionOptions();
    const scrollLeft = dom.tableScroll ? dom.tableScroll.scrollLeft : 0;
    renderTable();
    if (dom.tableScroll) dom.tableScroll.scrollLeft = scrollLeft;
    updateSummary();
  }

  function setBackgroundInert(inert) {
    [dom.mainContent, dom.siteHeader, dom.siteFooter].forEach((node) => {
      if (!node) return;
      if (inert) node.setAttribute('inert', '');
      else node.removeAttribute('inert');
    });
  }

  function restoreDiscoverer() {
    let saved = 'en';
    try {
      saved = localStorage.getItem(STORE_DISC) || 'en';
    } catch (error) {
      saved = 'en';
    }
    if (!['en', 'zh', 'both'].includes(saved)) saved = 'en';
    if (!state.fields.has('discoverer')) saved = 'en';
    state.discovererMode = saved;
  }

  function persistDiscoverer() {
    try {
      localStorage.setItem(STORE_DISC, state.discovererMode);
    } catch (error) {
      /* ignore */
    }
  }

  function discovererText(element, mode = state.discovererMode) {
    const en = element.discoverer || '';
    const zh = element.discovererZh || '';
    if (mode === 'zh') return zh || en;
    if (mode === 'both') return zh ? `${en} / ${zh}` : en;
    return en;
  }

  function normalizeZoom(value) {
    if (value === null || value === undefined || value === '') return 1;
    const number = Number(value);
    if (!Number.isFinite(number)) return 1;
    return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(number * 100) / 100));
  }

  function restoreZoom() {
    let saved = 1;
    try {
      saved = localStorage.getItem(STORE_ZOOM);
    } catch (error) {
      saved = 1;
    }
    state.tableZoom = normalizeZoom(saved);
  }

  function persistZoom() {
    try {
      localStorage.setItem(STORE_ZOOM, String(state.tableZoom));
    } catch (error) {
      /* ignore */
    }
  }

  function renderZoomControls() {
    $$('.zoom-value').forEach((node) => {
      node.textContent = `${Math.round(state.tableZoom * 100)}%`;
    });
    $$('[data-zoom="-1"]').forEach((node) => {
      node.disabled = state.tableZoom <= ZOOM_MIN + 0.001;
    });
    $$('[data-zoom="1"]').forEach((node) => {
      node.disabled = state.tableZoom >= ZOOM_MAX - 0.001;
    });
    $$('[data-zoom="0"]').forEach((node) => {
      node.disabled = Math.abs(state.tableZoom - 1) < 0.001;
    });
  }

  function applyTableZoom(next, options = {}) {
    const value = normalizeZoom(next);
    if (value === state.tableZoom && !options.force) return;
    state.tableZoom = value;
    persistZoom();
    if (dom.periodicGrid) dom.periodicGrid.style.zoom = String(value);
    renderZoomControls();
    syncCellSize();
    fitOxidationCells();
  }

  function handleZoomClick(event) {
    const button = event.target.closest('[data-zoom]');
    if (!button) return;
    const action = Number(button.dataset.zoom);
    if (action === 0) applyTableZoom(1);
    else if (action > 0) applyTableZoom(state.tableZoom + ZOOM_STEP);
    else applyTableZoom(state.tableZoom - ZOOM_STEP);
  }

  function openRotate() {
    if (state.rotating || !dom.tableScroll || !dom.rotateStage || !dom.rotateOverlay) return;
    state.rotating = true;
    state.rotateScroll = {
      left: dom.tableScroll.scrollLeft,
      top: dom.tableScroll.scrollTop,
    };
    dom.rotateStage.appendChild(dom.tableScroll);
    if (state.hPosition === 'top' && dom.periodicGrid) {
      const hydrogen = BY_Z.get(1);
      if (hydrogen) {
        const wrap = document.createElement('div');
        wrap.className = 'rotate-top-h';
        const tile = createElementTile(hydrogen);
        tile.classList.add('sample-tile');
        wrap.appendChild(tile);
        wrap.addEventListener('click', (event) => {
          if (event.target.closest('.element')) openDetail(1);
        });
        dom.tableScroll.insertBefore(wrap, dom.periodicGrid);
        state.rotateTopH = wrap;
      }
    }
    dom.rotateOverlay.hidden = false;
    dom.rotateOverlay.setAttribute('aria-hidden', 'false');
    document.body.classList.add('rotate-open');
    setBackgroundInert(true);
    dom.tableScroll.scrollLeft = 0;
    dom.tableScroll.scrollTop = 0;
    window.requestAnimationFrame(() => {
      syncCellSize();
      fitOxidationCells();
      dom.rotateExitBtn?.focus({ preventScroll: true });
    });
  }

  function closeRotate(options = {}) {
    if (!state.rotating || !dom.tableScroll || !dom.rotateOverlay) return;
    state.rotating = false;
    const tableSection = dom.legend ? dom.legend.parentNode : null;
    if (tableSection && dom.legend) tableSection.insertBefore(dom.tableScroll, dom.legend);
    if (state.rotateTopH && state.rotateTopH.parentNode) state.rotateTopH.remove();
    state.rotateTopH = null;
    dom.rotateOverlay.hidden = true;
    dom.rotateOverlay.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('rotate-open');
    setBackgroundInert(false);
    dom.tableScroll.scrollLeft = state.rotateScroll.left || 0;
    dom.tableScroll.scrollTop = state.rotateScroll.top || 0;
    syncCellSize();
    fitOxidationCells();
    if (options.focus !== false) dom.rotateTableBtn?.focus({ preventScroll: true });
  }

  function applyPalette() {
    try {
      localStorage.setItem(STORE_PALETTE, state.palette);
    } catch (error) {
      /* ignore */
    }
    const scrollLeft = dom.tableScroll ? dom.tableScroll.scrollLeft : 0;
    renderLegend();
    renderTable();
    if (dom.tableScroll) dom.tableScroll.scrollLeft = scrollLeft;
    if (state.selectedZ) {
      const body = dom.drawerContent.querySelector('.drawer-body');
      const drawerScroll = body ? body.scrollTop : 0;
      renderDrawer(BY_Z.get(state.selectedZ));
      const nextBody = dom.drawerContent.querySelector('.drawer-body');
      if (nextBody) nextBody.scrollTop = drawerScroll;
    }
  }

  function renderUnitToggles() {
    if (!dom.unitToggles || !dom.unitRow) return;
    const selected = selectedFields().filter((field) => field.unit);
    dom.unitRow.classList.toggle('is-empty', selected.length === 0);
    dom.unitToggles.innerHTML = selected
      .map(
        (field) => `<label class="unit-chip" title="在元素格、样例、详情和导出中显示该字段的单位">
          <input type="checkbox" data-unit-field="${field.id}" ${state.unitFields.has(field.id) ? 'checked' : ''}>
          <span>${escapeHtml(field.label)} <em>${escapeHtml(field.unit)}</em></span>
        </label>`,
      )
      .join('');
  }

  function handleUnitToggle(event) {
    const input = event.target.closest('input[data-unit-field]');
    if (!input) return;
    if (input.checked) state.unitFields.add(input.dataset.unitField);
    else state.unitFields.delete(input.dataset.unitField);
    persistUnits();
    const scrollLeft = dom.tableScroll ? dom.tableScroll.scrollLeft : 0;
    renderTable();
    if (dom.tableScroll) dom.tableScroll.scrollLeft = scrollLeft;
  }

  function setAllUnits(visible) {
    unitFieldIds().forEach((id) => {
      if (visible) state.unitFields.add(id);
      else state.unitFields.delete(id);
    });
    persistUnits();
    renderUnitToggles();
    const scrollLeft = dom.tableScroll ? dom.tableScroll.scrollLeft : 0;
    renderTable();
    if (dom.tableScroll) dom.tableScroll.scrollLeft = scrollLeft;
  }

  function selectedFields() {
    return state.fieldOrder.map((id) => F_BY_ID.get(id)).filter(Boolean);
  }

  function restoreFields() {
    let saved = null;
    let legacy = false;
    try {
      const rawV4 = localStorage.getItem(STORE_FIELDS);
      if (rawV4) {
        saved = JSON.parse(rawV4);
      } else {
        const rawLegacy = localStorage.getItem('pt.fields.v3') || localStorage.getItem('pt.fields.v2');
        if (rawLegacy) {
          saved = JSON.parse(rawLegacy);
          legacy = true;
        }
      }
    } catch (error) {
      saved = null;
    }
    const valid = new Set(fieldIds());
    if (Array.isArray(saved)) {
      const chosen = new Set(saved.filter((id) => valid.has(id)));
      state.fieldOrder = legacy
        ? fieldIds().filter((id) => chosen.has(id))
        : [...new Set(saved.filter((id) => valid.has(id)))];
    } else {
      state.fieldOrder = DEFAULT_FIELDS.filter((id) => valid.has(id));
    }
    state.fields = new Set(state.fieldOrder);
  }

  function persistFields() {
    try {
      localStorage.setItem(STORE_FIELDS, JSON.stringify(state.fieldOrder));
    } catch (error) {
      /* ignore */
    }
  }

  function renderFieldToggles(focusField, focusAction) {
    dom.fieldToggles.innerHTML = FIELDS.map((field) => {
      const active = state.fields.has(field.id);
      const order = state.fieldOrder.indexOf(field.id) + 1;
      const isDiscoverer = field.id === 'discoverer';
      const modeLabel = isDiscoverer && active
        ? (state.discovererMode === 'zh' ? '中' : state.discovererMode === 'both' ? '双语' : 'EN')
        : '';
      const hint = isDiscoverer
        ? (active
          ? '点击切换发现者语言：英文 → 中文 → 双语 → 关闭；拖动 ≡ 或用 ↑ ↓ 调整顺序'
          : '点击添加发现者（英文），再点切换中文、双语、关闭')
        : (active ? '拖动 ≡ 或用 ↑ ↓ 调整顺序' : '点击 + 添加字段');
      return `<div class="field-chip${active ? ' is-on' : ''}" data-field="${field.id}" title="${escapeAttr(hint)}">
        <button class="field-toggle" type="button" data-action="toggle" aria-pressed="${active}" title="${escapeAttr(hint)}">
          <span class="field-order">${active ? order : '+'}</span>
          <span class="field-label">${escapeHtml(field.label)}${modeLabel ? ` <em class="field-mode">${modeLabel}</em>` : ''}</span>
        </button>
        ${active ? `<span class="field-drag" data-drag-handle title="拖动排序" aria-label="拖动排序">≡</span>
        <span class="field-move">
          <button type="button" data-move="-1" aria-label="前移 ${escapeAttr(field.label)}" title="前移">↑</button>
          <button type="button" data-move="1" aria-label="后移 ${escapeAttr(field.label)}" title="后移">↓</button>
        </span>` : ''}
      </div>`;
    }).join('');

    if (focusField) {
      const chip = dom.fieldToggles.querySelector(`.field-chip[data-field="${focusField}"]`);
      let target = chip ? $('.field-toggle', chip) : null;
      if (chip && focusAction === 'up') target = $('[data-move="-1"]', chip);
      if (chip && focusAction === 'down') target = $('[data-move="1"]', chip);
      if (target) target.focus({ preventScroll: true });
    }
  }

  function syncFields(focusField, focusAction) {
    state.fields = new Set(state.fieldOrder);
    if (!state.fields.has('discoverer')) {
      state.discovererMode = 'en';
      persistDiscoverer();
    }
    persistFields();
    renderFieldToggles(focusField, focusAction);
    const scrollLeft = dom.tableScroll ? dom.tableScroll.scrollLeft : 0;
    renderTable();
    if (dom.tableScroll) dom.tableScroll.scrollLeft = scrollLeft;
    updateSummary();
  }

  function setFields(ids, options = {}) {
    const valid = new Set(fieldIds());
    state.fieldOrder = [...new Set(ids.filter((id) => valid.has(id)))];
    if (options.persist !== false) persistFields();
    state.fields = new Set(state.fieldOrder);
    if (!state.fields.has('discoverer')) {
      state.discovererMode = 'en';
      persistDiscoverer();
    }
    renderFieldToggles();
    const scrollLeft = dom.tableScroll ? dom.tableScroll.scrollLeft : 0;
    renderTable();
    if (dom.tableScroll) dom.tableScroll.scrollLeft = scrollLeft;
    updateSummary();
  }

  function cycleDiscoverer() {
    if (!state.fields.has('discoverer')) {
      state.discovererMode = 'en';
      state.fieldOrder = [...state.fieldOrder, 'discoverer'];
    } else if (state.discovererMode === 'en') {
      state.discovererMode = 'zh';
    } else if (state.discovererMode === 'zh') {
      state.discovererMode = 'both';
    } else {
      state.discovererMode = 'en';
      state.fieldOrder = state.fieldOrder.filter((item) => item !== 'discoverer');
    }
    persistDiscoverer();
    syncFields('discoverer', 'toggle');
    if (state.selectedZ) {
      const previous = dom.drawerContent ? $('.drawer-body', dom.drawerContent) : null;
      const scrollTop = previous ? previous.scrollTop : 0;
      const element = BY_Z.get(state.selectedZ);
      if (element) renderDrawer(element);
      const next = dom.drawerContent ? $('.drawer-body', dom.drawerContent) : null;
      if (next) next.scrollTop = scrollTop;
    }
  }

  function toggleField(id) {
    if (!F_BY_ID.has(id)) return;
    if (id === 'discoverer') {
      cycleDiscoverer();
      return;
    }
    if (state.fields.has(id)) state.fieldOrder = state.fieldOrder.filter((item) => item !== id);
    else state.fieldOrder = [...state.fieldOrder, id];
    syncFields(id, 'toggle');
  }

  function moveField(id, direction) {
    const index = state.fieldOrder.indexOf(id);
    if (index < 0) return;
    const next = index + direction;
    if (next < 0 || next >= state.fieldOrder.length) return;
    const order = state.fieldOrder.slice();
    [order[index], order[next]] = [order[next], order[index]];
    state.fieldOrder = order;
    syncFields(id, direction < 0 ? 'up' : 'down');
  }

  function reorderField(dragId, targetId) {
    if (!dragId || !targetId || dragId === targetId) return;
    if (!state.fields.has(dragId) || !state.fields.has(targetId)) return;
    const order = state.fieldOrder.slice();
    const from = order.indexOf(dragId);
    const to = order.indexOf(targetId);
    if (from < 0 || to < 0) return;
    order.splice(from, 1);
    const targetIndex = order.indexOf(targetId);
    const insertAt = targetIndex < 0 ? order.length : from < to ? targetIndex + 1 : targetIndex;
    order.splice(insertAt, 0, dragId);
    state.fieldOrder = order;
    syncFields(dragId, 'toggle');
  }

  function handleFieldClick(event) {
    const chip = event.target.closest('.field-chip');
    if (!chip) return;
    const id = chip.dataset.field;
    const move = event.target.closest('[data-move]');
    if (move) {
      moveField(id, Number(move.dataset.move));
      return;
    }
    if (event.target.closest('[data-action="toggle"]')) toggleField(id);
  }

  function handleFieldPointerDown(event) {
    const handle = event.target.closest('[data-drag-handle]');
    if (!handle) return;
    const chip = handle.closest('.field-chip');
    if (!chip || !state.fields.has(chip.dataset.field)) return;
    event.preventDefault();
    state.dragField = chip.dataset.field;
    state.dragTarget = null;
    chip.classList.add('is-dragging');
    document.addEventListener('pointermove', handleFieldPointerMove);
    document.addEventListener('pointerup', handleFieldPointerUp);
    document.addEventListener('pointercancel', handleFieldPointerUp);
  }

  function handleFieldPointerMove(event) {
    if (!state.dragField) return;
    event.preventDefault();
    const under = document.elementFromPoint(event.clientX, event.clientY);
    const chip = under ? under.closest('.field-chip') : null;
    const target =
      chip && state.fields.has(chip.dataset.field) && chip.dataset.field !== state.dragField
        ? chip.dataset.field
        : null;
    state.dragTarget = target;
    $$('.field-chip.is-drag-over', dom.fieldToggles).forEach((item) => item.classList.remove('is-drag-over'));
    if (target) chip.classList.add('is-drag-over');
  }

  function handleFieldPointerUp() {
    document.removeEventListener('pointermove', handleFieldPointerMove);
    document.removeEventListener('pointerup', handleFieldPointerUp);
    document.removeEventListener('pointercancel', handleFieldPointerUp);
    const dragId = state.dragField;
    const target = state.dragTarget;
    state.dragField = null;
    state.dragTarget = null;
    $$('.field-chip', dom.fieldToggles).forEach((item) => item.classList.remove('is-dragging', 'is-drag-over'));
    if (dragId && target) reorderField(dragId, target);
  }

  function updateSummary() {
    dom.fieldCount.textContent = String(state.fieldOrder.length);
    dom.visibleCount.textContent = String(state.visibleCount);
    dom.exportBtn.title = `导出当前 ${state.fieldOrder.length} 个字段`;
  }

  /* ----------------------------------------------------------------- table */

  function renderTable() {
    renderUnitToggles();
    const fragment = document.createDocumentFragment();

    const blank = document.createElement('span');
    blank.style.gridColumn = '1';
    blank.style.gridRow = '1';
    blank.setAttribute('aria-hidden', 'true');
    fragment.appendChild(blank);

    for (let group = 1; group <= 18; group += 1) {
      const head = document.createElement('div');
      head.className = 'group-head';
      head.textContent = String(group);
      head.style.gridColumn = String(group + 1);
      head.style.gridRow = '1';
      head.setAttribute('aria-hidden', 'true');
      fragment.appendChild(head);
    }

    for (let period = 1; period <= 7; period += 1) {
      const label = document.createElement('div');
      label.className = 'period-label';
      label.textContent = String(period);
      label.style.gridColumn = '1';
      label.style.gridRow = String(period + 1);
      label.setAttribute('aria-hidden', 'true');
      fragment.appendChild(label);
    }

    ELEMENTS.forEach((element) => {
      if (F_BLOCK.has(element.z) || !element.group) return;
      if (element.z === 1 && state.hPosition === 'top') return;
      const tile = createElementTile(element);
      tile.style.gridRow = String(element.period + 1);
      tile.style.gridColumn = String(element.group + 1);
      fragment.appendChild(tile);
    });

    const laPlaceholder = createPlaceholder('57–71', '镧系');
    laPlaceholder.style.gridRow = '7';
    laPlaceholder.style.gridColumn = '4';
    fragment.appendChild(laPlaceholder);

    const acPlaceholder = createPlaceholder('89–103', '锕系');
    acPlaceholder.style.gridRow = '8';
    acPlaceholder.style.gridColumn = '4';
    fragment.appendChild(acPlaceholder);

    const gap = document.createElement('div');
    gap.className = 'fblock-gap';
    gap.style.gridRow = '9';
    gap.setAttribute('aria-hidden', 'true');
    fragment.appendChild(gap);

    appendFBlock(fragment, 57, 71, 10, 'lanthanide', '镧系', '57–71');
    appendFBlock(fragment, 89, 103, 11, 'actinide', '锕系', '89–103');

    dom.periodicGrid.replaceChildren(fragment);
    dom.periodicGrid.style.zoom = String(state.tableZoom);
    applySearch({ silent: true });
    if (state.selectedZ) markSelected(state.selectedZ, false);
    syncCellSize();
    fitOxidationCells();
    renderSample();
  }

  function observeGridSize() {
    if (typeof ResizeObserver === 'undefined' || !dom.periodicGrid) return;
    dom.gridObserver = new ResizeObserver(() => syncCellSize());
    dom.gridObserver.observe(dom.periodicGrid);
  }

  function syncCellSize() {
    const tile = dom.periodicGrid.querySelector('.element');
    if (!tile) return;
    const zoom = state.tableZoom || 1;
    const width = tile.getBoundingClientRect().width / zoom;
    if (!width) return;
    const next = `${width.toFixed(2)}px`;
    if (dom.periodicGrid.style.getPropertyValue('--cell-min') !== next) {
      dom.periodicGrid.style.setProperty('--cell-min', next);
    }
  }

  function renderSample() {
    if (!dom.sampleTileSlot || !dom.sampleRows) return;
    const hydrogen = BY_Z.get(1);
    if (!hydrogen) return;

    const tile = createElementTile(hydrogen);
    tile.classList.add('sample-tile');
    dom.sampleTileSlot.replaceChildren(tile);
    if (dom.sampleTitle) dom.sampleTitle.textContent = state.hPosition === 'top' ? 'H · 正上方' : 'H 样例';

    const rows = [
      ['原子序数', String(hydrogen.z), '', false],
      ['符号', hydrogen.symbol, '', false],
    ];
    selectedFields().forEach((field) => {
      if (field.id === 'name') {
        rows.push([field.label, hydrogen.nameZh, '', false]);
      } else if (field.id === 'nameEn') {
        rows.push([field.label, hydrogen.nameEn, '', false]);
      } else if (field.id === 'valence') {
        rows.push([field.label, renderValence(hydrogen, 'valence-config sample-valence'), '', true]);
      } else if (field.id === 'oxidationStates') {
        const html = renderOxidationStates(hydrogen, 'oxidation-values');
        rows.push([field.label, html || '—', '', Boolean(html)]);
      } else if (field.id === 'emissionSpectrum') {
        const html = renderSpectrum(hydrogen, 'sample-spectrum');
        rows.push([field.label, html || '—', '', Boolean(html)]);
      } else if (field.id === 'discoverer') {
        rows.push([field.label, discovererText(hydrogen) || '—', '', false, true]);
      } else {
        const value = plainValue(hydrogen, field.id);
        const unit = state.unitFields.has(field.id) ? unitFor(hydrogen, field.id) : '';
        rows.push([field.label, value === null || value === '' ? '—' : value, unit, false]);
      }
    });

    dom.sampleRows.innerHTML = rows
      .map(
        ([label, value, unit, raw, cycle]) => `<div class="sample-row${cycle ? ' is-cycle-discoverer' : ''}"${cycle ? ' data-cycle-discoverer="1" title="点击切换发现者语言：英文 → 中文 → 双语 → 关闭"' : ''}>
          <span class="sample-label">${escapeHtml(label)}</span>
          <span class="sample-value">${raw ? value : escapeHtml(value)}${unit ? `<em>${escapeHtml(unit)}</em>` : ''}</span>
        </div>`,
      )
      .join('');
  }

  function createElementTile(element) {
    const selected = selectedFields();
    const square = selected.length <= 1;
    const phaseClass = element.phase === '气态' ? 'gas' : element.phase === '液态' ? 'liquid' : 'solid';

    const values = selected
      .map((field) => {
        if (field.id === 'name') {
          return `<span class="cell-name">${escapeHtml(element.nameZh)}</span>`;
        }
        if (field.id === 'nameEn') {
          return `<span class="cell-name-en">${escapeHtml(element.nameEn)}</span>`;
        }
        if (field.id === 'valence') {
          return `<span class="cell-value" title="${escapeAttr(field.label)}">${renderValence(element, 'valence-config')}</span>`;
        }
        if (field.id === 'oxidationStates') {
          const html = renderOxidationStates(element, 'cell-value cell-oxidation');
          return html || '<span class="cell-value is-missing">—</span>';
        }
        if (field.id === 'emissionSpectrum') {
          return element.emissionSpectrum
            ? `<span class="cell-spectrum"><img src="${escapeAttr(element.emissionSpectrum)}" alt=""></span>`
            : '<span class="cell-value is-missing">—</span>';
        }
        const value = displayWithUnit(element, field.id);
        const missing = value === null || value === '';
        const shownUnit = Boolean(unitFor(element, field.id) && state.unitFields.has(field.id) && !missing);
        const discovererClass =
          field.id === 'discoverer'
            ? ` cell-discoverer${value && value.length > 40 ? ' is-xlong' : value && value.length > 22 ? ' is-long' : ''}`
            : '';
        const valueTitle = field.id === 'discoverer'
          ? '发现者：点击切换语言（英文 → 中文 → 双语 → 关闭）'
          : field.label;
        return `<span class="cell-value${missing ? ' is-missing' : ''}${shownUnit ? ' has-unit' : ''}${discovererClass}" title="${escapeAttr(valueTitle)}">${missing ? '—' : escapeHtml(value)}</span>`;
      })
      .join('');

    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = `element${square ? ' is-square' : ''}`;
    tile.dataset.z = String(element.z);
    tile.dataset.predicted = element.predicted ? 'true' : 'false';
    tile.dataset.phase = phaseClass;
    tile.style.setProperty('--cat', categoryColor(element.category));
    tile.setAttribute('aria-label', ariaDescription(element, selected));

    const tooltip = selected
      .map((field) => {
        const value = field.id === 'emissionSpectrum'
          ? (element.emissionSpectrum ? '光谱图' : '—')
          : plainValue(element, field.id) || '—';
        const unit = unitFor(element, field.id);
        const showUnit = unit && state.unitFields.has(field.id) && value !== '—';
        const label = field.id === 'oxidationStates' && element.oxidationPredicted
          ? '常见价态（预测）'
          : field.label;
        return `${label}: ${value}${showUnit ? ' ' + unit : ''}`;
      })
      .join('\n');
    tile.title = `${element.z} ${element.nameZh} ${element.symbol}${tooltip ? '\n' + tooltip : ''}`;

    tile.innerHTML = `
      <span class="cell-number">${element.z}</span>
      <span class="cell-symbol">${escapeHtml(element.symbol)}</span>
      ${values ? `<span class="cell-props">${values}</span>` : ''}`;

    return tile;
  }

  function createPlaceholder(range, label) {
    const placeholder = document.createElement('div');
    placeholder.className = 'placeholder';
    placeholder.setAttribute('aria-hidden', 'true');
    placeholder.innerHTML = `<strong>${escapeHtml(range)}</strong><span>${escapeHtml(label)}</span>`;
    return placeholder;
  }

  function appendFBlock(fragment, start, end, row, categoryId, label, range) {
    const category = CATEGORIES[categoryId];
    const blockLabel = document.createElement('div');
    blockLabel.className = 'fblock-label';
    blockLabel.style.gridColumn = '1 / span 3';
    blockLabel.style.gridRow = String(row);
    blockLabel.innerHTML = `<strong>${escapeHtml(label)}</strong><span>${escapeHtml(range)}</span>`;
    fragment.appendChild(blockLabel);

    for (let z = start; z <= end; z += 1) {
      const element = BY_Z.get(z);
      if (!element) continue;
      const tile = createElementTile(element);
      tile.style.gridRow = String(row);
      tile.style.gridColumn = String(4 + (z - start));
      fragment.appendChild(tile);
    }
  }

  function ariaDescription(element, valueFields) {
    const pieces = [`原子序数 ${element.z}`, element.nameZh, element.symbol];
    valueFields.forEach((field) => {
      if (field.id === 'emissionSpectrum') {
        if (element.emissionSpectrum) pieces.push('发射光谱');
        return;
      }
      const value = plainValue(element, field.id);
      if (value) {
        const label = field.id === 'oxidationStates' && element.oxidationPredicted
          ? '常见价态（预测）'
          : field.label;
        pieces.push(`${label} ${value}`);
      }
    });
    if (element.predicted) pieces.push('超重元素');
    if (element.oxidationPredicted) pieces.push('价态为理论预测');
    return pieces.join('，');
  }

  function markSelected(z, scroll = true) {
    $$('.element.is-selected', dom.periodicGrid).forEach((tile) => tile.classList.remove('is-selected'));
    if (!z) return;
    const tile = dom.periodicGrid.querySelector(`.element[data-z="${z}"]`);
    if (!tile) return;
    tile.classList.add('is-selected');
    if (scroll) tile.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  /* -------------------------------------------------------------- values */

  function renderValence(element, className) {
    const orbitals = element.valenceOrbitals || [];
    return `<span class="${className}">${orbitals
      .map(
        (item) =>
          `<span class="orbital">${escapeHtml(item.orbital)}</span><span class="electron-count">${item.count}</span>`,
      )
      .join('')}</span>`;
  }

  function renderOxidationStates(element, className) {
    const states = element.oxidationStates || [];
    if (!states.length) return '';
    const common = element.mostCommonOxidationState;
    const many = states.length >= 5;
    const predicted = Boolean(element.oxidationPredicted);
    const gap = states.length >= 7 ? 2 : states.length >= 6 ? 2.5 : 3.5;
    const fontSize = states.length >= 7 ? 8 : states.length >= 6 ? 9.5 : 11.5;
    return `<span class="${className}${many ? ' is-many' : ''}${predicted ? ' is-predicted' : ''}"${many ? ` style="--ox-gap:${gap}px;--ox-font:${fontSize}px"` : ''}>${states
      .map((state) => `<span class="ox-state${state === common ? ' is-main' : ''}">${escapeHtml(state)}</span>`)
      .join('')}</span>`;
  }

  function fitOxidationCells() {
    if (!dom.periodicGrid) return;
    $$('.cell-oxidation.is-many', dom.periodicGrid).forEach((node) => {
      node.style.fontSize = '';
      const available = node.clientWidth - 2.5;
      if (available <= 0) return;
      const children = Array.from(node.children);
      if (!children.length) return;
      const gap = parseFloat(getComputedStyle(node).columnGap) || 0;
      const contentWidth = () =>
        children.reduce((sum, child) => sum + child.getBoundingClientRect().width, 0) +
        gap * (children.length - 1);
      let size = parseFloat(getComputedStyle(node).fontSize) || 8;
      let guard = 0;
      while (contentWidth() > available + 0.5 && size > 5.2 && guard < 20) {
        size = Math.max(5.2, size - 0.25);
        node.style.fontSize = `${size}px`;
        guard += 1;
      }
    });
  }

  function renderSpectrum(element, className) {
    if (!element.emissionSpectrum) return '';
    return `<span class="${className}"><img src="${escapeAttr(element.emissionSpectrum)}" alt="可见光发射光谱"></span>`;
  }

  function densityValue(element) {
    if (element.density === null || element.density === undefined) return null;
    const number = element.phase === '气态' ? Number(element.density) * 1e6 : Number(element.density);
    return formatNumber(number, 4);
  }

  function unitFor(element, fieldId) {
    if (fieldId === 'density') return element.phase === '气态' ? 'g/m³' : 'g/cm³';
    if (fieldId === 'mass') return 'g/mol';
    return F_BY_ID.get(fieldId)?.unit || '';
  }

  function plainValue(element, fieldId) {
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
        return formatNumber(element.electronegativity, 2);
      case 'density':
        return densityValue(element);
      case 'atomicRadius':
        return integer(element.atomicRadius);
      case 'vdwRadius':
        return integer(element.vdwRadius);
      case 'covalentRadius':
        return integer(element.covalentRadius);
      case 'thermalConductivity':
        return formatNumber(element.thermalConductivity, 4);
      case 'mohs':
        return formatNumber(element.mohs, 2);
      case 'meltingPoint':
        return formatNumber(element.meltingPoint, 1);
      case 'boilingPoint':
        return formatNumber(element.boilingPoint, 1);
      case 'discovered':
        return element.discovered && element.discovered !== '—' ? element.discovered : null;
      case 'oxidationStates':
        return element.oxidationStates && element.oxidationStates.length ? element.oxidationStates.join(' ') : null;
      case 'ionizationEnergy':
        return formatNumber(element.ionizationEnergy, 3);
      case 'crystalStructure':
        return element.crystalStructure || null;
      case 'latticeConstant':
        return formatNumber(element.latticeConstant, 3);
      case 'discoverer':
        return discovererText(element) || null;
      case 'emissionSpectrum':
        return element.emissionSpectrum ? '光谱图' : null;
      default:
        return null;
    }
  }

  function displayValue(element, fieldId) {
    return plainValue(element, fieldId);
  }

  function displayWithUnit(element, fieldId) {
    const value = displayValue(element, fieldId);
    if (value === null || value === '') return value;
    const unit = unitFor(element, fieldId);
    if (unit && state.unitFields.has(fieldId)) return `${value} ${unit}`;
    return value;
  }

  function formatNumber(value, digits) {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    if (!Number.isFinite(number)) return null;
    if (number > 0 && number < 0.001) return number.toExponential(2);
    return String(Number(number.toFixed(digits)));
  }

  function integer(value) {
    if (value === null || value === undefined) return null;
    return String(Math.round(Number(value)));
  }

  /* ----------------------------------------------------------------- search */

  function applySearch(options = {}) {
    const query = state.query.trim().toLowerCase();
    let visible = 0;
    $$('.element', dom.periodicGrid).forEach((tile) => {
      const element = BY_Z.get(Number(tile.dataset.z));
      if (!element) return;
      const haystack = `${element.z} ${element.symbol} ${element.nameZh} ${element.nameEn}`.toLowerCase();
      const match = !query || haystack.includes(query);
      tile.classList.toggle('is-muted', !match);
      if (match) visible += 1;
    });
    if (state.hPosition === 'top') {
      const hydrogen = BY_Z.get(1);
      if (hydrogen) {
        const haystack = `${hydrogen.z} ${hydrogen.symbol} ${hydrogen.nameZh} ${hydrogen.nameEn}`.toLowerCase();
        if (!query || haystack.includes(query)) visible += 1;
      }
    }
    state.visibleCount = visible;
    updateSummary();
    if (!options.silent && dom.searchInput.value !== state.query) {
      /* no-op: input already holds the query */
    }
  }

  function handleSearch() {
    state.query = dom.searchInput.value;
    applySearch();
  }

  function clearSearch() {
    if (!dom.searchInput.value) return;
    dom.searchInput.value = '';
    state.query = '';
    applySearch();
  }

  function renderLegend() {
    dom.legend.innerHTML = Object.entries(CATEGORIES)
      .filter(([id]) => id !== 'unknown')
      .map(
        ([id, category]) => `<span class="legend-item" data-category="${id}">
          <span class="legend-swatch" style="--cat:${categoryColor(id)}"></span>${escapeHtml(category.label)}
        </span>`,
      )
      .join('');
  }

  /* ----------------------------------------------------------------- drawer */

  function openDetail(z) {
    const element = BY_Z.get(Number(z));
    if (!element) return;
    state.lastFocused = document.activeElement;
    state.selectedZ = element.z;
    renderDrawer(element);
    const body = dom.drawerContent.querySelector('.drawer-body');
    if (body) body.scrollTop = 0;
    markSelected(element.z, true);
    window.clearTimeout(state.closeTimer);
    dom.drawerBackdrop.hidden = false;
    dom.drawer.classList.add('is-open');
    dom.drawer.setAttribute('aria-hidden', 'false');
    document.body.classList.add('drawer-open');
    try {
      history.replaceState(null, '', `#${element.symbol}`);
    } catch (error) {
      /* ignore */
    }
    window.setTimeout(() => $('[data-close-drawer]', dom.drawer)?.focus({ preventScroll: true }), 30);
  }

  function saveSpectrum(z) {
    const element = BY_Z.get(Number(z));
    if (!element || !element.emissionSpectrum) return;
    const anchor = document.createElement('a');
    anchor.href = element.emissionSpectrum;
    anchor.download = `spectrum-${element.symbol}.png`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    showToast(`已另存 ${element.symbol} 光谱图（1024×128，透明背景）`);
  }

  function closeDetail() {
    if (!state.selectedZ) return;
    state.selectedZ = null;
    markSelected(null, false);
    dom.drawer.classList.remove('is-open');
    dom.drawer.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('drawer-open');
    state.closeTimer = window.setTimeout(() => {
      dom.drawerBackdrop.hidden = true;
    }, 220);
    try {
      history.replaceState(null, '', location.pathname + location.search);
    } catch (error) {
      /* ignore */
    }
    if (state.lastFocused && typeof state.lastFocused.focus === 'function') {
      state.lastFocused.focus({ preventScroll: true });
    }
  }

  function stepDetail(direction) {
    if (!state.selectedZ) return;
    const nextZ = state.selectedZ + direction;
    if (nextZ >= 1 && nextZ <= 118) openDetail(nextZ);
  }

  function renderDrawer(element) {
    const category = CATEGORIES[element.category] || CATEGORIES.unknown;
    const groupText = element.category === 'lanthanide'
      ? '镧系'
      : element.category === 'actinide'
        ? '锕系'
        : element.group
          ? `第 ${element.group} 族`
          : '—';

    const selectedPropertyIds = state.fieldOrder.filter((id) => id !== 'name' && id !== 'nameEn');
    const restPropertyIds = FIELDS.map((field) => field.id).filter(
      (id) => id !== 'name' && id !== 'nameEn' && !state.fields.has(id),
    );
    const properties = [...selectedPropertyIds, ...restPropertyIds]
      .map((id) => F_BY_ID.get(id))
      .filter(Boolean)
      .map((field) => propertyRow(element, field))
      .join('');

    dom.drawerContent.innerHTML = `
      <div class="detail-hero" style="--cat:${categoryColor(element.category)}">
        <button class="drawer-close" type="button" data-close-drawer>关闭</button>
        <div class="hero-top">
          <div class="hero-symbol">${escapeHtml(element.symbol)}</div>
          <div class="hero-title">
            <h2 id="detailTitle">${escapeHtml(element.nameZh)} <small>${escapeHtml(element.nameEn)}</small></h2>
            <p class="hero-sub">${element.z} · ${escapeHtml(category.label)} · ${escapeHtml(element.phase)} · ${element.period} 周期</p>
          </div>
        </div>
      </div>
      <div class="drawer-body">
        <section class="drawer-section">
          <h3>电子结构</h3>
          <div class="electron-config">
            <div class="config-label">价层电子</div>
            ${renderValence(element, 'valence-large')}
            <div class="full-config">${escapeHtml(element.electronConfig)}</div>
            <div class="shell-list">${element.shells
              .map((count, index) => `<span>${SHELL_NAMES[index] || index + 1} ${count}</span>`)
              .join('')}</div>
          </div>
        </section>
        <section class="drawer-section">
          <h3>性质</h3>
          <div class="property-list">${properties}</div>
        </section>
        <section class="drawer-section">
          <h3>其他</h3>
          <div class="basic-list">
            <div class="basic-row"><span>原子序数</span><strong>${element.z}</strong></div>
            <div class="basic-row"><span>周期</span><strong>${element.period}</strong></div>
            <div class="basic-row"><span>族</span><strong>${escapeHtml(groupText)}</strong></div>
            <div class="basic-row"><span>区</span><strong>${escapeHtml(element.block)} 区</strong></div>
            <div class="basic-row"><span>标准状态</span><strong>${escapeHtml(element.phase)}</strong></div>
            <div class="basic-row"><span>放射性</span><strong>${element.radioactive ? '是' : '否'}</strong></div>
          </div>
        </section>
        <p class="source-note">数据来源与口径见页面底部“数据来源与口径”。缺失实验值显示为 —；常见价态金色为最常见价态（Z ≥ 104 为理论预测，Og 尚无实验化学数据）。</p>
      </div>
      <div class="drawer-nav">
        <button type="button" data-prev ${element.z === 1 ? 'disabled' : ''}>上一个</button>
        <span class="drawer-nav-count">${element.z} / 118</span>
        <button type="button" data-next ${element.z === 118 ? 'disabled' : ''}>下一个</button>
      </div>`;
  }

  function propertyRow(element, field) {
    const value = field.id === 'valence' ? null : plainValue(element, field.id);
    const unit = unitFor(element, field.id);
    let extra = '';
    if (field.id === 'mass') {
      extra = massNote(element);
    } else if (field.id === 'mohs' && element.notes && element.notes.mohs) {
      extra = element.notes.mohs;
    } else if (field.id === 'oxidationStates') {
      const predictedNote = element.oxidationPredicted
        ? (element.z === 118
          ? '；超重元素价态均为理论预测，Og 尚无实验化学数据'
          : '；超重元素价态均为理论预测')
        : '';
      extra = `金色为最常见价态${predictedNote}`;
    } else if (field.id === 'discoverer') {
      extra = '点击名字可切换：英文 → 中文 → 双语 → 关闭';
    } else if (field.id === 'latticeConstant') {
      extra = '常压、室温附近';
    }
    const modeName = state.discovererMode === 'zh' ? '中文' : state.discovererMode === 'both' ? '双语' : '英文';
    const label = field.id === 'oxidationStates' && element.oxidationPredicted
      ? '常见价态（预测）'
      : field.id === 'discoverer'
        ? `发现者（${modeName}）`
        : field.label;
    let valueHtml;
    let missing = false;
    if (field.id === 'valence') {
      valueHtml = renderValence(element, 'valence-large');
    } else if (field.id === 'oxidationStates') {
      const html = renderOxidationStates(element, 'oxidation-values');
      missing = !html;
      valueHtml = html || '—';
    } else if (field.id === 'emissionSpectrum') {
      const html = renderSpectrum(element, 'detail-spectrum');
      missing = !html;
      valueHtml = html
        ? `${html}<button class="spectrum-save" type="button" data-save-spectrum="${element.z}" title="另存为透明背景矩形 PNG（1024×128）">另存光谱图</button>`
        : '—';
    } else if (value === null) {
      missing = true;
      valueHtml = '—';
    } else {
      valueHtml = escapeHtml(value);
    }
    const showUnit =
      !missing &&
      value !== null &&
      unit &&
      state.unitFields.has(field.id) &&
      field.id !== 'emissionSpectrum' &&
      field.id !== 'oxidationStates';
    return `<div class="property-row">
      <div class="property-label">${escapeHtml(label)}</div>
      <div class="property-value${missing ? ' is-missing' : ''}${field.id === 'emissionSpectrum' ? ' is-spectrum' : ''}${field.id === 'discoverer' ? ' is-cycle-discoverer' : ''}"${field.id === 'discoverer' ? ' title="点击切换发现者语言：英文 → 中文 → 双语 → 关闭"' : ''}>
        <span>${valueHtml}</span>${showUnit ? `<em>${escapeHtml(unit)}</em>` : ''}
      </div>
      ${extra ? `<div class="property-extra">${escapeHtml(extra)}</div>` : ''}
    </div>`;
  }

  function massNote(element) {
    if (element.massStandard) {
      if (String(element.massStandard).startsWith('[')) return `标准原子量 ${element.massStandard}`;
      return `标准原子量 ${element.massStandard}`;
    }
    return META.radioactiveMassNote || '无标准原子量；显示值为最长寿同位素质量数。';
  }

  /* ---------------------------------------------------------------- dialogs */

  function openExport() {
    if (!window.ExportEngine) {
      showToast('导出模块未加载', true);
      return;
    }
    window.ExportEngine.open({
      fields: state.fieldOrder.slice(),
      palette: state.palette,
      unitFields: Array.from(state.unitFields),
      hPosition: state.hPosition,
      discovererMode: state.discovererMode,
      onNotify: showToast,
    });
  }

  function openAbout() {
    if (typeof dom.aboutDialog.showModal === 'function') dom.aboutDialog.showModal();
    else dom.aboutDialog.setAttribute('open', '');
  }

  function closeDialog(id) {
    const dialog = document.getElementById(id);
    if (!dialog) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  function renderAbout() {
    const sourceItems = (META.sources || [])
      .map(
        (source, index) => `<div class="source-item">
          <span class="source-index">${index + 1}</span>
          <div>
            <a href="${escapeAttr(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.name)}</a>
            <p>${escapeHtml(source.used)}</p>
          </div>
        </div>`,
      )
      .join('');

    const labels = {
      nameEn: '英文名称',
      mass: '相对原子质量',
      valence: '价层电子',
      electronegativity: '电负性',
      density: '密度',
      atomicRadius: '原子半径',
      vdwRadius: '范德华半径',
      covalentRadius: '共价半径',
      thermalConductivity: '导热系数',
      mohs: '莫氏硬度',
      meltingPoint: '熔点',
      boilingPoint: '沸点',
      discovered: '发现年份',
      oxidationStates: '常见价态',
      ionizationEnergy: '电离势',
      crystalStructure: '晶体结构',
      latticeConstant: '晶格常数',
      discoverer: '发现者',
      emissionSpectrum: '发射光谱',
    };
    const definitionItems = Object.entries(META.definitions || {})
      .filter(([key]) => labels[key])
      .map(
        ([key, text]) => `<div class="definition">
          <strong>${escapeHtml(labels[key])}</strong>
          <p>${escapeHtml(text)}</p>
        </div>`,
      )
      .join('');

    dom.aboutBody.innerHTML = `
      <p class="about-lede">页面为离线静态数据；相对原子质量采用 IUPAC/CIAAW 2024，无标准原子量者按 CIAAW/NUBASE2026 的质量数显示。数据核验日期：${escapeHtml(META.generatedAt || '2026-12-19')}。</p>
      <section class="about-section">
        <h3>数据来源</h3>
        <div class="source-list">${sourceItems}</div>
      </section>
      <section class="about-section">
        <h3>字段口径</h3>
        <div class="definitions">${definitionItems}</div>
      </section>
      <section class="about-section">
        <h3>缺失值与预测值</h3>
        <p class="about-footnote">${escapeHtml(META.missingPolicy || '实验值缺失时显示 —。')}
          原子序数旁的 † 表示超重元素（Z ≥ 104），其电子排布及部分性质为理论预测；锕系末端少量数据为文献估计。相对原子质量单位为 g/mol；气体密度换算为 g/m³，固体、液体为 g/cm³。常见价态取自 PubChem，金色加粗（浅色背景加下划线）为最常见价态；Z ≥ 104 的价态均为理论预测，Og 尚无实验化学数据（−1、0、+1、+2、+4、+6 均为预测值）。字段单位可在“单位”行逐项开关，密度单位按气体/凝聚态自动切换；元素背景色可在“配色”中切换；H 位置可在 Li 上方与整表正上方之间切换。发现者可切换英文、中文、双语或关闭；导出时可附数据说明、并切换是否包含 H 样例；光谱图可在详情中另存为 1024×128 透明背景矩形 PNG。</p>
      </section>`;
  }

  /* ----------------------------------------------------------------- events */

  function bindEvents() {
    dom.fieldToggles.addEventListener('click', handleFieldClick);
    dom.fieldToggles.addEventListener('pointerdown', handleFieldPointerDown);
    $('#selectAllFields').addEventListener('click', () => {
      const canonical = fieldIds();
      const indices = state.fieldOrder.map((id) => canonical.indexOf(id));
      const canonicalSubsequence = indices.every(
        (value, index) => value >= 0 && (index === 0 || value > indices[index - 1]),
      );
      if (canonicalSubsequence) {
        setFields(canonical);
        return;
      }
      const order = state.fieldOrder.slice();
      canonical.forEach((id) => {
        if (!state.fields.has(id)) order.push(id);
      });
      setFields(order);
    });
    $('#clearFields').addEventListener('click', () => setFields([]));
    $('#resetFields').addEventListener('click', () => setFields(DEFAULT_FIELDS));
    dom.paletteSelect?.addEventListener('change', (event) => {
      state.palette = event.target.value;
      applyPalette();
    });
    dom.hPositionSelect?.addEventListener('change', (event) => setHPosition(event.target.value));
    dom.unitToggles?.addEventListener('change', handleUnitToggle);
    $$('[data-unit-all]').forEach((button) => {
      button.addEventListener('click', () => setAllUnits(button.dataset.unitAll === '1'));
    });
    dom.rotateTableBtn?.addEventListener('click', openRotate);
    dom.rotateExitBtn?.addEventListener('click', () => closeRotate());
    $$('[data-zoom]').forEach((button) => button.addEventListener('click', handleZoomClick));
    const landscapeQuery = window.matchMedia('(orientation: landscape)');
    const handleOrientation = (event) => {
      if (event.matches && state.rotating) closeRotate({ focus: false });
    };
    if (landscapeQuery.addEventListener) landscapeQuery.addEventListener('change', handleOrientation);
    else if (landscapeQuery.addListener) landscapeQuery.addListener(handleOrientation);
    window.addEventListener('resize', () => {
      if (state.rotating && window.innerWidth > 900) closeRotate({ focus: false });
      else fitOxidationCells();
    });
    dom.searchInput.addEventListener('input', handleSearch);
    dom.searchInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        const first = $('.element:not(.is-muted)', dom.periodicGrid);
        if (first) openDetail(Number(first.dataset.z));
      }
      if (event.key === 'Escape') clearSearch();
    });

    dom.periodicGrid.addEventListener('click', (event) => {
      if (event.target.closest('.cell-discoverer')) {
        cycleDiscoverer();
        return;
      }
      const tile = event.target.closest('.element');
      if (tile) openDetail(Number(tile.dataset.z));
    });

    dom.sampleTileSlot.addEventListener('click', (event) => {
      if (event.target.closest('.element')) openDetail(1);
    });

    dom.sampleRows.addEventListener('click', (event) => {
      if (event.target.closest('.is-cycle-discoverer')) cycleDiscoverer();
    });

    dom.drawerContent.addEventListener('click', (event) => {
      if (event.target.closest('.is-cycle-discoverer')) {
        cycleDiscoverer();
      } else if (event.target.closest('[data-close-drawer]')) closeDetail();
      else if (event.target.closest('[data-save-spectrum]')) {
        saveSpectrum(event.target.closest('[data-save-spectrum]').dataset.saveSpectrum);
      } else if (event.target.closest('[data-prev]')) stepDetail(-1);
      else if (event.target.closest('[data-next]')) stepDetail(1);
    });

    dom.drawerBackdrop.addEventListener('click', closeDetail);
    dom.exportBtn.addEventListener('click', openExport);
    $('#aboutBtn').addEventListener('click', openAbout);
    $('#footerAboutBtn').addEventListener('click', openAbout);

    $$('[data-close-dialog]').forEach((button) => {
      button.addEventListener('click', () => closeDialog(button.dataset.closeDialog));
    });

    [dom.exportDialog, dom.aboutDialog].forEach((dialog) => {
      if (!dialog) return;
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) closeDialog(dialog.id);
      });
    });

    document.addEventListener('keydown', handleGlobalKeydown);
  }

  function handleGlobalKeydown(event) {
    const dialogOpen = Boolean(document.querySelector('dialog[open]'));
    const target = event.target;
    const typing =
      target instanceof HTMLElement &&
      (target.matches('input, textarea, select') || target.isContentEditable);

    if (event.key === '/' && !typing && !dialogOpen && !state.rotating) {
      event.preventDefault();
      dom.searchInput.focus();
      return;
    }

    if (event.key === 'Escape') {
      if (state.selectedZ && !dialogOpen) {
        event.preventDefault();
        closeDetail();
      } else if (state.rotating && !dialogOpen) {
        event.preventDefault();
        closeRotate();
      } else if (!dialogOpen && state.query) {
        clearSearch();
      }
      return;
    }

    if (state.rotating && !state.selectedZ) return;
    if (!state.selectedZ || dialogOpen || typing) return;

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      stepDetail(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      stepDetail(1);
    } else if (event.key === 'Tab') {
      trapDrawerFocus(event);
    }
  }

  function trapDrawerFocus(event) {
    const focusable = $$('button:not([disabled]), a[href]', dom.drawer).filter((node) => node.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /* ------------------------------------------------------------------ utils */

  let toastTimer = 0;

  function showToast(message, isError = false) {
    if (!dom.toast) return;
    dom.toast.textContent = message;
    dom.toast.classList.toggle('is-error', Boolean(isError));
    dom.toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => dom.toast.classList.remove('is-visible'), 2200);
  }

  function elementFromHash(hash) {
    const raw = String(hash || '').replace(/^#/, '').trim();
    if (!raw) return null;
    const numeric = Number(raw);
    if (Number.isInteger(numeric) && numeric >= 1 && numeric <= 118) return BY_Z.get(numeric);
    const symbol = raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
    return ELEMENTS.find((element) => element.symbol === symbol) || null;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function escapeAttr(value) {
    return escapeHtml(value).replaceAll('`', '&#96;');
  }

  window.PeriodTableApp = {
    elements: ELEMENTS,
    meta: META,
    getState: () => ({
      fields: state.fieldOrder.slice(),
      units: Array.from(state.unitFields),
      palette: state.palette,
      hPosition: state.hPosition,
      discovererMode: state.discovererMode,
      tableZoom: state.tableZoom,
      query: state.query,
      selectedZ: state.selectedZ,
      visibleCount: state.visibleCount,
    }),
    setFields,
    cycleDiscoverer,
    search(value) {
      dom.searchInput.value = value;
      handleSearch();
    },
    openDetail,
    closeDetail,
    stepDetail,
    openExport,
    openAbout,
    showToast,
    plainValue,
  };
})();
