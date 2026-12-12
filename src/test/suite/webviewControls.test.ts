import * as assert from 'assert';

// ---------------------------------------------------------------------------
// DOM setup via jsdom — must happen BEFORE requiring controls.js
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require('jsdom');
import { SEARCH_BAR_HTML } from '../../webviewSearchBar';

/** Build the minimal HTML that controls.js accesses at module load time. */
function makeDOM() {
  const html = `<!DOCTYPE html><html><body>
    <button id="settings-btn"></button>
    <div id="settings-panel"></div>
    <button id="btn-layout-dynamic"></button>
    <button id="btn-layout-static"></button>
    <button id="btn-engine-shelf"></button>
    <button id="btn-engine-global"></button>
    ${SEARCH_BAR_HTML}
    <input id="toggle-arrows" type="checkbox" checked />
    <input id="toggle-same-file-edges" type="checkbox" checked />
    <input id="slider-text-fade" type="range" value="0.5" /><span id="val-text-fade">0.5</span>
    <input id="slider-node-size" type="range" value="2.5" /><span id="val-node-size">2.5</span>
    <input id="slider-text-size" type="range" value="1" /><span id="val-text-size">1</span>
    <input id="slider-link-thickness" type="range" value="4" /><span id="val-link-thickness">4</span>
    <input id="slider-center-force" type="range" value="1" /><span id="val-center-force">1</span>
    <input id="slider-repel-force" type="range" value="50" /><span id="val-repel-force">50</span>
    <input id="slider-link-force" type="range" value="1" /><span id="val-link-force">1</span>
    <div id="toggle-git-legend"><span class="tl-chevron">▾</span></div>
    <div id="git-legend-body"></div>
    <div id="toggle-folder-filters"><span class="tl-chevron">▾</span></div>
    <div id="folder-filters-body"></div>
    <button id="btn-git-mode"></button>
    <button id="btn-language-mode"></button>
    <div id="language-legend"></div>
    <button id="lib-doc-close"></button>
    <div id="lib-doc-popup"></div>
    <button id="lib-doc-goto-btn"></button>
    <button id="func-popup-close"></button>
    <div id="func-popup"></div>
    <button id="func-open-file-btn"></button>
    <textarea id="func-source-textarea"></textarea>
    <button id="func-save-btn"></button>
    <div id="func-header"></div>
    <div id="func-card" style="left:100px;top:100px;width:400px;height:300px;"></div>
    <div id="func-card-inner"></div>
    <div class="func-resize-handle" data-dir="n"></div>
    <div class="func-resize-handle" data-dir="s"></div>
    <div class="func-resize-handle" data-dir="e"></div>
    <div class="func-resize-handle" data-dir="w"></div>
    <div class="func-resize-handle" data-dir="ne"></div>
    <div class="func-resize-handle" data-dir="nw"></div>
    <div class="func-resize-handle" data-dir="se"></div>
    <div class="func-resize-handle" data-dir="sw"></div>
    <input id="slider-complexity" type="range" value="0.99" />
    <span id="val-complexity">0.99</span>
    <button id="btn-folder-mode"></button>
    <button id="btn-class-mode"></button>
    <input id="slider-folder-repel" type="range" value="0.25" /><span id="val-folder-repel">0.25</span>
    <input id="slider-file-repel" type="range" value="0.25" /><span id="val-file-repel">0.25</span>
    <div id="panel-forces">
      <p id="forces-hint" style="display:none"></p>
      <div id="row-center-force"></div><div id="row-repel-force"></div><div id="row-link-force"></div>
      <div id="row-file-cluster"><label id="label-file-cluster">File Cluster Force</label></div>
      <div id="row-folder-repel"></div><div id="row-file-repel"></div>
      <button id="btn-show-more-forces">show more forces</button>
      <div id="forces-advanced">
        <div id="row-link-distance"><input id="slider-link-distance" type="range" value="40" /><span id="val-link-distance">40</span></div>
        <div id="row-velocity-decay"><input id="slider-velocity-decay" type="range" value="0.3" /><span id="val-velocity-decay">0.3</span></div>
        <div id="row-collide-pad"><input id="slider-collide-pad" type="range" value="1.5" /><span id="val-collide-pad">1.5</span></div>
        <div id="row-slot-pad"><input id="slider-slot-pad" type="range" value="0" /><span id="val-slot-pad">0</span></div>
        <div id="row-repel-range"><input id="slider-repel-range" type="range" min="100" max="2000" step="25" value="2000" /><span id="val-repel-range">∞</span></div>
      </div>
    </div>
    <input id="slider-file-cluster" type="range" value="0.2" /><span id="val-file-cluster">0.2</span>
    <button id="btn-reset-layout"></button>
    <button id="btn-save-graph"></button>
    <button id="btn-open-browser"></button>
    <p id="browser-status" style="display:none"></p>
    <div id="tour-pill" hidden>
      <button id="tour-pill-start"><span id="tour-pill-sub"></span></button>
      <button id="tour-pill-dismiss"></button>
    </div>
  </body></html>`;
  return new JSDOM(html);
}

const dom = makeDOM();

// Install globals before requiring controls.js
(global as any).document = dom.window.document;
(global as any).window = dom.window;
(global as any).state = {
  gitMode: false,
  languageMode: false,
  folderMode: true,
  classMode: true,
  clusterGroupBy: 'file',
  hasFitted: false,
  complexityLevel: 0.99,
  expandedClusters: new Set(),
  clusterTimer: null,
  activeLibNode: null,
  hiddenFolders: new Set(),
  onlyShowFolder: null,
  funcPopups: new Map(),
  funcPopupZCounter: 200,
};
(global as any).settings = {
  showOrphans: true, showLibraries: false, arrows: true,
  textFadeThreshold: 0.5, nodeSize: 2.5, textSize: 1.0, linkThickness: 4,
  centerForce: 1, repelForce: 50, linkForce: 1,
  folderRepelForce: 0.25, fileRepelForce: 0.25, fileClusterForce: 0.2,
  linkDistance: 40, velocityDecay: 0.3, collidePad: 1.5, slotPad: 0,
  repelRange: 850,
};
(global as any).vscode = { postMessage: () => {} };

// Cross-module function stubs — controls.js calls these on events
(global as any).setLayoutMode = () => {};
(global as any).applyFilters = () => {};
(global as any).applyComplexity = () => {};
(global as any).applyDisplaySettings = () => {};
let sameFileApplied = 0;
(global as any).applySameFileEdges = () => { sameFileApplied++; };
// wireSlider captures its onInput callback by value at load time, so the stub
// counts calls into a module-level variable that suites can reset and read.
let rerunLayoutCallCount = 0;
(global as any).rerunLayout = () => { rerunLayoutCallCount++; };
(global as any).applyGitColors = () => {};
(global as any).fitToView = () => {};
(global as any).updateFuncHighlight = () => {};
(global as any).updateSaveBtn = () => {};
(global as any).highlightCode = () => '';

// Load controls.js (attaches all event listeners to existing DOM elements)
// eslint-disable-next-line @typescript-eslint/no-require-imports
require('../../../src/webview/controls.js');

// Also get applyResizeDelta / applySavedViewSettings / buildSavePayload for direct testing
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { applyResizeDelta, applySavedViewSettings, applySavedDrilldownState, applySavedFileFilters, fileFilterAllows, buildSavePayload, clearSearch, updateSearchCount, updateFolderPanel, tourPillSubline } = require('../../../src/webview/controls.js');

// The search bar's popover module, loaded the way the webview loads it (after controls.js); controls.js
// reaches its closeSearchFilters() as a global in the Escape chain.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const searchBar = require('../../../src/webview/searchBar.js');
(global as any).closeSearchFilters = searchBar.closeSearchFilters;

// Load popups.js factory for textarea handler tests
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createFuncPopupInstance, closeFuncPopupInstance } = require('../../../src/webview/popups.js');

// ---------------------------------------------------------------------------
// Helper: dispatch a synthetic event on a DOM element
// ---------------------------------------------------------------------------
function dispatch(el: any, type: string, props: Record<string, any> = {}) {
  const event = Object.assign(dom.window.document.createEvent('Event'), props);
  event.initEvent(type, true, true);
  el.dispatchEvent(event);
}

function dispatchKey(el: any, type: string, key: string, extra: Record<string, any> = {}) {
  const EventCtor = (dom.window as any).KeyboardEvent;
  const event = new EventCtor(type, { bubbles: true, cancelable: true, key, ...extra });
  el.dispatchEvent(event);
  return event;
}

// ---------------------------------------------------------------------------
// Suite: applyResizeDelta — pure resize math
// ---------------------------------------------------------------------------

suite('applyResizeDelta()', () => {
  function makeCard(left: number, top: number, w: number, h: number) {
    return { style: { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` } };
  }

  test('east handle → increases width', () => {
    const card = makeCard(100, 100, 400, 300);
    applyResizeDelta(card, 'e', 50, 0, 100, 100, 400, 300);
    assert.strictEqual(parseFloat(card.style.width), 450);
    assert.strictEqual(parseFloat(card.style.left), 100, 'left should not change for east resize');
  });

  test('south handle → increases height', () => {
    const card = makeCard(100, 100, 400, 300);
    applyResizeDelta(card, 's', 0, 50, 100, 100, 400, 300);
    assert.strictEqual(parseFloat(card.style.height), 350);
    assert.strictEqual(parseFloat(card.style.top), 100, 'top should not change for south resize');
  });

  test('west handle → increases width and adjusts left', () => {
    const card = makeCard(100, 100, 400, 300);
    applyResizeDelta(card, 'w', -50, 0, 100, 100, 400, 300);
    assert.strictEqual(parseFloat(card.style.width), 450);
    assert.strictEqual(parseFloat(card.style.left), 50, 'left should decrease for west resize');
  });

  test('north handle → increases height and adjusts top', () => {
    const card = makeCard(100, 100, 400, 300);
    applyResizeDelta(card, 'n', 0, -50, 100, 100, 400, 300);
    assert.strictEqual(parseFloat(card.style.height), 350);
    assert.strictEqual(parseFloat(card.style.top), 50, 'top should decrease for north resize');
  });

  test('southeast handle → increases both width and height', () => {
    const card = makeCard(100, 100, 400, 300);
    applyResizeDelta(card, 'se', 30, 20, 100, 100, 400, 300);
    assert.strictEqual(parseFloat(card.style.width), 430);
    assert.strictEqual(parseFloat(card.style.height), 320);
  });

  test('width clamped to minimum 320px', () => {
    const card = makeCard(100, 100, 400, 300);
    // Dragging west by 200px would make width = 200, but should clamp to 320
    applyResizeDelta(card, 'e', -200, 0, 100, 100, 400, 300);
    assert.ok(parseFloat(card.style.width) >= 320, 'width should not go below 320');
  });

  test('height clamped to minimum 200px', () => {
    const card = makeCard(100, 100, 400, 300);
    // Dragging north by 200px would make height = 100, but should clamp to 200
    applyResizeDelta(card, 's', 0, -200, 100, 100, 400, 300);
    assert.ok(parseFloat(card.style.height) >= 200, 'height should not go below 200');
  });

  test('northwest handle → adjusts all four dimensions', () => {
    const card = makeCard(100, 100, 400, 300);
    applyResizeDelta(card, 'nw', -30, -20, 100, 100, 400, 300);
    assert.ok(parseFloat(card.style.width) > 400, 'width should increase for nw resize (dragging left)');
    assert.ok(parseFloat(card.style.height) > 300, 'height should increase for nw resize (dragging up)');
    assert.ok(parseFloat(card.style.left) < 100, 'left should decrease for nw resize');
    assert.ok(parseFloat(card.style.top) < 100, 'top should decrease for nw resize');
  });
});

// ---------------------------------------------------------------------------
// Suite: Legend toggle (wireLegendToggle)
// ---------------------------------------------------------------------------

suite('Legend toggle (wireLegendToggle)', () => {
  test('click toggle-folder-filters header → body collapses (display:none)', () => {
    const header = dom.window.document.getElementById('toggle-folder-filters')!;
    const body = dom.window.document.getElementById('folder-filters-body')!;
    body.style.display = '';  // start expanded

    header.click();

    assert.strictEqual(body.style.display, 'none', 'body should be hidden after click');
  });

  test('second click on toggle-folder-filters header → body expands again', () => {
    const header = dom.window.document.getElementById('toggle-folder-filters')!;
    const body = dom.window.document.getElementById('folder-filters-body')!;
    body.style.display = 'none';  // start collapsed

    header.click();

    assert.strictEqual(body.style.display, '', 'body should be visible after second click');
  });

  test('click collapses → chevron gets "collapsed" class', () => {
    const header = dom.window.document.getElementById('toggle-folder-filters')!;
    const body = dom.window.document.getElementById('folder-filters-body')!;
    const chevron = header.querySelector('.tl-chevron')!;
    body.style.display = '';

    header.click();

    assert.ok(chevron.classList.contains('collapsed'), 'chevron should gain collapsed class when body hides');
  });

  test('second click expands → chevron loses "collapsed" class', () => {
    const header = dom.window.document.getElementById('toggle-folder-filters')!;
    const body = dom.window.document.getElementById('folder-filters-body')!;
    const chevron = header.querySelector('.tl-chevron')!;
    body.style.display = 'none';
    chevron.classList.add('collapsed');

    header.click();

    assert.ok(!chevron.classList.contains('collapsed'), 'chevron should lose collapsed class when body shows');
  });
});

// ---------------------------------------------------------------------------
// Suite: Git / language legend visibility
// ---------------------------------------------------------------------------

suite('Git legend visibility (setGitLegendVisible)', () => {
  test('git legend elements start hidden (gitMode=false at load)', () => {
    const toggle = dom.window.document.getElementById('toggle-git-legend')!;
    const body = dom.window.document.getElementById('git-legend-body')!;
    // Both should be hidden since gitMode was false when controls.js was loaded
    assert.strictEqual(toggle.style.display, 'none');
    assert.strictEqual(body.style.display, 'none');
  });

  test('clicking btn-git-mode → makes git legend visible', () => {
    const btn = dom.window.document.getElementById('btn-git-mode')!;
    const toggle = dom.window.document.getElementById('toggle-git-legend')!;
    // Ensure state starts with gitMode=false
    (global as any).state.gitMode = false;
    toggle.style.display = 'none';

    btn.click();

    assert.strictEqual(toggle.style.display, '', 'git legend should be visible after enabling git mode');
    // Reset
    (global as any).state.gitMode = false;
  });
});

suite('Language legend visibility (setLangLegendVisible)', () => {
  test('language-legend starts hidden (languageMode=false at load)', () => {
    const legend = dom.window.document.getElementById('language-legend')!;
    assert.strictEqual(legend.style.display, 'none');
  });

  test('clicking btn-language-mode → makes language legend visible', () => {
    const btn = dom.window.document.getElementById('btn-language-mode')!;
    const legend = dom.window.document.getElementById('language-legend')!;
    (global as any).state.languageMode = false;
    legend.style.display = 'none';

    btn.click();

    assert.strictEqual(legend.style.display, '', 'language legend should be visible after enabling language mode');
    // Reset
    (global as any).state.languageMode = false;
  });
});

// ---------------------------------------------------------------------------
// Suite: Complexity slider
// ---------------------------------------------------------------------------

suite('Complexity slider', () => {
  test('input event → updates state.complexityLevel', () => {
    const slider = dom.window.document.getElementById('slider-complexity') as any;
    (global as any).state.complexityLevel = 0.99;
    slider.value = '0.5';

    dispatch(slider, 'input');

    assert.strictEqual((global as any).state.complexityLevel, 0.5);
  });

  test('input event → clears expandedClusters', () => {
    const slider = dom.window.document.getElementById('slider-complexity') as any;
    (global as any).state.expandedClusters = new Set(['cluster1', 'cluster2']);
    slider.value = '0.7';

    dispatch(slider, 'input');

    assert.strictEqual((global as any).state.expandedClusters.size, 0, 'expandedClusters should be cleared');
  });

  test('input event → updates val-complexity display', () => {
    const slider = dom.window.document.getElementById('slider-complexity') as any;
    const valEl = dom.window.document.getElementById('val-complexity')!;
    slider.value = '0.42';

    dispatch(slider, 'input');

    assert.ok(valEl.textContent!.startsWith('0.42'), `display should show 0.42, got: ${valEl.textContent}`);
  });
});

// ---------------------------------------------------------------------------
// Suite: Textarea keyboard handlers
// ---------------------------------------------------------------------------

suite('Textarea keyboard handlers', () => {
  const mockNode = { id: 'test-fn', name: 'testFunc', file: '/test.ts', line: 1, language: 'typescript' };
  let inst: any;

  setup(() => {
    inst = createFuncPopupInstance(mockNode);
    inst.textarea.readOnly = false;
  });

  teardown(() => {
    inst.element.remove();
  });

  test('Tab key in textarea → inserts \\t at cursor position', () => {
    inst.textarea.value = 'hello world';
    inst.textarea.selectionStart = 5;
    inst.textarea.selectionEnd = 5;
    const evt = dispatchKey(inst.textarea, 'keydown', 'Tab');
    assert.ok(inst.textarea.value.includes('\t') || evt.defaultPrevented,
      'Tab should insert a tab character or be prevented');
  });

  test('Ctrl+S in textarea → triggers save button click', () => {
    inst.saveBtn.disabled = false;
    let saveCalled = false;
    inst.saveBtn.addEventListener('click', () => { saveCalled = true; });
    const evt = dispatchKey(inst.textarea, 'keydown', 's', { ctrlKey: true });
    assert.ok(saveCalled || evt.defaultPrevented,
      'Ctrl+S should trigger save or prevent default');
  });
});

suite('Function popup close', () => {
  const mouse = (target: any, type: string, clientX: number) =>
    target.dispatchEvent(new dom.window.MouseEvent(type, { bubbles: true, clientX, clientY: 0 }));

  test('a closed popup no longer follows the mouse on the document', () => {
    const inst = createFuncPopupInstance({ id: 'closed-fn', name: 'closedFunc', file: '/test.ts', line: 1, language: 'typescript' });
    (global as any).state.funcPopups.set('closed-fn', inst);
    mouse(inst.card.querySelector('.func-header'), 'mousedown', 0);
    closeFuncPopupInstance(inst);
    const leftAtClose = inst.card.style.left;

    mouse(dom.window.document, 'mousemove', 120);

    assert.strictEqual(inst.card.style.left, leftAtClose);
    assert.ok(!(global as any).state.funcPopups.has('closed-fn'));
  });

  test('a closed popup no longer resizes with the mouse on the document', () => {
    const prevResize = (global as any).applyResizeDelta;
    (global as any).applyResizeDelta = applyResizeDelta;
    try {
      const inst = createFuncPopupInstance({ id: 'resized-fn', name: 'resizedFunc', file: '/test.ts', line: 1, language: 'typescript' });
      (global as any).state.funcPopups.set('resized-fn', inst);
      mouse(inst.card.querySelector('.func-resize-se'), 'mousedown', 0);
      closeFuncPopupInstance(inst);
      const widthAtClose = inst.card.style.width;

      mouse(dom.window.document, 'mousemove', 500);

      assert.strictEqual(inst.card.style.width, widthAtClose);
    } finally {
      (global as any).applyResizeDelta = prevResize;
    }
  });
});

// ---------------------------------------------------------------------------
// Suite: Link Distance removal regression
// Regression for bug where settings.linkDistance was removed but rendering.js
// still read it, causing undefined → NaN distance and all nodes collapsing.
// ---------------------------------------------------------------------------

suite('Advanced forces (show more forces)', () => {
  const doc = dom.window.document;

  test('advanced sliders write their settings keys', () => {
    const cases: Array<[string, string, string, number]> = [
      ['slider-link-distance', 'linkDistance', '60', 60],
      ['slider-velocity-decay', 'velocityDecay', '0.5', 0.5],
      ['slider-collide-pad', 'collidePad', '4', 4],
      ['slider-slot-pad', 'slotPad', '6', 6],
    ];
    for (const [id, key, raw, expected] of cases) {
      const slider = doc.getElementById(id) as any;
      slider.value = raw;
      dispatch(slider, 'input');
      assert.strictEqual((global as any).settings[key], expected, key);
    }
  });

  test('show-more button toggles the advanced container open class', () => {
    const btn = doc.getElementById('btn-show-more-forces') as any;
    const adv = doc.getElementById('forces-advanced')!;
    adv.classList.remove('open');
    btn.click();
    assert.ok(adv.classList.contains('open'), 'first click opens');
    assert.ok(btn.textContent!.includes('fewer'), 'button flips its label');
    btn.click();
    assert.ok(!adv.classList.contains('open'), 'second click closes');
  });

  test('Node Size re-renders the shelf so the static grid re-packs (F16)', async () => {
    const savedUsesFrames = (global as any).usesFrames;
    const savedApplyFileClusters = (global as any).applyFileClusters;
    let rerenders = 0;
    (global as any).usesFrames = () => true;
    (global as any).applyFileClusters = () => { rerenders++; };
    try {
      const slider = doc.getElementById('slider-node-size') as any;
      slider.value = '5';
      dispatch(slider, 'input');
      dispatch(slider, 'input'); // drag fires many inputs — debounced to one
      assert.strictEqual(rerenders, 0, 'debounced, not synchronous');
      await new Promise(r => setTimeout(r, 200));
      assert.strictEqual(rerenders, 1, 'exactly one re-render after the debounce');
      (global as any).usesFrames = () => false;
      dispatch(slider, 'input');
      await new Promise(r => setTimeout(r, 200));
      assert.strictEqual(rerenders, 1, 'global engine: no shelf re-render');
    } finally {
      (global as any).usesFrames = savedUsesFrames;
      (global as any).applyFileClusters = savedApplyFileClusters;
    }
  });

  test('Repel range: slider maps its max position to Infinity (unlimited)', () => {
    const slider = doc.getElementById('slider-repel-range') as any;
    const val = doc.getElementById('val-repel-range')!;
    slider.value = '800';
    dispatch(slider, 'input');
    assert.strictEqual((global as any).settings.repelRange, 800);
    assert.strictEqual(val.textContent, '800');
    slider.value = '2000';
    dispatch(slider, 'input');
    assert.strictEqual((global as any).settings.repelRange, Infinity, 'max = unlimited');
    assert.strictEqual(val.textContent, '\u221E');
  });

  test('Repel range: save payload round-trips through JSON as unlimited', () => {
    (global as any).settings.repelRange = Infinity;
    (global as any).state.currentNodes = [];
    const p = buildSavePayload();
    assert.strictEqual(p.settings.repelRange, Infinity, 'payload carries the live value');
    const wire = JSON.parse(JSON.stringify(p)); // postMessage/disk serialization
    assert.strictEqual(wire.settings.repelRange, null, 'Infinity crosses JSON as null');
    (global as any).settings.repelRange = 300; // poison
    applySavedViewSettings(wire.settings);
    assert.strictEqual((global as any).settings.repelRange, Infinity, 'null restores as unlimited');
    applySavedViewSettings({ repelRange: 800 });
    assert.strictEqual((global as any).settings.repelRange, 800, 'finite value restores as-is');
    applySavedViewSettings({});
    assert.strictEqual((global as any).settings.repelRange, 800, 'old saves without the key change nothing');
  });

  test('U1: "Only calls within a file" toggle, save payload and restore (old saves keep the current setting)', () => {
    const box = document.getElementById('toggle-same-file-edges') as HTMLInputElement;
    let dirty = 0;
    (window as any).markDirty = () => { dirty++; };
    (global as any).settings.sameFileEdgesOnly = true;
    sameFileApplied = 0;
    box.checked = false;
    box.dispatchEvent(new (window as any).Event('change'));
    assert.strictEqual((global as any).settings.sameFileEdgesOnly, false);
    assert.strictEqual(sameFileApplied, 1, 'applied at once (a CSS class, no re-render)');
    assert.strictEqual(dirty, 1, 'counts as an unsaved change');

    (global as any).state.currentNodes = [];
    const wire = JSON.parse(JSON.stringify(buildSavePayload()));
    assert.strictEqual(wire.settings.sameFileEdgesOnly, false);
    (global as any).settings.sameFileEdgesOnly = true; box.checked = true;
    applySavedViewSettings(wire.settings);
    assert.strictEqual((global as any).settings.sameFileEdgesOnly, false, 'restored');
    assert.strictEqual(box.checked, false, 'checkbox follows');
    applySavedViewSettings({});
    assert.strictEqual((global as any).settings.sameFileEdgesOnly, false, 'a save without the key changes nothing');
    delete (window as any).markDirty;
  });

  test('reset restores every force to its canonical default (D1: centerForce 0.08)', () => {
    Object.assign((global as any).settings, {
      centerForce: 0.9, fileClusterForce: 0.9, folderRepelForce: 9, fileRepelForce: 9,
      linkDistance: 99, velocityDecay: 0.9, collidePad: 9, slotPad: 9, repelRange: 300,
    });
    doc.getElementById('btn-reset-layout')?.click();
    const st = (global as any).settings;
    assert.strictEqual(st.repelRange, 850, 'D1: Repel range defaults to 850 px');
    assert.strictEqual(doc.getElementById('val-repel-range')!.textContent, '850');
    assert.strictEqual(st.centerForce, 0.08);
    assert.strictEqual(st.repelForce, 450);
    assert.strictEqual(st.fileClusterForce, 0.36);
    // Sliders for these are gone (D2/D3) but the KEYS still reset — old
    // saves that restore them must not leak into the next session.
    assert.strictEqual(st.folderRepelForce, 0.25);
    assert.strictEqual(st.fileRepelForce, 0.25);
    assert.strictEqual(st.linkDistance, 40, 'shelf keeps its 0.75x = 30 constant');
    assert.strictEqual(st.velocityDecay, 0.3);
    assert.strictEqual(st.collidePad, 1.5);
    assert.strictEqual(st.slotPad, 0);
  });
});

// ---------------------------------------------------------------------------
// Suite: Save Graph Layout button (btn-save-graph click handler)
// ---------------------------------------------------------------------------

suite('Save Graph Layout button', () => {
  const originalVscode = (global as any).vscode;
  const posted: any[] = [];

  setup(() => {
    posted.length = 0;
    (global as any).vscode = { postMessage: (msg: any) => posted.push(msg) };
    // controls.js reads these at click time from the global state object
    (global as any).state.currentNodes = [];
    (global as any).state.complexityLevel = 0.5;
    (global as any).state.clusterGroupBy = 'file';
    (global as any).state.layoutMode = 'dynamic';
    (global as any).state.gitMode = false;
    (global as any).state.languageMode = false;
    (global as any).state.folderMode = true;
    (global as any).state.classMode = false;
  });

  teardown(() => {
    (global as any).vscode = originalVscode;
  });

  test('click → postMessage with type save-graph, mode save-as, settings, and nodePositions', () => {
    (global as any).state.currentNodes = [
      { id: 'a::fn::1', x: 10, y: 20 },
      { id: 'b::fn::2', x: 30, y: 40 },
    ];
    (global as any).state.complexityLevel = 0.8;
    (global as any).state.clusterGroupBy = 'file';
    (global as any).state.layoutMode = 'static';
    (global as any).state.gitMode = true;
    (global as any).state.folderMode = true;
    (global as any).state.classMode = false;
    (global as any).settings.sameFileEdgesOnly = true;

    dom.window.document.getElementById('btn-save-graph')!.click();

    assert.strictEqual(posted.length, 1, 'postMessage should be called exactly once');
    const msg = posted[0];
    assert.strictEqual(msg.type, 'save-graph');
    assert.strictEqual(msg.mode, 'save-as', 'button always triggers save-as (prompt)');
    assert.deepStrictEqual(msg.payload.settings, {
      complexityLevel: 0.8,
      clusterGroupBy: 'file',
      layoutMode: 'static',
      gitMode: true,
      languageMode: false,
      folderMode: true,
      classMode: false,
      detailDepth: undefined, // not set in this stub state (v2 adds it)
      layoutEngine: undefined, // not set in this stub state (two-axis adds it)
      repelRange: 850,
      sameFileEdgesOnly: true, // U1
    });
    assert.deepStrictEqual(msg.payload.nodePositions, {
      'a::fn::1': { x: 10, y: 20 },
      'b::fn::2': { x: 30, y: 40 },
    });
  });

  test('save-request message → postMessage with save-graph and forwarded mode', () => {
    (global as any).state.currentNodes = [{ id: 'x::1', x: 1, y: 2 }];

    dom.window.dispatchEvent(new dom.window.MessageEvent('message', {
      data: { type: 'save-request', mode: 'save' },
    }));

    assert.strictEqual(posted.length, 1, 'postMessage should fire once');
    assert.strictEqual(posted[0].type, 'save-graph');
    assert.strictEqual(posted[0].mode, 'save');
    assert.deepStrictEqual(posted[0].payload.nodePositions, { 'x::1': { x: 1, y: 2 } });
  });

  test('save-request with mode save-as → forwards save-as', () => {
    (global as any).state.currentNodes = [];

    dom.window.dispatchEvent(new dom.window.MessageEvent('message', {
      data: { type: 'save-request', mode: 'save-as' },
    }));

    assert.strictEqual(posted.length, 1);
    assert.strictEqual(posted[0].mode, 'save-as');
  });

  test('unrelated message → no save-graph postMessage', () => {
    dom.window.dispatchEvent(new dom.window.MessageEvent('message', {
      data: { type: 'something-else' },
    }));

    assert.strictEqual(posted.length, 0);
  });

  test('falls back to fx/fy when x/y are nullish', () => {
    (global as any).state.currentNodes = [
      { id: 'pinned::1', x: null, y: null, fx: 5, fy: 6 },
      { id: 'pinned::2', fx: 100, fy: 200 },
    ];

    dom.window.document.getElementById('btn-save-graph')!.click();

    assert.strictEqual(posted.length, 1);
    assert.deepStrictEqual(posted[0].payload.nodePositions, {
      'pinned::1': { x: 5, y: 6 },
      'pinned::2': { x: 100, y: 200 },
    });
  });

  test('zero as x/y is preserved (not replaced by fx/fy fallback)', () => {
    (global as any).state.currentNodes = [
      { id: 'origin::1', x: 0, y: 0, fx: 99, fy: 99 },
    ];

    dom.window.document.getElementById('btn-save-graph')!.click();

    assert.strictEqual(posted.length, 1);
    assert.deepStrictEqual(posted[0].payload.nodePositions, {
      'origin::1': { x: 0, y: 0 },
    });
  });

  test('empty currentNodes → empty nodePositions object', () => {
    (global as any).state.currentNodes = [];

    dom.window.document.getElementById('btn-save-graph')!.click();

    assert.strictEqual(posted.length, 1);
    assert.deepStrictEqual(posted[0].payload.nodePositions, {});
    // settings payload should still be populated
    assert.strictEqual(posted[0].payload.settings.clusterGroupBy, 'file');
  });
});

// ---------------------------------------------------------------------------
// Suite: Drill-down force sliders (Folder/File Repel)
// ---------------------------------------------------------------------------

suite('Drill-down force sliders', () => {
  const doc = dom.window.document;

  setup(() => { rerunLayoutCallCount = 0; });

  test('slider-folder-repel input → settings.folderRepelForce updated, val synced, rerunLayout', () => {
    const slider = doc.getElementById('slider-folder-repel') as any;
    slider.value = '0.5';
    dispatch(slider, 'input');
    assert.strictEqual((global as any).settings.folderRepelForce, 0.5);
    assert.strictEqual(doc.getElementById('val-folder-repel')!.textContent, '0.5');
    assert.strictEqual(rerunLayoutCallCount, 1);
  });

  test('slider-file-repel input → settings.fileRepelForce updated and rerunLayout', () => {
    const slider = doc.getElementById('slider-file-repel') as any;
    slider.value = '0.8';
    dispatch(slider, 'input');
    assert.strictEqual((global as any).settings.fileRepelForce, 0.8);
    assert.strictEqual(doc.getElementById('val-file-repel')!.textContent, '0.8');
    assert.strictEqual(rerunLayoutCallCount, 1);
  });
});

// ---------------------------------------------------------------------------
// Suite: applySavedViewSettings — graph-loaded display-state restore
// ---------------------------------------------------------------------------

suite('applySavedViewSettings()', () => {
  const st = () => (global as any).state;
  const doc = dom.window.document;

  setup(() => {
    // Deterministic baseline for every restore test.
    Object.assign(st(), {
      complexityLevel: 0.99, clusterGroupBy: 'file',
      gitMode: false, languageMode: false, folderMode: true, classMode: true,
    });
    ['btn-git-mode', 'btn-language-mode', 'btn-class-mode'].forEach(id =>
      doc.getElementById(id)!.classList.remove('active'));
    doc.getElementById('btn-folder-mode')!.classList.add('active');
  });

  test('every saved lens value loads as file (class/connect/legacy names)', () => {
    for (const legacy of ['class', 'connect', 'connectivity', 'auto', 'file']) {
      st().clusterGroupBy = 'poison';
      applySavedViewSettings({ clusterGroupBy: legacy });
      assert.strictEqual(st().clusterGroupBy, 'file', `saved '${legacy}' must load as file`);
    }
  });

  test('undefined clusterGroupBy leaves state untouched', () => {
    st().clusterGroupBy = 'file';
    applySavedViewSettings({});
    assert.strictEqual(st().clusterGroupBy, 'file');
  });

  test('folderMode:false restore updates state and clears the button active class', () => {
    applySavedViewSettings({ folderMode: false });
    assert.strictEqual(st().folderMode, false);
    assert.ok(!doc.getElementById('btn-folder-mode')!.classList.contains('active'));
  });

  test('gitMode/languageMode/classMode restore toggles state and button classes', () => {
    applySavedViewSettings({ gitMode: true, languageMode: true, classMode: false });
    assert.strictEqual(st().gitMode, true);
    assert.strictEqual(st().languageMode, true);
    assert.strictEqual(st().classMode, false);
    assert.ok(doc.getElementById('btn-git-mode')!.classList.contains('active'));
    assert.ok(doc.getElementById('btn-language-mode')!.classList.contains('active'));
    assert.ok(!doc.getElementById('btn-class-mode')!.classList.contains('active'));
  });

  test('complexityLevel restore syncs state, slider value, and val text', () => {
    applySavedViewSettings({ complexityLevel: 0.4 });
    assert.strictEqual(st().complexityLevel, 0.4);
    assert.strictEqual((doc.getElementById('slider-complexity') as any).value, '0.4');
    assert.strictEqual(doc.getElementById('val-complexity')!.textContent, '0.40');
  });

  test('empty settings object → no state mutation, no throw', () => {
    const before = { ...st() };
    applySavedViewSettings({});
    assert.strictEqual(st().complexityLevel, before.complexityLevel);
    assert.strictEqual(st().clusterGroupBy, before.clusterGroupBy);
    assert.strictEqual(st().gitMode, before.gitMode);
    assert.strictEqual(st().folderMode, before.folderMode);
  });
});

// ---------------------------------------------------------------------------
// Suite: applySavedDrilldownState — Global engine restore (F14)
// ---------------------------------------------------------------------------

suite('applySavedDrilldownState()', () => {
  const st = () => (global as any).state;
  let sliderCalls: number[];
  let parseCalls: number;

  setup(() => {
    sliderCalls = [];
    parseCalls = 0;
    (global as any).setDetailSlider = (v: number) => sliderCalls.push(v);
    (global as any).requestParseForExpanded = () => { parseCalls++; };
    st().detailDepth = 0.2;
    st().expandedFolders = new Set(['/old']);
  });

  teardown(() => {
    delete (global as any).setDetailSlider;
    delete (global as any).requestParseForExpanded;
  });

  test('applies detailDepth and expandedFolders from the payload', () => {
    const changed = applySavedDrilldownState({
      settings: { detailDepth: 0.6 },
      expandedFolders: ['/p', '/p/a'],
    });
    assert.strictEqual(changed, true);
    assert.strictEqual(st().detailDepth, 0.6);
    assert.deepStrictEqual([...st().expandedFolders].sort(), ['/p', '/p/a']);
    assert.deepStrictEqual(sliderCalls, [0.6], 'slider synced');
    assert.strictEqual(parseCalls, 1, 'expansion requests parses');
  });

  test('v1 payloads (no drill-down state) change nothing', () => {
    const changed = applySavedDrilldownState({ settings: {}, nodePositions: {} });
    assert.strictEqual(changed, false);
    assert.strictEqual(st().detailDepth, 0.2);
    assert.deepStrictEqual([...st().expandedFolders], ['/old']);
  });

  test('null payload is a no-op', () => {
    assert.strictEqual(applySavedDrilldownState(null), false);
  });
});

// ---------------------------------------------------------------------------
// Suite: file-level filters (R2a)
// ---------------------------------------------------------------------------

suite('file filters (R2a)', () => {
  const st = () => (global as any).state;
  const doc = dom.window.document;

  let savedBasename: any;
  setup(() => {
    st().hiddenFiles = new Set();
    st().onlyShowFile = null;
    st().hiddenFolders = new Set();
    st().onlyShowFolder = null;
    savedBasename = (global as any).pathBasename;
    (global as any).pathBasename = (fp: string) => fp.split('/').pop(); // folder.js global
  });

  teardown(() => { (global as any).pathBasename = savedBasename; });

  test('fileFilterAllows mirrors the folder rules', () => {
    assert.strictEqual(fileFilterAllows('/p/a.ts', null, new Set()), true);
    assert.strictEqual(fileFilterAllows('/p/a.ts', null, new Set(['/p/a.ts'])), false);
    assert.strictEqual(fileFilterAllows('/p/a.ts', '/p/a.ts', new Set()), true);
    assert.strictEqual(fileFilterAllows('/p/b.ts', '/p/a.ts', new Set()), false);
    // only-show wins even when also hidden (matches the folder semantics order)
    assert.strictEqual(fileFilterAllows('/p/a.ts', '/p/a.ts', new Set(['/p/a.ts'])), false);
  });

  test('save payload carries the file filters additively; restore round-trips', () => {
    st().currentNodes = [];
    st().hiddenFiles = new Set(['/p/b.ts', '/p/a.ts']);
    st().onlyShowFile = '/p/z.ts';
    const p = buildSavePayload();
    assert.deepStrictEqual(p.hiddenFiles, ['/p/a.ts', '/p/b.ts'], 'sorted, additive');
    assert.strictEqual(p.onlyShowFile, '/p/z.ts');
    st().hiddenFiles = new Set(); st().onlyShowFile = null;
    applySavedFileFilters(JSON.parse(JSON.stringify(p)));
    assert.deepStrictEqual([...st().hiddenFiles].sort(), ['/p/a.ts', '/p/b.ts']);
    assert.strictEqual(st().onlyShowFile, '/p/z.ts');
  });

  test('old saves without the fields change nothing', () => {
    st().hiddenFiles = new Set(['/keep.ts']);
    st().onlyShowFile = '/keep2.ts';
    assert.strictEqual(applySavedFileFilters({ settings: {}, nodePositions: {} }), false);
    assert.deepStrictEqual([...st().hiddenFiles], ['/keep.ts']);
    assert.strictEqual(st().onlyShowFile, '/keep2.ts');
  });

  test('filter chips render for files and clear them', () => {
    st().hiddenFiles = new Set(['/p/hidden.ts']);
    st().onlyShowFile = '/p/only.ts';
    updateFolderPanel();
    const body = doc.getElementById('folder-filters-body')!;
    const chips = body.querySelectorAll('.chip-file');
    assert.strictEqual(chips.length, 2, 'one chip per file filter');
    (body.querySelector('[data-action="unhide-file"]') as any).click();
    assert.strictEqual(st().hiddenFiles.size, 0, 'chip unhides the file');
    (body.querySelector('[data-action="clear-only-file"]') as any)?.click();
    assert.strictEqual(st().onlyShowFile, null);
  });

  test('Show All clears file filters too', () => {
    st().hiddenFiles = new Set(['/p/x.ts']);
    st().hiddenFolders = new Set(['/p']);
    updateFolderPanel();
    (doc.getElementById('btn-folder-show-all') as any).click();
    assert.strictEqual(st().hiddenFiles.size, 0);
    assert.strictEqual(st().hiddenFolders.size, 0);
  });
});

// ---------------------------------------------------------------------------
// Suite: filter box shortcuts + match count
// ---------------------------------------------------------------------------

suite('search box UX', () => {
  const doc = dom.window.document;
  const searchEl = () => doc.getElementById('search') as any;
  const panel = () => doc.getElementById('settings-panel')!;
  const filters = () => doc.getElementById('search-filters')!;
  const bar = () => doc.getElementById('search-bar')!;
  const countEl = () => doc.getElementById('search-count')!;

  setup(() => {
    searchEl().value = '';
    searchEl().blur();
    panel().classList.remove('open');
    searchBar.setSearchFiltersOpen(false);
    (global as any).state.funcPopups = new Map();
    updateSearchCount(null);
  });

  test('the box, its cross and its count live in the canvas search bar, not in the settings panel', () => {
    for (const id of ['search', 'btn-clear-search', 'search-count']) {
      const el = doc.getElementById(id)!;
      assert.ok(el.closest('#search-bar'), `#${id} sits in #search-bar`);
      assert.strictEqual(el.closest('#settings-panel'), null, `#${id} is not in the settings panel`);
    }
  });

  test('Ctrl+F focuses the box without opening the settings panel', () => {
    dispatchKey(doc, 'keydown', 'f', { ctrlKey: true });
    assert.strictEqual(doc.activeElement, searchEl());
    assert.ok(!panel().classList.contains('open'), 'the box is always visible, the panel stays shut');
  });

  test('Cmd+F behaves like Ctrl+F and selects the existing query', () => {
    searchEl().value = 'foo';
    const ev = dispatchKey(doc, 'keydown', 'f', { metaKey: true });
    assert.strictEqual(doc.activeElement, searchEl());
    assert.strictEqual(searchEl().selectionStart, 0);
    assert.strictEqual(searchEl().selectionEnd, 3);
    assert.ok(ev.defaultPrevented, 'the browser find never opens over the graph');
  });

  test('Escape clears a non-empty query before closing the panel', () => {
    panel().classList.add('open');
    searchEl().value = 'foo';
    dispatchKey(doc, 'keydown', 'Escape');
    assert.strictEqual(searchEl().value, '');
    assert.ok(panel().classList.contains('open'), 'first Escape only clears the query');
    dispatchKey(doc, 'keydown', 'Escape');
    assert.ok(!panel().classList.contains('open'), 'second Escape closes the panel');
  });

  test('Escape order: query, then the visibility popover, then the focus of the empty box', () => {
    searchEl().focus();
    searchEl().value = 'foo';
    searchBar.setSearchFiltersOpen(true);
    dispatchKey(doc, 'keydown', 'Escape');
    assert.strictEqual(searchEl().value, '', '1st Escape: the query');
    assert.ok(filters().classList.contains('open'), '1st Escape leaves the popover open');
    dispatchKey(doc, 'keydown', 'Escape');
    assert.ok(!filters().classList.contains('open'), '2nd Escape: the popover');
    assert.strictEqual(doc.activeElement, searchEl(), '2nd Escape keeps the focus');
    dispatchKey(doc, 'keydown', 'Escape');
    assert.notStrictEqual(doc.activeElement, searchEl(), '3rd Escape: leaves the box (a collapsed bar folds)');
  });

  test('Escape with an open function popup does not touch the query', () => {
    panel().classList.add('open');
    searchEl().value = 'foo';
    let closed = false;
    (global as any).closeFuncPopupInstance = () => { closed = true; };
    (global as any).state.funcPopups = new Map([['a', { element: { style: { zIndex: '200' } } }]]);
    dispatchKey(doc, 'keydown', 'Escape');
    assert.ok(closed, 'popup takes priority');
    assert.strictEqual(searchEl().value, 'foo');
  });

  test('clearSearch() returns false when the box is already empty', () => {
    assert.strictEqual(clearSearch(), false);
    searchEl().value = 'x';
    assert.strictEqual(clearSearch(), true);
  });

  test('match count is hidden while the query is empty', () => {
    updateSearchCount(new Set(['a', 'b']));
    assert.strictEqual(countEl().style.display, 'none');
    assert.strictEqual(countEl().textContent, '');
    assert.ok(!bar().classList.contains('has-query'));
  });

  test('match count sits inline in the bar, pluralizes, and says "No matches" at zero', () => {
    searchEl().value = 'foo';
    updateSearchCount(new Set(['a']));
    assert.strictEqual(countEl().textContent, '1 match');
    assert.strictEqual(countEl().style.display, 'inline');
    assert.ok(bar().classList.contains('has-query'), 'a query keeps a collapsed bar open');
    updateSearchCount(new Set(['a', 'b']));
    assert.strictEqual(countEl().textContent, '2 matches');
    assert.ok(!countEl().classList.contains('search-count--none'));
    assert.ok(!bar().classList.contains('search-container--none'));
    updateSearchCount(new Set());
    assert.strictEqual(countEl().textContent, 'No matches');
    assert.ok(countEl().classList.contains('search-count--none'));
    assert.ok(bar().classList.contains('search-container--none'), 'the bar border turns to the error colour');
  });

  test('every re-render refreshes the match count from the nodes it drew', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fsMod = require('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path');
    const src = fsMod.readFileSync(path.resolve(__dirname, '../../../src/webview/rendering.js'), 'utf8');
    const render = /function renderElements[\s\S]*?\n\}/.exec(src)![0];
    assert.ok(render.includes('updateSearchCount(visibleSet)'),
      'Detail, Show Libraries, drill-down and graph patches re-render without the filter pass');
  });

  test('typing marks the bar as holding a query before any filter pass ran', () => {
    searchEl().value = 'a';
    searchEl().dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    assert.ok(bar().classList.contains('has-query'));
    assert.strictEqual(doc.getElementById('btn-clear-search')!.style.display, 'block');
  });
});

// ---------------------------------------------------------------------------
// Suite: the search bar's visibility popover (searchBar.js)
// ---------------------------------------------------------------------------

suite('search bar: visibility switches popover', () => {
  const doc = dom.window.document;
  const filters = () => doc.getElementById('search-filters')!;
  const funnel = () => doc.getElementById('btn-search-filters')!;
  const panel = () => doc.getElementById('settings-panel')!;
  const click = (el: Element) => el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  const flip = (id: string) => {
    const el = doc.getElementById(id) as any;
    el.checked = !el.checked;
    el.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  };

  setup(() => { searchBar.setSearchFiltersOpen(false); panel().classList.remove('open'); });

  test('Show Orphans, Show Libraries and Show Empty Files sit in the popover, not in the settings panel', () => {
    for (const id of ['toggle-orphans', 'toggle-libraries', 'toggle-empty-files', 'libraries-hint']) {
      const el = doc.getElementById(id)!;
      assert.ok(el.closest('#search-filters'), `#${id} is in #search-filters`);
      assert.strictEqual(el.closest('#settings-panel'), null);
    }
  });

  test('the funnel opens and closes the popover and reports it to assistive tech', () => {
    click(funnel());
    assert.ok(filters().classList.contains('open'));
    assert.strictEqual(funnel().getAttribute('aria-expanded'), 'true');
    click(funnel());
    assert.ok(!filters().classList.contains('open'));
    assert.strictEqual(funnel().getAttribute('aria-expanded'), 'false');
  });

  test('popover and settings panel exclude each other', () => {
    panel().classList.add('open');
    click(funnel());
    assert.ok(filters().classList.contains('open'));
    assert.ok(!panel().classList.contains('open'), 'opening the switches closes the settings panel');
    click(doc.getElementById('settings-btn')!);
    assert.ok(!filters().classList.contains('open'), 'the gear closes the switches');
  });

  test('a click on a switch keeps the popover open, a click on the canvas closes it', () => {
    click(funnel());
    click(filters().querySelector('.toggle-row > span')!);
    assert.ok(filters().classList.contains('open'));
    click(doc.body);
    assert.ok(!filters().classList.contains('open'));
  });

  test('closeSearchFilters() returns whether it closed something (the Escape chain moves on otherwise)', () => {
    assert.strictEqual(searchBar.closeSearchFilters(), false);
    searchBar.setSearchFiltersOpen(true);
    assert.strictEqual(searchBar.closeSearchFilters(), true);
  });

  test('the funnel shows a dot while any switch is off its default', () => {
    assert.ok(!funnel().classList.contains('has-changes'));
    flip('toggle-orphans');
    assert.ok(funnel().classList.contains('has-changes'), 'orphans hidden');
    assert.ok(doc.getElementById('search-bar')!.classList.contains('has-changes'), 'keeps a collapsed bar open');
    flip('toggle-orphans');
    assert.ok(!funnel().classList.contains('has-changes'), 'back to default');
    flip('toggle-empty-files');
    assert.ok(funnel().classList.contains('has-changes'), 'empty files shown');
    flip('toggle-empty-files');
    assert.ok(!funnel().classList.contains('has-changes'));
  });
});

suite('search bar: placement below the timeline transport / PR banner (searchBarTop)', () => {
  const rect = (left: number, top: number, w: number, h: number) =>
    ({ left, top, right: left + w, bottom: top + h, width: w, height: h });

  test('nothing in its row: top 10 px', () => {
    assert.strictEqual(searchBar.searchBarTop(700, 960, []), 10);
  });

  test('a PR banner across its row: 6 px below the banner', () => {
    assert.strictEqual(searchBar.searchBarTop(700, 960, [rect(212, 10, 800, 45.2)]), 62);
  });

  test('an obstacle left of the bar or below its row does not move it', () => {
    assert.strictEqual(searchBar.searchBarTop(700, 960, [rect(200, 10, 400, 50)]), 10, 'left of the bar');
    assert.strictEqual(searchBar.searchBarTop(700, 960, [rect(700, 60, 200, 50)]), 10, 'below the row');
  });

  test('hidden obstacles (zero size) are ignored; the lowest overlapping one wins', () => {
    assert.strictEqual(searchBar.searchBarTop(700, 960, [rect(700, 10, 0, 0)]), 10);
    assert.strictEqual(searchBar.searchBarTop(700, 960, [rect(500, 16, 600, 50), rect(212, 10, 800, 40)]), 72);
  });
});

// ---------------------------------------------------------------------------
// buildSavePayload — saved-layout v2 (frames engine)
// ---------------------------------------------------------------------------
suite('buildSavePayload (layout v2)', () => {
  let savedSerialize: unknown;

  setup(() => {
    savedSerialize = (global as any).serializeFrames;
    (global as any).state.currentNodes = [
      { id: 'fnA', x: 10, y: 20 },
      { id: 'fnB', x: 30, y: 40, fx: 31, fy: 41 },
    ];
    (global as any).state.detailDepth = 0.6;
    (global as any).state.layoutEngine = 'shelf';
    (global as any).state.expandedFolders = new Set(['/p', '/p/a']);
    (global as any).state.frames = { byPath: new Map([['/p/a', {}]]) };
    (global as any).serializeFrames = () => ({ '/p/a': { x: 1, y: 2, w: 300, h: 200, pinned: true } });
  });

  teardown(() => {
    (global as any).serializeFrames = savedSerialize;
    (global as any).state.frames = null;
    (global as any).state.expandedFolders = new Set();
  });

  test('carries v1 fields plus detailDepth, layoutEngine, expandedFolders and frames', () => {
    const p = buildSavePayload();
    assert.strictEqual(p.settings.detailDepth, 0.6);
    assert.strictEqual(p.settings.layoutEngine, 'shelf');
    assert.deepStrictEqual(p.expandedFolders, ['/p', '/p/a']);
    assert.deepStrictEqual(p.frames, { '/p/a': { x: 1, y: 2, w: 300, h: 200, pinned: true } });
    assert.deepStrictEqual(p.nodePositions.fnA, { x: 10, y: 20 });
    assert.deepStrictEqual(p.nodePositions.fnB, { x: 30, y: 40 }, 'positions stay absolute');
  });

  test('no frames / no expansion → v1-shaped payload (plus detailDepth)', () => {
    (global as any).state.frames = null;
    (global as any).state.expandedFolders = new Set();
    const p = buildSavePayload();
    assert.strictEqual(p.frames, undefined);
    assert.strictEqual(p.expandedFolders, undefined);
    assert.ok(p.nodePositions);
  });
});

// ---------------------------------------------------------------------------
// Layout toggles — engine (Shelf | Global) × motion (Dynamic | Static)
// ---------------------------------------------------------------------------
suite('Layout toggles (engine × motion)', () => {
  let savedSetLayoutMode: unknown;
  let savedSetLayoutEngine: unknown;
  let modeCalls: string[];
  let engineCalls: string[];

  setup(() => {
    savedSetLayoutMode = (global as any).setLayoutMode;
    savedSetLayoutEngine = (global as any).setLayoutEngine;
    modeCalls = [];
    engineCalls = [];
    (global as any).setLayoutMode = (m: string) => modeCalls.push(m);
    (global as any).setLayoutEngine = (e: string) => engineCalls.push(e);
  });

  teardown(() => {
    (global as any).setLayoutMode = savedSetLayoutMode;
    (global as any).setLayoutEngine = savedSetLayoutEngine;
  });

  test('engine buttons call setLayoutEngine', () => {
    dispatch(dom.window.document.getElementById('btn-engine-shelf'), 'click');
    dispatch(dom.window.document.getElementById('btn-engine-global'), 'click');
    assert.deepStrictEqual(engineCalls, ['shelf', 'global']);
    assert.deepStrictEqual(modeCalls, [], 'engine buttons never touch the motion axis');
  });

  test('motion buttons keep their classic wiring', () => {
    dispatch(dom.window.document.getElementById('btn-layout-dynamic'), 'click');
    dispatch(dom.window.document.getElementById('btn-layout-static'), 'click');
    assert.deepStrictEqual(modeCalls, ['dynamic', 'static']);
    assert.deepStrictEqual(engineCalls, [], 'motion buttons never touch the engine axis');
  });
});

// ---------------------------------------------------------------------------
// Suite: Filters section completeness (round 3, W2)
// ---------------------------------------------------------------------------

suite('Filters section (W2)', () => {
  const st = () => (global as any).state;
  const doc = dom.window.document;

  let savedBasename: any;
  setup(() => {
    st().hiddenFiles = new Set();
    st().onlyShowFile = null;
    st().hiddenFolders = new Set();
    st().onlyShowFolder = null;
    savedBasename = (global as any).pathBasename;
    (global as any).pathBasename = (fp: string) => fp.split('/').pop();
  });
  teardown(() => { (global as any).pathBasename = savedBasename; });

  test('folder filters save and restore (they never did before W2)', () => {
    st().currentNodes = [];
    st().hiddenFolders = new Set(['/p/b', '/p/a']);
    st().onlyShowFolder = '/p/z';
    const p = buildSavePayload();
    assert.deepStrictEqual(p.hiddenFolders, ['/p/a', '/p/b'], 'sorted, additive');
    assert.strictEqual(p.onlyShowFolder, '/p/z');
    st().hiddenFolders = new Set(); st().onlyShowFolder = null;
    applySavedFileFilters(JSON.parse(JSON.stringify(p)));
    assert.deepStrictEqual([...st().hiddenFolders].sort(), ['/p/a', '/p/b']);
    assert.strictEqual(st().onlyShowFolder, '/p/z');
    updateFolderPanel();
    const body = doc.getElementById('folder-filters-body')!;
    assert.strictEqual(body.querySelectorAll('[data-action="unhide"]').length, 2,
      'restored folder filters render as chips');
  });

  test('old saves without folder fields change nothing', () => {
    st().hiddenFolders = new Set(['/keep']);
    st().onlyShowFolder = '/keep2';
    applySavedFileFilters({ hiddenFiles: ['/p/x.ts'] });
    assert.deepStrictEqual([...st().hiddenFolders], ['/keep']);
    assert.strictEqual(st().onlyShowFolder, '/keep2');
  });

  test('un-hiding one kind leaves the other intact', () => {
    st().hiddenFolders = new Set(['/p/dir']);
    st().hiddenFiles = new Set(['/p/f.ts']);
    updateFolderPanel();
    const body = doc.getElementById('folder-filters-body')!;
    (body.querySelector('[data-action="unhide"]') as any).click();
    assert.strictEqual(st().hiddenFolders.size, 0);
    assert.deepStrictEqual([...st().hiddenFiles], ['/p/f.ts'], 'file filter untouched');
  });

  test('repo-controlled names are escaped in the chips', () => {
    const hostile = '/p/<img src=x onerror=boom>"\'.ts';
    st().hiddenFiles = new Set([hostile]);
    updateFolderPanel();
    const body = doc.getElementById('folder-filters-body')!;
    assert.strictEqual(body.querySelector('img'), null, 'no element injection');
    const label = body.querySelector('.chip-file .folder-filter-label') as any;
    assert.ok(label.textContent.includes('<img src=x onerror=boom>'), 'name shown verbatim');
    assert.strictEqual(label.getAttribute('title'), hostile, 'title survives quotes');
  });

  test('every Show all action clears the FILE filters too', () => {
    // A glyph menu's Show all cleared only the folder sets, stranding an
    // onlyShowFile the user could not see a slot menu for (uxtest,
    // synthetic-1k: only=f0.ts survived Show all).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fsMod = require('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path');
    for (const f of ['folder.js', 'frameRender.js', 'rendering.js', 'drilldown.js']) {
      const src = fsMod.readFileSync(path.resolve(__dirname, '../../../src/webview/' + f), 'utf8');
      for (const m of src.matchAll(/label: 'Show all', action: \(\) => \{[\s\S]*?\}(?: \}\);|,)/g)) {
        assert.ok(m[0].includes('state.onlyShowFile = null'),
          `${f}: a Show all action must clear onlyShowFile: ${m[0].slice(0, 90)}`);
        assert.ok(/hiddenFiles[^\n]*clear\(\)/.test(m[0]),
          `${f}: a Show all action must clear hiddenFiles`);
      }
      assert.ok([...src.matchAll(/label: 'Show all'/g)].length > 0 || f === 'drilldown.js', `${f} has a Show all`);
    }
  });

  test('context-menu filter labels are sentence case in every engine', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fsMod = require('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path');
    for (const f of ['folder.js', 'frameRender.js', 'rendering.js', 'drilldown.js']) {
      const src = fsMod.readFileSync(path.resolve(__dirname, '../../../src/webview/' + f), 'utf8');
      assert.ok(!src.includes("'Hide Folder'") && !src.includes("'Only Show Folder'")
        && !src.includes("'Show All Folders'"), `${f}: normalized labels`);
    }
  });
});

// ---------------------------------------------------------------------------
// Suite: Subgraph block in the Filters section (round 3 W4)
// ---------------------------------------------------------------------------

suite('Subgraph block (W4)', () => {
  const st = () => (global as any).state;
  const doc = dom.window.document;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const scMod = require('../../../src/webview/scope.js');

  const originalVscode = (global as any).vscode;
  let posted: any[];
  let savedBasename: any;
  let savedExcluded: any;
  let savedASF: any;
  setup(() => {
    posted = [];
    (global as any).vscode = { postMessage: (m: any) => posted.push(m) };
    savedBasename = (global as any).pathBasename;
    (global as any).pathBasename = (fp: string) => fp.split('/').pop();
    savedExcluded = (global as any).excludedTopFolders;
    (global as any).excludedTopFolders = scMod.excludedTopFolders;
    savedASF = (global as any).applyStructuralFilters;
    (global as any).applyStructuralFilters = () => {};
    st().hiddenFiles = new Set(); st().onlyShowFile = null;
    st().hiddenFolders = new Set(); st().onlyShowFolder = null;
    st().scopePending = new Set();
    st().structureTree = {
      root: '/r',
      folders: {
        '/r': { parent: null, fileCount: 9 },
        '/r/src': { parent: '/r', fileCount: 6 },
        '/r/docs': { parent: '/r', fileCount: 3 },
      },
    };
    st().scope = { name: 'click core', root: '/r',
      include: new Set(['/r/src']), exclude: new Set() };
  });
  teardown(() => {
    (global as any).vscode = originalVscode;
    (global as any).pathBasename = savedBasename;
    (global as any).excludedTopFolders = savedExcluded;
    (global as any).applyStructuralFilters = savedASF;
    st().scope = null; st().scopePending = new Set(); st().structureTree = null;
  });

  test('the section renders the name, the excluded rows and the exit action', () => {
    updateFolderPanel();
    const body = doc.getElementById('folder-filters-body')!;
    assert.ok(body.querySelector('.subgraph-head')!.textContent!.includes('click core'));
    const rows = body.querySelectorAll('.subgraph-row');
    assert.strictEqual(rows.length, 1, 'one maximal excluded subtree (docs)');
    assert.ok(rows[0].textContent!.includes('docs · 3'), 'name and recursive file count');
    assert.ok(body.querySelector('.subgraph-exit'), 'exit action present');
  });

  test('Visualize posts subgraph-include with the RELATIVE path and goes pending', () => {
    updateFolderPanel();
    const body = doc.getElementById('folder-filters-body')!;
    (body.querySelector('.subgraph-visualize') as any).click();
    assert.deepStrictEqual(posted, [{ type: 'subgraph-include', path: 'docs' }]);
    assert.ok(st().scopePending.has('docs'));
    const body2 = doc.getElementById('folder-filters-body')!;
    assert.ok(body2.querySelector('.subgraph-pending'), 'row shows the pending mark');
    assert.strictEqual(body2.querySelector('.subgraph-visualize'), null);
  });

  test('exit posts subgraph-exit; Show All never does and keeps the scope', () => {
    st().hiddenFolders = new Set(['/r/src/x']);
    updateFolderPanel();
    const body = doc.getElementById('folder-filters-body')!;
    (body.querySelector('#btn-folder-show-all') as any).click();
    assert.deepStrictEqual(posted, [], 'Show All does NOT touch the host scope (Q3)');
    assert.ok(st().scope, 'scope survives Show All');
    (doc.querySelector('#folder-filters-body .subgraph-exit') as any).click();
    assert.deepStrictEqual(posted, [{ type: 'subgraph-exit' }]);
  });

  test('scoped boot order: no rows before the tree, rows appear when structure lands', () => {
    // Real protocol order: `subgraph` arrives BEFORE `structure` — the rows
    // cannot be derived yet, and the structure handler must refresh the panel.
    st().structureTree = null;
    updateFolderPanel();
    let body = doc.getElementById('folder-filters-body')!;
    assert.ok(body.querySelector('.subgraph-head'), 'section header renders without a tree');
    assert.strictEqual(body.querySelectorAll('.subgraph-row').length, 0);
    st().structureTree = {
      root: '/r',
      folders: {
        '/r': { parent: null, fileCount: 9 },
        '/r/src': { parent: '/r', fileCount: 6 },
        '/r/docs': { parent: '/r', fileCount: 3 },
      },
    };
    updateFolderPanel(); // what the structure handler triggers when scoped
    body = doc.getElementById('folder-filters-body')!;
    assert.strictEqual(body.querySelectorAll('.subgraph-row').length, 1, 'rows derived late');
    assert.ok(body.querySelector('.subgraph-visualize'), 'Visualize offered');
    // and the handler actually triggers it:
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fsMod = require('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path');
    const src = fsMod.readFileSync(path.resolve(__dirname, '../../../src/webview/main.js'), 'utf8');
    const h = src.slice(src.indexOf("message.type === 'structure'"), src.indexOf("message.type === 'graph-patch'"));
    assert.ok(/state\.scope && typeof updateFolderPanel === 'function'/.test(h),
      'the structure handler refreshes the scoped Filters section');
  });

  test('an unsaved scope is labelled and a cleared scope removes the section', () => {
    st().scope.name = null;
    updateFolderPanel();
    assert.ok(doc.querySelector('#folder-filters-body .subgraph-head')!.textContent!.includes('unsaved'));
    st().scope = null;
    updateFolderPanel();
    assert.strictEqual(doc.querySelector('#folder-filters-body .subgraph-head'), null);
  });
});

// ---------------------------------------------------------------------------
// Suite: Open in browser and the PR tour pill (src/browserView, src/tour)
// ---------------------------------------------------------------------------

suite('Open in browser and the tour pill', () => {
  const doc = dom.window.document;
  const $ = (id: string) => doc.getElementById(id) as any;
  const hostSays = (data: unknown) => dom.window.dispatchEvent(new dom.window.MessageEvent('message', { data }));
  let posted: any[];
  let realPost: unknown;

  setup(() => {
    posted = [];
    realPost = (global as any).vscode.postMessage;
    (global as any).vscode.postMessage = (m: unknown) => { posted.push(m); };
  });
  teardown(() => {
    (global as any).vscode.postMessage = realPost;
    (global as any).state.prView = undefined;
    doc.body.classList.remove('cg-browser');
  });

  test('the button posts open-browser', () => {
    $('btn-open-browser').click();
    assert.deepStrictEqual(posted, [{ type: 'open-browser' }]);
  });

  test('browser-status: hidden until the first status, then tabs, not connected, or the note', () => {
    assert.strictEqual($('browser-status').style.display, 'none');
    hostSays({ type: 'browser-status', tabs: 1 });
    assert.strictEqual($('browser-status').style.display, '');
    assert.strictEqual($('browser-status').textContent, 'Browser: 1 tab');
    hostSays({ type: 'browser-status', tabs: 3 });
    assert.strictEqual($('browser-status').textContent, 'Browser: 3 tabs');
    hostSays({ type: 'browser-status', tabs: 0 });
    assert.strictEqual($('browser-status').textContent, 'Browser: not connected');
    hostSays({ type: 'browser-status', tabs: 0, note: 'Open in browser is switched off.' });
    assert.strictEqual($('browser-status').textContent, 'Open in browser is switched off.');
  });

  test('subline per state: PR number and files, the host label, or branch vs base with counts', () => {
    assert.strictEqual(tourPillSubline({ state: 'pr', number: 104, counts: { files: 12 } }), 'PR #104 · 12 files');
    assert.strictEqual(tourPillSubline({ state: 'pr', number: 5, counts: { files: 1 } }), 'PR #5 · 1 file');
    assert.strictEqual(tourPillSubline({ state: 'pr', number: 104, label: 'PR #104 · 12 files' }), 'PR #104 · 12 files', 'what computeAvailability really sends: no counts');
    assert.strictEqual(tourPillSubline({ state: 'branch', label: 'feat/x vs main · 3 commits · 7 files' }), 'feat/x vs main · 3 commits · 7 files');
    assert.strictEqual(tourPillSubline({ state: 'branch', branch: 'feat/x', baseRef: 'main', counts: { commits: 1, files: 2 } }), 'feat/x vs main · 1 commit · 2 files');
  });

  test('none, not-bundled and disabled hide the pill; branch and pr show it with a drop-in once', () => {
    for (const st of ['none', 'not-bundled', 'disabled']) {
      hostSays({ type: 'tour-availability', state: st });
      assert.strictEqual($('tour-pill').hidden, true, st);
    }
    hostSays({ type: 'tour-availability', state: 'branch', branch: 'feat/x', baseRef: 'main', counts: { commits: 3, files: 7 } });
    assert.strictEqual($('tour-pill').hidden, false);
    assert.strictEqual($('tour-pill-sub').textContent, 'feat/x vs main · 3 commits · 7 files');
    assert.ok($('tour-pill').classList.contains('tour-pill--drop'));
    hostSays({ type: 'tour-availability', state: 'pr', number: 104, counts: { files: 12 } });
    assert.strictEqual($('tour-pill-sub').textContent, 'PR #104 · 12 files');
    hostSays({ type: 'tour-availability', state: 'none' });
    assert.strictEqual($('tour-pill').hidden, true);
  });

  test('never inside a pull-request view: hidden on pr-view, back after leaving it', () => {
    hostSays({ type: 'tour-availability', state: 'branch', label: 'x' });
    assert.strictEqual($('tour-pill').hidden, false);
    (global as any).state.prView = { number: 3 };
    hostSays({ type: 'pr-view', active: true });
    assert.strictEqual($('tour-pill').hidden, true);
    hostSays({ type: 'tour-availability', state: 'branch', label: 'x' });
    assert.strictEqual($('tour-pill').hidden, true, 'a re-sent availability does not bring it back in the PR view');
    (global as any).state.prView = null;
    hostSays({ type: 'pr-view', active: false });
    assert.strictEqual($('tour-pill').hidden, false);
  });

  test('never in a browser tab', () => {
    doc.body.classList.add('cg-browser');
    hostSays({ type: 'tour-availability', state: 'pr', number: 1 });
    assert.strictEqual($('tour-pill').hidden, true);
  });

  test('click posts tour-start; the × posts tour-dismiss and keeps it hidden for the session', () => {
    hostSays({ type: 'tour-availability', state: 'branch', label: 'x' });
    $('tour-pill-start').click();
    assert.deepStrictEqual(posted, [{ type: 'tour-start' }]);
    $('tour-pill-dismiss').click();
    assert.deepStrictEqual(posted, [{ type: 'tour-start' }, { type: 'tour-dismiss' }]);
    assert.strictEqual($('tour-pill').hidden, true);
    hostSays({ type: 'tour-availability', state: 'pr', number: 9 });
    assert.strictEqual($('tour-pill').hidden, true);
  });
});
