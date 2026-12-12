// ── SVG setup ─────────────────────────────────────────────────────────────────
const svg = d3.select('#graph')
  .append('svg')
  .attr('width', '100%')
  .attr('height', '100%');

const defs = svg.append('defs');

// Arrow marker for plain function edges. Fixed at ~9 graph units
// (userSpaceOnUse): with the default strokeWidth units an aggregated Global
// edge (stroke = linkThickness × edgeWeightScale) grew the head to 30-160px
// on screen (F20). Like #arrow-bundle it scales with the zoom, not the stroke.
// fb14 D2: refX = 10 * ARROW_TUCK (crossLinks.js) — lines end ARROW_TRIM short of the
// target's rim (rimEnds), the tip lands on the rim, the head covers the line's last
// stretch, and it is opaque because links fade with stroke-opacity, not opacity.
defs.append('marker')
  .attr('id', 'arrow')
  .attr('viewBox', '0 -5 10 10')
  .attr('refX', 2.5)
  .attr('refY', 0)
  .attr('markerWidth', 9)
  .attr('markerHeight', 9)
  .attr('markerUnits', 'userSpaceOnUse')
  .attr('orient', 'auto')
  .append('path')
  .attr('d', 'M0,-5L10,0L0,5')
  .attr('fill', 'context-stroke');

// Fixed-size arrowhead for cross-folder bundles: #arrow scales with the
// stroke width (markerUnits defaults to strokeWidth) and bundle strokes reach
// ~24px, giving ~96px triangles. userSpaceOnUse keeps this head ~9 graph
// units — it scales with the zoom like the graph itself.
defs.append('marker')
  .attr('id', 'arrow-bundle')
  .attr('viewBox', '0 -5 10 10')
  .attr('refX', 10)
  .attr('refY', 0)
  .attr('markerWidth', 9)
  .attr('markerHeight', 9)
  .attr('markerUnits', 'userSpaceOnUse')
  .attr('orient', 'auto')
  .append('path')
  .attr('d', 'M0,-5L10,0L0,5')
  .attr('fill', 'context-stroke');

// Default glow filter
const glowFilter = defs.append('filter')
  .attr('id', 'glow')
  .attr('x', '-50%').attr('y', '-50%')
  .attr('width', '200%').attr('height', '200%');
glowFilter.append('feGaussianBlur').attr('in', 'SourceGraphic').attr('stdDeviation', '4').attr('result', 'blur');
const fm1 = glowFilter.append('feMerge');
fm1.append('feMergeNode').attr('in', 'blur');
fm1.append('feMergeNode').attr('in', 'SourceGraphic');

// Hover glow filter (larger blur)
const hoverFilter = defs.append('filter')
  .attr('id', 'glow-hover')
  .attr('x', '-100%').attr('y', '-100%')
  .attr('width', '300%').attr('height', '300%');
hoverFilter.append('feGaussianBlur').attr('in', 'SourceGraphic').attr('stdDeviation', '8').attr('result', 'blur');
const fm2 = hoverFilter.append('feMerge');
fm2.append('feMergeNode').attr('in', 'blur');
fm2.append('feMergeNode').attr('in', 'SourceGraphic');

// Book icon symbol for library nodes
defs.append('symbol')
  .attr('id', 'icon-book')
  .attr('viewBox', '0 0 16 16')
  .append('path')
  .attr('d', 'M1 2.5A1.5 1.5 0 0 1 2.5 1h11A1.5 1.5 0 0 1 15 2.5v11a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 1 13.5v-11zM2.5 2a.5.5 0 0 0-.5.5v11a.5.5 0 0 0 .5.5h11a.5.5 0 0 0 .5-.5v-11a.5.5 0 0 0-.5-.5h-11zM3 5.5a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5zm0 2a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5zm0 2a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 0 1h-5a.5.5 0 0 1-.5-.5z');

// Transform groups
const g = svg.append('g');
const folderG = g.append('g').attr('class', 'folder-bubbles');
const fileG   = g.append('g').attr('class', 'file-circles');
const classG  = g.append('g').attr('class', 'class-bubbles');
const frameG = g.append('g').attr('class', 'frames');   // frames engine layer (empty in global path)
const linkG = g.append('g').attr('class', 'links');
const nodeG = g.append('g').attr('class', 'nodes');
const labelG = g.append('g').attr('class', 'labels');
const libNodeG = g.append('g').attr('class', 'lib-nodes');
const libLabelG = g.append('g').attr('class', 'lib-labels');
// fb14 D4: a hovered function's lines are lifted here — above every node (Global path;
// Shelf lifts into its frame's g.f-hl, frameRender.frameLiftLayer).
const hlLinkG = g.insert('g', 'g.labels').attr('class', 'hl-links');

// ── Zoom ──────────────────────────────────────────────────────────────────────
const zoomBehavior = d3.zoom()
  .scaleExtent([0.02, 10])
  .on('zoom', (event) => {
    g.attr('transform', event.transform);
    state.currentZoom = event.transform.k;
    // A gesture (wheel/drag/pinch) has a sourceEvent; programmatic fits don't.
    // Once the user takes the viewport, automatic re-fits stop (see F2).
    if (event.sourceEvent) { state.userZoomed = true; }
    updateTextVisibility();
    if (typeof onFramesZoom === 'function') { onFramesZoom(); } // W3: culling + LOD
  });

svg.call(zoomBehavior);
svg.on('dblclick.zoom', null); // Remove D3's default dblclick-to-zoom
svg.on('dblclick', (event) => {
  const t = event.target;
  if (t.tagName === 'circle' || t.classList.contains('cloud-node')) return;
  fitToView();
});

// ── Helpers ───────────────────────────────────────────────────────────────────
// Memoised (hotCache.js): it is called from per-element d3 accessors. Dropped
// on theme changes and at every render start. Self-contained on purpose —
// themeVars.test extracts this function by source text.
function getCSSVar(name) {
  // Read from <body>: VS Code puts the theme class there (body.vscode-light),
  // so documentElement never sees the light-theme --cograph-* overrides.
  const read = (n) => getComputedStyle(document.body || document.documentElement).getPropertyValue(n).trim();
  return (typeof cssVarCached === 'function') ? cssVarCached(name, read) : read(name);
}

function nodeRadius(d) {
  return ((d._size ?? 6) / 2) * settings.nodeSize;
}

function nodeColor(d) {
  if (d.isLibrary)       return getCSSVar('--cograph-node-library');
  if (d.isSynthetic)     return 'var(--vscode-button-background, #0e639c)';
  if (d.isCluster)       return getCSSVar('--cograph-node-cluster');
  if (d.isEntryPoint)    return getCSSVar('--cograph-node-entry');
  return getCSSVar('--cograph-node-default');
}

function fileColor(file) {
  if (!file) return 'transparent';
  let hash = 0;
  for (let i = 0; i < file.length; i++) {
    hash = ((hash << 5) - hash) + file.charCodeAt(i);
    hash |= 0;
  }
  return `hsl(${((hash % 360) + 360) % 360}, 70%, 65%)`;
}


function bumpCountFor(d) {
  return Math.max(5, Math.min(12, Math.round(4 + Math.log2((d.memberCount ?? 1) + 1))));
}

// Returns an SVG path string centered at (0,0) with effective radius R.
// Draws bumpCount convex arcs to create a cloud silhouette.
function generateCloudPath(R, bumpCount) {
  const bumpR = R * 0.38;
  const innerR = R - bumpR * 0.45;
  const pts = Array.from({ length: bumpCount }, (_, i) => {
    const a = (i / bumpCount) * 2 * Math.PI - Math.PI / 2;
    return { x: innerR * Math.cos(a), y: innerR * Math.sin(a) };
  });
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < bumpCount; i++) {
    const next = pts[(i + 1) % bumpCount];
    d += ` A ${bumpR} ${bumpR} 0 0 1 ${next.x} ${next.y}`;
  }
  return d + ' Z';
}

// Plain circle path (two arcs), centered at (0,0).
function circlePath(R) {
  return `M ${-R} 0 A ${R} ${R} 0 1 0 ${R} 0 A ${R} ${R} 0 1 0 ${-R} 0 Z`;
}

// Shape selector for the cloud-node layer: files → circle, collapsed folders →
// compact closed-folder silhouette (matches the open frames' tab chrome),
// everything else (structural clusters) → cloud silhouette.
function generateNodeShapePath(d, R) {
  if (d.isFileCluster) { return circlePath(R); }
  if (d.isFolderCluster && typeof closedFolderPath === 'function') { return closedFolderPath(R); }
  return generateCloudPath(R, bumpCountFor(d));
}

function chargeStrength(d) {
  return -settings.repelForce;
}

// ── Large-graph gate (P1 quick wins — issue #52) ──────────────────────────────
// Below the threshold every path behaves exactly as before; above it drags are
// local, ticks coalesce to animation frames and the per-node glow is dropped.
const BIG_GRAPH_N = 500;
function isBigGraph() { return state.currentNodes.length > BIG_GRAPH_N; }

// Shared drag policy for every drag factory (node/file/folder/box/class).
function reheatForDrag(event) {
  if (state.layoutMode !== 'dynamic' || isBigGraph()) { return; }
  if (!event.active && state.simulation) { state.simulation.alphaTarget(0.3).restart(); }
}
// True when the drag handler must write x/y itself (no simulation driving it).
function dragMovesDirectly() { return state.layoutMode === 'static' || isBigGraph(); }
// Returns true when the caller should release fx/fy (small dynamic graphs);
// big graphs keep dragged nodes pinned where dropped instead of re-agitating.
function coolAfterDrag(event) {
  if (state.layoutMode !== 'dynamic' || isBigGraph()) { return false; }
  if (!event.active && state.simulation) { state.simulation.alphaTarget(0); }
  return true;
}
function glowAttr() { return isBigGraph() ? null : 'url(#glow)'; }

// Links sit quieter inside shelf frames (slots already show the grouping).
function linkRestOpacity() {
  return (typeof usesFrames === 'function' && usesFrames()) ? 0.35 : 0.7;
}

// An edge touching a folder/file drill-down cluster node (vs a function↔function edge).
function isFolderLink(d) {
  const s = d.source, t = d.target;
  return !!(s && t && (s.isFolderCluster || s.isFileCluster || t.isFolderCluster || t.isFileCluster));
}

// Creates (or recreates) a per-cluster hard-stop linearGradient in <defs>.
// Returns the fill string e.g. 'url(#cograph-lang-grad-...)'.
function ensureClusterGradient(d) {
  const safeId = 'cograph-lang-grad-' + d.id.replace(/[^a-zA-Z0-9]/g, '_');
  defs.select('#' + safeId).remove();
  const grad = defs.append('linearGradient')
    .attr('id', safeId)
    .attr('x1', '0%').attr('x2', '100%')
    .attr('y1', '0%').attr('y2', '0%');
  let offset = 0;
  for (const { lang, fraction } of d.languageBreakdown) {
    const color = getLanguageColor(lang);
    grad.append('stop').attr('offset', `${(offset * 100).toFixed(1)}%`).attr('stop-color', color);
    grad.append('stop').attr('offset', `${((offset + fraction) * 100).toFixed(1)}%`).attr('stop-color', color);
    offset += fraction;
  }
  return `url(#${safeId})`;
}

// Language colors on clusters are always shown regardless of languageMode toggle.
// Folders & connectivity clusters tint by the mix of languages they contain;
// files (one language) take that language's solid colour.
function resolveClusterFill(d) {
  if (d.isFileCluster) return getLanguageColor(d.language) || getCSSVar('--cograph-node-cluster');
  if (d.languageBreakdown?.length > 1) return ensureClusterGradient(d);
  if (d.languageBreakdown?.length === 1) return getLanguageColor(d.languageBreakdown[0].lang) ?? getCSSVar('--cograph-node-cluster');
  return getCSSVar('--cograph-node-cluster');
}

// Runs on every zoom event: only rewrite label opacity when the fade threshold
// is actually crossed (or a render swapped the label selections).
const __textVis = { opacity: null, denseHidden: null, labels: null, libLabels: null };
function updateTextVisibility() {
  if (!state.svgLabels) return;
  const opacity = state.currentZoom >= settings.textFadeThreshold ? 1 : 0;
  // B6: labels inside dense file slots (frames engine) stay hidden until the
  // viewer zooms close enough to read them — a second threshold for the gate.
  const denseZoom = (typeof DENSE !== 'undefined') ? DENSE.LABEL_ZOOM : Infinity;
  const denseHidden = state.currentZoom < denseZoom;
  if (__textVis.opacity === opacity && __textVis.denseHidden === denseHidden
      && __textVis.labels === state.svgLabels
      && __textVis.libLabels === (state.svgLibLabels ?? null)) { return; }
  __textVis.opacity = opacity;
  __textVis.denseHidden = denseHidden;
  __textVis.labels = state.svgLabels;
  __textVis.libLabels = state.svgLibLabels ?? null;
  state.svgLabels.style('opacity', d => (d && d._denseSlot && denseHidden) ? 0 : opacity);
  state.svgLibLabels?.style('opacity', opacity);
}

function fitToView() {
  if (!state.currentNodes.length) return;
  const xs = state.currentNodes.map(n => n.x).filter(v => v != null && isFinite(v));
  const ys = state.currentNodes.map(n => n.y).filter(v => v != null && isFinite(v));
  if (!xs.length) return;
  let maxR = 0;
  for (const n of state.currentNodes) {
    if (n.x != null && isFinite(n.x)) { maxR = Math.max(maxR, nodeRadius(n)); }
  }
  fitToRect(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), maxR);
}

/** Animate the view onto a graph-space rect (maxR: largest node radius inside it). */
function fitToRect(minX, minY, maxX, maxY, maxR) {
  const svgEl = svg.node();
  const W = svgEl.clientWidth || window.innerWidth;
  const H = svgEl.clientHeight || window.innerHeight;
  const pad = 60;
  const scale = (typeof fitScale === 'function')
    ? fitScale(maxX - minX, maxY - minY, W, H, maxR, pad)
    : Math.min((W - pad * 2) / (maxX - minX || 1), (H - pad * 2) / (maxY - minY || 1), 4);
  svg.transition().duration(500).call(
    zoomBehavior.transform,
    d3.zoomIdentity
      .translate(W / 2 - scale * (minX + maxX) / 2, H / 2 - scale * (minY + maxY) / 2)
      .scale(scale)
  );
}

// ── Drag (swimming effect) ────────────────────────────────────────────────────
const drag = d3.drag()
  .container(function () { return g.node(); }) // absolute coords (identity in global path)
  .on('start', (event, d) => {
    if (typeof fnNameOn === 'function') { fnNameOn(d.id, 'drag', true); }   // F28: named while dragged
    if (typeof hoverPinHandOver === 'function') { hoverPinHandOver(d); }    // X2: the drag owns the pin now
    reheatForDrag(event);
    d.fx = d.x;
    d.fy = d.y;
  })
  .on('drag', (event, d) => {
    const __t0 = __pb();
    d.fx = event.x;
    d.fy = event.y;
    if (dragMovesDirectly()) {
      // Simulation not driving this node — sync x/y directly so ticked() renders correctly
      d.x = event.x;
      d.y = event.y;
      ticked(d);
    }
    __pe('drag:move', __t0);
  })
  .on('end', (event, d) => {
    if (typeof fnNameOn === 'function') { fnNameOn(d.id, 'drag', false); }
    // W5: dropped outside its file slot in Shelf+Dynamic → snap back via the
    // facade (reheat while pinned, release a microtask later).
    if (typeof snapBackToSlot === 'function' && snapBackToSlot(d)) {
      window.markDirty?.();
      return;
    }
    if (coolAfterDrag(event)) {
      d.fx = null;
      d.fy = null; // release — node rejoins simulation
    }
    // static / big graph: keep fx/fy pinned so node stays exactly where dropped
    window.markDirty?.();
  });

// ── Tick ──────────────────────────────────────────────────────────────────────
// Above the big-graph threshold manual tick requests (static drags, filter
// changes) coalesce into one animation frame; d3's own timer already ticks at
// most once per frame, so small graphs keep the synchronous path.
let __tickPending = false;
function ticked(movedNode) {
  if (typeof usesFrames === 'function' && usesFrames()) {
    // A node drag only moves its own frame's members (frameRender fast path).
    if (movedNode && typeof tickFrameOfNode === 'function') { tickFrameOfNode(movedNode); }
    else { tickFrames(); }
    return;
  }
  if (!isBigGraph()) { tickedNow(); return; }
  if (__tickPending) { return; }
  __tickPending = true;
  requestAnimationFrame(() => { __tickPending = false; tickedNow(); });
}

const __ends = { x1: 0, y1: 0, x2: 0, y2: 0 };   // rimEnds scratch (no allocation per link)
function linkTrim() { return settings.arrows ? ARROW_TRIM : 0; }

function tickedNow() {
  const __perfT0 = (typeof perfOn === 'function' && perfOn()) ? perfNow() : 0;
  const trim = linkTrim();
  state.svgLinks?.each(function (d) {
    const s = d.source, t = d.target;
    rimEnds(__ends, s.x, s.y, t.x, t.y, nodeRadius(s), nodeRadius(t), trim);
    this.setAttribute('x1', __ends.x1);
    this.setAttribute('y1', __ends.y1);
    this.setAttribute('x2', __ends.x2);
    this.setAttribute('y2', __ends.y2);
  });
  state.svgNodes?.each(function (d) {
    this.setAttribute('cx', d.x);
    this.setAttribute('cy', d.y);
  });
  if (typeof writeXfileCue === 'function') { writeXfileCue('global'); }   // F1 ↗ cues
  state.svgCloudNodes?.each(function (d) {
    this.setAttribute('transform', `translate(${d.x},${d.y})`);
  });
  state.svgLabels?.each(function (d) {
    // W3: collapsed folder names live inside the glyph body.
    const inGlyph = d.isFolderCluster && typeof closedFolderLabelPos === 'function'
      ? closedFolderLabelPos(nodeRadius(d)) : null;
    const y = inGlyph ? d.y + inGlyph.y
      : (d.isFolderCluster || d.isFileCluster) ? d.y + nodeRadius(d) + 6
      : (d.isCluster || d.isSynthetic) ? d.y
      : d.y + nodeRadius(d) + 10;
    this.setAttribute('x', d.x);
    this.setAttribute('y', y);
    // Multi-line (name + count) labels: each tspan needs its own x to stay centered.
    for (let i = 0; i < this.children.length; i++) {
      this.children[i].setAttribute('x', d.x);
    }
  });
  state.svgLibNodes?.each(function (d) {
    const r = nodeRadius(d);
    this.setAttribute('transform', `translate(${d.x - r},${d.y - r})`);
  });
  state.svgLibLabels?.each(function (d) {
    this.setAttribute('x', d.x);
    this.setAttribute('y', d.y + nodeRadius(d) + 10);
  });

  // Auto-fit once after initial settling
  if (!state.hasFitted && state.simulation && state.simulation.alpha() < 0.1) {
    state.hasFitted = true;
    fitToView();
  }

  // One visibility pass per tick, shared by every overlay (was 3× per tick).
  const needsVis = state.svgFileCircles || state.svgDrilldownBoxes
    || (state.classMode && state.svgClassBubbles);
  const vis = needsVis ? getVisibleNodeIds() : null;
  tickFileCircles(vis);     // global from folder.js (file circles — overlay AND drill-down)
  tickFolderOverlay();      // global from folder.js (connect/class folder bubbles)
  tickDrilldownBoxes(vis);  // global from drilldown.js (file-mode folder boxes)
  tickClassOverlay(vis);    // global from class.js
  if (__perfT0) { perfTick(perfNow() - __perfT0); }
}

// perf.js span helpers, safe when perf.js is not loaded (unit tests).
function __pb() { return (typeof perfBegin === 'function') ? perfBegin() : 0; }
function __pe(name, t0) { if (t0) { perfEnd(name, t0); } }

// ── Node event handlers ───────────────────────────────────────────────────────
// Link highlighting is O(degree): hoverIndex.js toggles one class on the root
// <g> (dims every link via CSS) plus a class on the hovered node's own links.
const __hover = (typeof createHoverIndex === 'function') ? createHoverIndex() : null;

function hoverLinksOn(d, hlWidth) {
  if (pinnedFocusIds().length) { hoverFocusOn(d, hlWidth); return; }   // P1: union with the pins
  focusDimCancel();
  if (!__hover) { return; }
  __hover.sync(state.svgLinks, state.svgLabels);
  __hover.highlight(g.node(), d.id, hlWidth);
}

/** The pointer left a node: the pinned focus stays (pinnedCards.js), else everything clears. */
function hoverLinksOff() {
  focusDimCancel();
  if (pinnedFocusIds().length) { hoverFocusOn(null, Math.max(1.5, settings.linkThickness)); return; }
  if (__hover) { __hover.clear(); }
}

/** Pinned function ids (pinnedCards.js keeps state.pinnedFns); [] without the module. */
function pinnedFocusIds() { return state.pinnedFns ? [...state.pinnedFns] : []; }

/** pinnedCards.js: a pin was added or removed — redraw the focus with the pointer's node kept. */
function pinnedFocusChanged() {
  const hovered = __focusId;
  if (hovered != null || pinnedFocusIds().length) { hoverFocusOn(hovered == null ? null : { id: hovered }, Math.max(1.5, settings.linkThickness)); }
  else if (__hover) { focusDimCancel(); __hover.clear(); }
  if (typeof updateCrossHover === 'function' && typeof usesFrames === 'function' && usesFrames()) { updateCrossHover(); }
}

// fb14 D4: the function being hovered (kept across a re-render, see renderElements).
let __focusId = null;
// The dim comes after a short dwell: it repaints the whole view (10k fixture, headless,
// 1 176 circles: +7-10 ms median per hover when immediate). Lines, lift and name stay
// immediate; sweeping the pointer across nodes no longer repaints the canvas per node.
const FOCUS_DIM_DELAY_MS = 100;
let __focusDimTimer = 0;

function focusDimCancel() {
  __focusId = null;
  if (__focusDimTimer) { clearTimeout(__focusDimTimer); __focusDimTimer = 0; }
}

/** Where a hovered function's line is lifted to: above every node, same coordinate space. */
function hoverLiftTarget(el) {
  if (typeof usesFrames === 'function' && usesFrames()) {
    return typeof frameLiftLayer === 'function' ? frameLiftLayer(el) : null;
  }
  return el.parentNode === linkG.node() ? hlLinkG.node() : null;
}

/**
 * Function hover: its lines on top, its callers/callees full, everything else dimmed.
 * Pinned functions (pinnedCards.js, P1) join the focus: it is the union of the pinned
 * ones and `d` (null = only the pins, the pointer is elsewhere). The pins form a click
 * trail: each older pin's lines are a step fainter (pcTrailWeights), `d`'s are full.
 */
function hoverFocusOn(d, hlWidth) {
  if (!__hover) { return; }
  const hoverId = d ? d.id : null;
  const ids = pinnedFocusIds();
  if (hoverId != null && !ids.includes(hoverId)) { ids.push(hoverId); }
  if (!ids.length) { return; }
  __hover.sync(state.svgLinks, state.svgLabels);
  __hover.syncNodes([state.svgNodes, state.svgCloudNodes, state.svgLibNodes]);
  const extra = (typeof crossPartnersOf === 'function' && typeof usesFrames === 'function' && usesFrames())
    ? ids.flatMap(crossPartnersOf) : [];
  // a refresh keeps the dim; so does any change while a pin holds it
  const wasDimmed = g.classed('cg-focus') && (__focusId === hoverId || ids.length > (hoverId != null ? 1 : 0));
  focusDimCancel();
  // click trail: the newest pin's lines full, each older pin's a step fainter, the hovered full
  const weights = typeof pcTrailWeights === 'function' ? pcTrailWeights(pinnedFocusIds(), hoverId) : null;
  __hover.focus(g.node(), ids, hlWidth, extra, hoverLiftTarget, weights);
  __focusId = hoverId;
  if (wasDimmed) { __hover.dim(); return; }
  __focusDimTimer = setTimeout(() => {
    __focusDimTimer = 0;
    if (__focusId === hoverId && __hover) { __hover.dim(); }
  }, FOCUS_DIM_DELAY_MS);
}

/** After a re-render: the focus follows the new elements, or ends with its node (pins: P4). */
function refreshHoverFocus() {
  if (!__hover || (__focusId == null && !pinnedFocusIds().length)) { return; }
  const id = __focusId;
  const alive = id != null && state.currentNodes.some(n => n.id === id) && getVisibleNodeIds().has(id);
  if (alive) { hoverFocusOn({ id }, Math.max(1.5, settings.linkThickness)); } else { hoverLinksOff(); }
}

function hoverLabelSel(d, on) {
  const el = __hover ? __hover.labelOf(d.id) : null;
  // Labels layer parked by the zoom LOD (frameRender W3): lend the label to its frame.
  if (el && on !== undefined && typeof borrowHoverLabel === 'function') { borrowHoverLabel(el, d._frame, on); }
  return el ? d3.select(el) : null;
}

function hoverCrossLinks(id) {
  if (id != null && !(typeof usesFrames === 'function' && usesFrames())) { return; }
  if (id == null && !state._frameHoverId) { return; }
  state._frameHoverId = id;
  if (typeof updateCrossHover === 'function') { updateCrossHover(); }
}

function onNodeMouseOver(event, d) {
  const __t0 = __pb();
  if (typeof fnNameOn === 'function') { fnNameOn(d.id, 'hover', true); }   // F28: the name at once
  if (typeof hoverPinOn === 'function') { hoverPinOn(d); }                  // X2: hold it while read
  hoverCrossLinks(d.id);
  d3.select(event.currentTarget)
    .style('fill', getCSSVar('--cograph-node-hover'))
    .attr('r', nodeRadius(d) * 1.15)
    .attr('filter', 'url(#glow-hover)');
  hoverFocusOn(d, Math.max(1.5, settings.linkThickness));
  hoverLabelSel(d, true)
    ?.style('opacity', 1)
    .attr('font-size', `${11.5 * settings.textSize}px`)
    .attr('fill', getCSSVar('--cograph-label-hover'));
  __pe('hover:over', __t0);
}

function onNodeMouseOut(event, d) {
  const __t0 = __pb();
  if (typeof fnNameOn === 'function') { fnNameOn(d.id, 'hover', false); }
  if (typeof hoverPinOff === 'function') { hoverPinOff(d); }
  hoverCrossLinks(null);
  d3.select(event.currentTarget)
    .style('fill', resolveNodeFill(d))
    .attr('r', nodeRadius(d))
    .attr('filter', glowAttr());
  hoverLinksOff();
  hoverLabelSel(d, false)
    ?.style('opacity', state.currentZoom >= settings.textFadeThreshold ? 1 : 0)
    .attr('font-size', `${(d.isSynthetic ? 12 : 9) * settings.textSize}px`)
    .attr('fill', (d.isCluster || d.isSynthetic) ? getCSSVar('--cograph-label-cluster') : getCSSVar('--cograph-label-default'));
  __pe('hover:out', __t0);
}

function onCloudMouseOver(event, d) {
  const __t0 = __pb();
  hoverCrossLinks(d.id);
  d3.select(event.currentTarget)
    .style('fill', getCSSVar('--cograph-node-hover'))
    .attr('filter', 'url(#glow-hover)')
    .transition().duration(120)
    .attr('d', generateNodeShapePath(d, nodeRadius(d) * 1.15));
  hoverLinksOn(d, Math.max(1.5, settings.linkThickness));
  hoverLabelSel(d, true)
    ?.style('opacity', 1)
    .attr('font-size', `${11.5 * settings.textSize}px`)
    .attr('fill', getCSSVar('--cograph-label-hover'));
  __pe('hover:over', __t0);
}

function onCloudMouseOut(event, d) {
  const __t0 = __pb();
  hoverCrossLinks(null);
  d3.select(event.currentTarget)
    .style('fill', resolveClusterFill(d))
    .attr('filter', glowAttr())
    .transition().duration(120)
    .attr('d', generateNodeShapePath(d, nodeRadius(d)));
  hoverLinksOff();
  hoverLabelSel(d, false)
    ?.style('opacity', state.currentZoom >= settings.textFadeThreshold ? 1 : 0)
    .attr('font-size', `${(d.isSynthetic ? 12 : 9) * settings.textSize}px`)
    .attr('fill', getCSSVar('--cograph-label-cluster'));
  __pe('hover:out', __t0);
}

// ── Render sub-functions ──────────────────────────────────────────────────────
function prepareRenderData(elements, positionHints = new Map()) {
  const nodeData = elements.filter(e => e.data.source === undefined);
  const edgeData = elements.filter(e => e.data.source !== undefined);

  state.connectedNodeIds = new Set();
  edgeData.forEach(e => {
    state.connectedNodeIds.add(e.data.source);
    state.connectedNodeIds.add(e.data.target);
  });

  const oldPositions = new Map(state.currentNodes.map(n => [n.id, { x: n.x, y: n.y }]));
  const svgEl = svg.node();
  const W = svgEl.clientWidth || window.innerWidth;
  const H = svgEl.clientHeight || window.innerHeight;

  state.currentNodes = nodeData.map(e => ({
    ...e.data,
    x: oldPositions.get(e.data.id)?.x ?? positionHints.get(e.data.id)?.x ?? W / 2 + (Math.random() - 0.5) * 200,
    y: oldPositions.get(e.data.id)?.y ?? positionHints.get(e.data.id)?.y ?? H / 2 + (Math.random() - 0.5) * 200,
  }));

  const allLinks = edgeData.map(e => ({
    source: e.data.source,
    target: e.data.target,
    isLibraryEdge: e.data.isLibraryEdge ?? false,
    _count: e.data._count ?? 1,
    pending: e.data.pending ?? false,
  }));
  const visibleSet = getVisibleNodeIds();
  return { allLinks, visibleSet };
}

// Aggregated-edge thickness: grows sub-linearly with the number of underlying calls.
function edgeWeightScale(count) {
  return 1 + Math.log2(Math.max(1, count || 1)) * 0.6;
}

// U1 same-file rule: cross-file lines carry .xfile and are hidden by ONE class
// on the zoom root, so the toggle needs no re-render and the layout (which
// still uses every edge) is identical either way. Hover (.cg-hl) reveals them.
let __fileOfFor = null, __fileOf = null;
function linkFileOf() {
  if (__fileOfFor !== state.currentNodes) { __fileOfFor = state.currentNodes; __fileOf = fileLookup(state.currentNodes); }
  return __fileOf;
}

function applySameFileEdges() {
  g.classed('same-file-only', !!settings.sameFileEdgesOnly);
}

function renderLinks(allLinks, visibleSet, parent = linkG) {
  const fileOf = linkFileOf();
  return parent.selectAll('line')
    .data(allLinks)
    .join('line')
    .classed('xfile', d => !isSameFileLink(d, fileOf))
    .attr('stroke', d => d.isLibraryEdge ? getCSSVar('--cograph-link-library') : getCSSVar('--cograph-link-default'))
    // F1 (1.4 feedback): dashed means only "not there yet"; library calls differ by colour.
    .attr('stroke-dasharray', d => d.pending ? '4,3' : null)
    .attr('stroke-width', d => settings.linkThickness * edgeWeightScale(d._count))
    .attr('stroke-opacity', d => d.pending ? 0.4 : 0.7)   // not opacity: the head stays opaque (fb14 D2)
    .attr('marker-end', settings.arrows ? 'url(#arrow)' : null)
    .each(function(d) {
      // Tooltip for aggregated edges (folder/file clusters); skipped for plain 1-call edges.
      let t = this.querySelector('title');
      if (d._count > 1 || d.pending) {
        if (!t) { t = document.createElementNS('http://www.w3.org/2000/svg', 'title'); this.appendChild(t); }
        t.textContent = d.pending ? `${d._count}+ calls (parsing…)` : `${d._count} calls`;
      } else if (t) {
        t.remove();
      }
    })
    // F27: Shelf hands links whose ends are already node objects (stampLinkRefs);
    // testing the object against the id set hid every in-frame line.
    .style('display', d => (visibleSet.has(linkEndId(d.source)) && visibleSet.has(linkEndId(d.target))) ? null : 'none');
}

function linkEndId(e) { return (e !== null && typeof e === 'object') ? e.id : e; }

function renderNodes(visibleSet, nodes = state.currentNodes, parent = nodeG) {
  return parent.selectAll('circle.regular-node')
    .data(nodes.filter(n => !n.isLibrary && !n.isCluster && !n.isSynthetic && !n.isFileAnchor), d => d.id)
    .join(
      enter => enter.append('circle').attr('class', 'regular-node'),
      update => update,
      exit => exit.remove()
    )
    .attr('r', d => nodeRadius(d))
    .style('fill', d => resolveNodeFill(d))
    .attr('stroke', d => resolveNodeStroke(d))
    .attr('stroke-width', d => resolveNodeStrokeWidth(d))
    .attr('filter', glowAttr())
    .attr('cursor', 'pointer')
    .style('display', d => visibleSet.has(d.id) ? null : 'none')
    .call(drag)
    .on('click', (event, d) => {
      event.stopPropagation();
      if (settings.openFunctionPopup) {
        // Pinned cards (Bela 2026-11-10): a click keeps the hover card; its button opens the popup.
        if (typeof togglePinnedCard === 'function' && togglePinnedCard(d)) { return; }
        showFuncPopup(d);
      } else if (d.file && d.line > 0) {
        vscode.postMessage({ type: 'navigate', file: d.file, line: d.line });
      }
    })
    .on('mouseover', onNodeMouseOver)
    .on('mouseout', onNodeMouseOut);
}

function renderCloudNodes(visibleSet, nodes = state.currentNodes, parent = nodeG) {
  const currentIds = new Set(state.currentNodes.map(n => n.id));
  return parent.selectAll('path.cloud-node')
    .data(nodes.filter(n => (n.isCluster || n.isSynthetic) && !n.isLibrary), d => d.id)
    .join(
      // No fade/morph transitions: a folder click triggers several rapid re-renders
      // (expand → parse spinner → graph-patch) that interrupt them, leaving cloud
      // nodes stuck at partial/zero opacity (a folder vanishing or dimming). Set
      // opacity and shape directly so a node is always fully drawn.
      enter => enter.append('path').attr('class', 'cloud-node')
        .attr('d', d => generateNodeShapePath(d, nodeRadius(d)))
        .style('fill', d => resolveClusterFill(d))
        .attr('filter', glowAttr())
        .attr('cursor', 'pointer')
        .style('display', d => visibleSet.has(d.id) ? null : 'none')
        .style('opacity', 1),
      update => update
        .attr('filter', glowAttr())
        .style('display', d => visibleSet.has(d.id) ? null : 'none')
        .style('fill', d => resolveClusterFill(d))
        .style('opacity', 1)
        .attr('d', d => generateNodeShapePath(d, nodeRadius(d))),
      exit => exit
        .each(function(d) {
          // Only drop the gradient if no surviving node still uses this id — a
          // duplicate DOM element exiting must not delete the real node's fill.
          if (!currentIds.has(d.id)) {
            defs.select('#cograph-lang-grad-' + d.id.replace(/[^a-zA-Z0-9]/g, '_')).remove();
          }
        })
        // Remove immediately. A fade-out transition here gets interrupted by the
        // rapid re-renders that follow a folder click (expand → parse spinner →
        // graph-patch), so its `.remove()` never fires and the exited folder node
        // lingers as a frozen, disconnected duplicate.
        .interrupt()
        .remove()
    )
    .call(drag)
    .on('click', (event, d) => {
      event.stopPropagation();
      if (d.isFolderCluster || d.isFileCluster) {
        if (typeof toggleFileClusterExpand === 'function') { toggleFileClusterExpand(d); }
        return;
      }
      // Collapsed cluster (incl. the detail-0 synthetic root) → expand on click.
      state.expandedClusters.add(d.id);
      applyComplexity();
    })
    .on('contextmenu', (event, d) => {
      if (!d.isFolderCluster || typeof showContextMenu !== 'function') { return; }
      event.preventDefault();
      event.stopPropagation();
      const fp = d._folderPath;
      const items = [
        { label: `${d.label} (Folder)`, isHeader: true },
        { label: 'Elapse folder',         action: () => { if (typeof elapseFolder === 'function') { elapseFolder(fp); } } },
        { label: 'Only show this folder', action: () => { state.onlyShowFolder = fp; applyStructuralFilters(); ticked(); updateFolderPanel(); } },
        { label: 'Hide folder',           action: () => { state.hiddenFolders.add(fp); applyStructuralFilters(); ticked(); updateFolderPanel(); } },
        { label: 'Go to folder',          action: () => vscode.postMessage({ type: 'navigate', file: fp, line: 1 }) },
      ];
      if (state.hiddenFolders.size > 0 || state.onlyShowFolder || state.hiddenFiles?.size || state.onlyShowFile) {
        // 'Show all' clears EVERY view filter, file-level included — a glyph's
        // menu must not strand an onlyShowFile no slot menu can reach.
        items.push({ label: 'Show all', action: () => { state.hiddenFolders.clear(); state.onlyShowFolder = null; state.hiddenFiles?.clear(); state.onlyShowFile = null; applyStructuralFilters(); ticked(); updateFolderPanel(); } });
      }
      showContextMenu(event, items);
    })
    .on('mouseover', onCloudMouseOver)
    .on('mouseout', onCloudMouseOut);
}

function renderLabels(visibleSet, nodes = state.currentNodes, parent = labelG) {
  return parent.selectAll('text')
    .data(nodes.filter(n => !n.isLibrary && !n.isFileAnchor), d => d.id)
    .join('text')
    .classed('fn-name', d => typeof isFnLabelDatum === 'function' && isFnLabelDatum(d))   // F28
    .each(function (d) {
      // Folder/file glyphs carry a dim second line with the count (e.g. "23 files").
      // Rebuilt only when the text changed — not on every re-render.
      // W3: a collapsed FOLDER's name sits INSIDE the glyph body (ellipsized
      // to its width; the count line only when the body fits two lines).
      const inGlyph = d.isFolderCluster && typeof closedFolderLabelPos === 'function'
        ? closedFolderLabelPos(nodeRadius(d)) : null;
      const name = inGlyph
        ? cutLabel(d.label, Math.max(4, Math.floor(inGlyph.maxW / (5 * settings.textSize))))
        : d.label;
      const sub = d._sub && (!inGlyph || inGlyph.fits2) ? d._sub : '';
      const sig = `${name}\n${sub}`;
      if (this.__labelSig === sig) { return; }
      this.__labelSig = sig;
      const t = d3.select(this);
      t.selectAll('tspan').remove();
      t.append('tspan').attr('dy', sub && inGlyph ? '-0.55em' : null).text(name);
      if (sub) {
        t.append('tspan').attr('dy', '1.15em').attr('font-size', '0.78em').attr('opacity', 0.6).text(sub);
      }
    })
    .attr('font-size', d => `${(d.isSynthetic ? 12 : 9) * settings.textSize}px`)
    .attr('fill', d => (d.isCluster || d.isSynthetic) ? getCSSVar('--cograph-label-cluster') : getCSSVar('--cograph-label-default'))
    .attr('text-anchor', 'middle')
    .attr('dominant-baseline', d => d.isFolderCluster ? 'middle' : d.isFileCluster ? 'hanging' : (d.isCluster || d.isSynthetic) ? 'middle' : 'auto')
    .attr('pointer-events', 'none')
    .style('display', d => visibleSet.has(d.id) ? null : 'none')
    .style('opacity', state.currentZoom >= settings.textFadeThreshold ? 1 : 0)
    .style('text-decoration', d =>
      state.gitMode && (d.gitStatus?.unstaged === 'deleted' || d.gitStatus?.staged === 'deleted') ? 'line-through' : null
    );
}

function startSimulation(allLinks) {
  if (typeof perfMark === 'function') { perfMark('sim:start'); }
  // Reuse the existing global simulation on a reanalysis reheat and, above the
  // big-graph threshold, on every re-render (a folder-parse patch otherwise
  // constructs a fresh simulation and re-settles the world).
  const reusable = state.simulation && !state.simulation.isFrameFacade
    && state.simulation._kind === 'global' && state.layoutMode !== 'static';
  if (reusable && (state.pendingReheat || isBigGraph())) {
    const alpha = state.pendingReheat ? 0.1 : 0.3;
    state.pendingReheat = false;
    state.simulation.nodes(state.currentNodes);
    state.simulation.force('link').links(allLinks);
    state.simulation.alpha(alpha).restart();
    return;
  }
  state.pendingReheat = false;
  if (state.simulation) state.simulation.stop();
  const svgEl = svg.node();
  const W = svgEl.clientWidth || window.innerWidth;
  const H = svgEl.clientHeight || window.innerHeight;
  state.simulation = d3.forceSimulation(state.currentNodes)
    .force('link', d3.forceLink(allLinks).id(d => d.id)
      // Folder/file aggregated edges pull weakly and rest farther apart, so folders
      // separate instead of clumping; function-level edges keep full strength.
      .distance(d => isFolderLink(d) ? 120 : (settings.linkDistance ?? 40))
      .strength(d => {
        if (d.isLibraryEdge) { return settings.linkForce * 0.1 * 0.3; }
        return isFolderLink(d) ? settings.linkForce * 0.1 * 0.25 : settings.linkForce * 0.1;
      }))
    .force('charge', d3.forceManyBody().strength(chargeStrength).distanceMax(settings.repelRange ?? Infinity))
    .force('center', d3.forceCenter(W / 2, H / 2).strength(0.001))
    .force('x', d3.forceX(W / 2).strength(settings.centerForce))
    .force('y', d3.forceY(H / 2).strength(settings.centerForce))
    .force('collision', d3.forceCollide(d => nodeRadius(d) + (settings.collidePad ?? 1.5)))
    .velocityDecay(settings.velocityDecay ?? 0.3)
    .alphaDecay(isBigGraph() ? 0.04 : 0.02)
    .on('tick', ticked)
    .on('end', () => { if (typeof perfSettled === 'function') { perfSettled(); } });
  state.simulation._kind = 'global';
  // Static boot (F4) is NOT done here: renderGlobalLayout() runs it after the
  // overlay forces and elements of the render exist (see the end of it).
}

/** Static boot on the global engine: the classic Static toggle assumed a
 *  prior dynamic settle — do a bounded synchronous settle, then freeze
 *  every node where it landed. */
function staticBootFreeze(sim, nodes, maxTicks) {
  sim.stop();
  for (let i = 0; i < maxTicks && sim.alpha() > 0.05; i++) {
    sim.tick();
  }
  collisionOnlyPass(sim, nodes, STATIC_COLLIDE_TICKS);
  nodes.forEach(d => { d.fx = d.x; d.fy = d.y; });
}

/** The bounded settle now runs with the file / drill-down clustering forces and
 *  stops before the collision force has separated the clustered nodes (uxtest,
 *  express Global + Static: overlap up to 0.197 of the nodes). A few ticks of
 *  the simulation's own collision force alone, integrated the way d3's tick()
 *  does (velocity decay; a pinned node stays), separate them: overlap back to
 *  main's, for about 1.0-1.3x main's settle time. */
const STATIC_COLLIDE_TICKS = 40;
function collisionOnlyPass(sim, nodes, ticks) {
  const collide = sim.force && sim.force('collision');
  if (!collide || !ticks) { return; }
  const keep = 1 - sim.velocityDecay();
  nodes.forEach(n => { n.vx = 0; n.vy = 0; });
  for (let i = 0; i < ticks; i++) {
    collide(sim.alpha());
    for (const n of nodes) {
      if (n.fx == null) { n.x += (n.vx *= keep); } else { n.x = n.fx; n.vx = 0; }
      if (n.fy == null) { n.y += (n.vy *= keep); } else { n.y = n.fy; n.vy = 0; }
    }
  }
}

function renderLibraryNodes(libNodeData, visibleSet) {
  return libNodeG.selectAll('use')
    .data(libNodeData, d => d.id)
    .join(
      enter => enter.append('use')
        .attr('href', '#icon-book')
        .attr('x', 0)
        .attr('y', 0)
        .each(function(d) {
          d3.select(this).append('title').text(
            d.isLibCluster
              ? `${d.libraryName} — ${d._count} function${d._count === 1 ? '' : 's'} — click to expand`
              : `${d.libraryName}::${d.name}`
          );
        }),
      update => update,
      exit => exit.remove()
    )
    .attr('width', d => nodeRadius(d) * 2)
    .attr('height', d => nodeRadius(d) * 2)
    .attr('fill', () => getCSSVar('--cograph-node-library'))
    .attr('cursor', 'pointer')
    .style('display', d => visibleSet.has(d.id) ? null : 'none')
    .on('click', (event, d) => {
      event.stopPropagation();
      if (d.isLibCluster) {
        state.expandedLibClusters.add(d.libraryName);
        applyComplexity();
      } else {
        showLibDocPopup(d);
      }
    })
    .on('mouseover', (event, d) => {
      d3.select(event.currentTarget).attr('fill', getCSSVar('--cograph-node-hover'));
      if (typeof fnNameOn === 'function') { fnNameOn(d.id, 'hover', true); }   // F28
      hoverLinksOn(d, null); // library hover recolours + dims, widths stay
    })
    .on('mouseout', (event, d) => {
      if (typeof fnNameOn === 'function') { fnNameOn(d.id, 'hover', false); }
      d3.select(event.currentTarget).attr('fill', getCSSVar('--cograph-node-library'));
      hoverLinksOff();
    });
}

function renderLibraryLabels(libNodeData, visibleSet) {
  return libLabelG.selectAll('text')
    .data(libNodeData, d => d.id)
    .join('text')
    .classed('fn-name', d => !d.isLibCluster)   // F28: library functions too
    .text(d => d.isLibCluster ? d.label : `${d.libraryName}.${d.name}`)
    .attr('font-size', d => `${9 * settings.textSize}px`)
    .attr('text-anchor', 'middle')
    .attr('pointer-events', 'none')
    .style('display', d => visibleSet.has(d.id) ? null : 'none')
    .style('opacity', state.currentZoom >= settings.textFadeThreshold ? 1 : 0);
}

// ── Render ────────────────────────────────────────────────────────────────────
function renderElements(elements, positionHints = new Map()) {
  if (typeof perfMark === 'function') { perfMark('render:start'); }
  if (typeof invalidateCssVars === 'function') { invalidateCssVars(); }
  // W3: culled frames / parked LOD layers go back into the document first —
  // the d3 joins below only see attached elements.
  if (typeof restoreFrameDom === 'function') { restoreFrameDom(); }
  // fb14 D4: lifted lines go home first, or the link joins would miss them.
  if (__hover) { __hover.unlift(); }
  const { allLinks, visibleSet } = prepareRenderData(elements, positionHints);
  // X3: computed once per render; read by the ↗ node cues (xfileGlyph.js), the Shelf slot
  // labels (count) and the hover card (count in words).
  state.xfileCue = (typeof xfileCue === 'function') ? xfileCue(allLinks, linkFileOf()) : null;
  if (typeof resetXfileCues === 'function') { resetXfileCues(visibleSet); }
  if (typeof usesFrames === 'function' && usesFrames()) {
    renderFrameLayout(allLinks, visibleSet);
  } else {
    if (typeof teardownFrames === 'function') { teardownFrames(); }
    renderGlobalLayout(allLinks, visibleSet);
  }
  if (state.gitMode) applyGitColors();
  applySameFileEdges();
  if (typeof applyFnNames === 'function') { applyFnNames(); }
  if (typeof pinnedCardsAfterRender === 'function') { pinnedCardsAfterRender(); }   // P4: drop pins whose node is gone
  if (typeof updateSearchCount === 'function') { updateSearchCount(visibleSet); }
  refreshHoverFocus();
  if (typeof perfMeasure === 'function') { perfMeasure('renderElements', 'render:start'); }
}

// The pre-frames render path, verbatim (single global simulation + overlays).
function renderGlobalLayout(allLinks, visibleSet) {
  // Structural scope (round 3): links with an out-of-scope endpoint leave
  // the DOM and the simulation alike. Dropping them only from the link force
  // left <line> elements with UNRESOLVED string endpoints — NaN writes on
  // every tick (F21). Display filtering (visibleSet) stays separate.
  let drawLinks = allLinks;
  if (typeof buildScope === 'function' && typeof linksInScope === 'function') {
    const sc = buildScope(state);
    if (scopeActive(sc)) {
      drawLinks = linksInScope(allLinks, new Map(state.currentNodes.map(n => [n.id, n])), sc);
    }
  }
  state.svgLinks = renderLinks(drawLinks, visibleSet);
  state.svgNodes = renderNodes(visibleSet);
  if (typeof registerXfileCue === 'function') {
    registerXfileCue('global', nodeG, state.currentNodes, state.xfileCue, () => null, nodeRadius);
  }
  state.svgCloudNodes = renderCloudNodes(visibleSet);
  state.svgLabels = renderLabels(visibleSet);
  const libNodeData = state.currentNodes.filter(n => n.isLibrary);
  state.svgLibNodes = renderLibraryNodes(libNodeData, visibleSet);
  state.svgLibLabels = renderLibraryLabels(libNodeData, visibleSet);
  // The simulation gets the same scoped list (link force must not tug
  // visible nodes toward hidden endpoints either).
  startSimulation(drawLinks);
  if (typeof isDrilldown === 'function' && isDrilldown()) {
    // File (drill-down) mode: boxes around each opened folder's contents.
    // Boxes/circles/forces are the drill-down's structure, not an overlay —
    // state.folderMode only governs the legacy folder-bubble overlay below.
    folderG.selectAll('*').remove();   // drop any stale function-overlay bubbles + their drag handlers
    const boxes = buildDrilldownBoxData();
    state.svgDrilldownBoxes = renderDrilldownBoxes(boxes);
    state.simulation?.force('drilldownCluster', createDrilldownClusterForce(boxes));
    state.simulation?.force('drilldownSeparation', createDrilldownSeparationForce());
    // File circles around the visible function nodes (same look + options as the
    // legacy overlay: filename, fn count, drag, dbl-click & right-click menu).
    const ddNodesByFile = groupByFile(state.currentNodes);
    state.svgFileCircles = renderFileCircles(fileG, ddNodesByFile);
    state.svgFileCircles.each(function() {
      d3.select(this).select('.file-circle-shape')
        .attr('stroke-width', 1.5).attr('stroke-dasharray', '6,3')
        .attr('pointer-events', 'all').attr('cursor', 'grab');
      d3.select(this).select('.file-circle-label')
        .attr('font-size', `${11 * settings.textSize}px`).attr('text-anchor', 'middle')
        .attr('font-weight', '600').attr('pointer-events', 'none');
    });
    state.svgFileCircles.call(createFileDrag()).on('mousemove', onFileHoverMove);
    state.svgFolderBubbles = null;
    state.simulation?.force('fileCluster', createFileClusterForce(ddNodesByFile));
    state.simulation?.force('fileSeparation', createFileSeparationForce(ddNodesByFile));
    state.simulation?.force('folderSeparation', null);
  } else if (state.folderMode) {
    state.svgDrilldownBoxes = null;
    state.simulation?.force('drilldownCluster', null);
    state.simulation?.force('drilldownSeparation', null);
    const nodesByFile    = groupByFile(state.currentNodes);
    const folderTree     = buildFolderTree(nodesByFile);
    computeFolderHues(folderTree);

    state.svgFileCircles   = renderFileCircles(fileG, nodesByFile);
    state.svgFolderBubbles = renderFolderBubbles(folderG, folderTree, nodesByFile);

    // One-time static attrs — colors set each tick via tickFolderOverlay
    state.svgFileCircles.each(function() {
      d3.select(this).select('.file-circle-shape')
        .attr('stroke-width', 1.5)
        .attr('stroke-dasharray', '6,3')
        .attr('pointer-events', 'all')
        .attr('cursor', 'grab');
      d3.select(this).select('.file-circle-label')
        .attr('font-size', `${11 * settings.textSize}px`).attr('text-anchor', 'middle')
        .attr('font-weight', '600').attr('pointer-events', 'none');
    });
    state.svgFolderBubbles.each(function(d) {
      d3.select(this).select('.folder-bubble-shape')
        .attr('stroke-width', 1.5).attr('pointer-events', 'all');
      d3.select(this).select('.folder-bubble-titlebar')
        .attr('pointer-events', 'all').attr('cursor', 'grab');
      d3.select(this).select('.frame-tab-glyph')
        .attr('fill', isLightTheme() ? '#333333' : '#cccccc');
      d3.select(this).select('.frame-tab-counts')
        .attr('fill', isLightTheme() ? '#333333' : '#cccccc');
      d3.select(this).select('.folder-bubble-label')
        .attr('font-size', `${12 * settings.textSize}px`)
        .attr('text-anchor', 'start').attr('font-weight', '600')
        .attr('dominant-baseline', 'central')
        .attr('fill', isLightTheme() ? '#333333' : '#cccccc').attr('pointer-events', 'none');
    });

    state.svgFileCircles.call(createFileDrag()).on('mousemove', onFileHoverMove);
    state.svgFolderBubbles.select('.folder-bubble-titlebar').call(createFolderDrag());
    state.svgFolderBubbles.select('.folder-bubble-shape').call(createFolderResizeDrag());
    state.svgFolderBubbles.on('mousemove', onFolderHoverMove);

    state.simulation.force('fileCluster', createFileClusterForce(nodesByFile));
    state.simulation.force('fileSeparation', createFileSeparationForce(nodesByFile));
    state.simulation.force('folderSeparation', createFolderSeparationForce(folderTree, nodesByFile));
  } else {
    fileG.selectAll('*').remove();
    folderG.selectAll('*').remove();
    state.svgFileCircles   = null;
    state.svgFolderBubbles = null;
    state.svgDrilldownBoxes = null;
    state.simulation?.force('fileCluster', null);
    state.simulation?.force('fileSeparation', null);
    state.simulation?.force('folderSeparation', null);
    state.simulation?.force('drilldownCluster', null);
    state.simulation?.force('drilldownSeparation', null);
  }
  if (state.classMode) {
    const classByKey = groupByClass(state.currentNodes);  // global from class.js
    state.svgClassBubbles = renderClassBubbles(classG, classByKey);

    state.svgClassBubbles.each(function(d) {
      d3.select(this).select('.class-bubble-shape')
        .attr('rx', 8).attr('stroke-width', 1.5).attr('pointer-events', 'all');
      d3.select(this).select('.class-bubble-titlebar')
        .attr('pointer-events', 'all').attr('cursor', 'grab');
      d3.select(this).select('.class-bubble-label')
        .attr('font-size', `${11 * settings.textSize}px`)
        .attr('text-anchor', 'middle').attr('font-weight', '600')
        .attr('fill', '#cccccc').attr('pointer-events', 'none');
    });

    state.svgClassBubbles.select('.class-bubble-titlebar').call(createClassDrag());
    state.svgClassBubbles.select('.class-bubble-shape').call(createClassResizeDrag());

    state.simulation?.force('classCluster', createClassClusterForce(classByKey));
  } else {
    classG.selectAll('*').remove();
    state.svgClassBubbles = null;
    state.simulation?.force('classCluster', null);
  }
  // Static boot (F4), after everything above: the settle must feel the file /
  // folder / drill-down / class clustering forces attached in this function,
  // and the one paint of a static simulation (it never ticks again) must reach
  // the overlay elements created here. Inside startSimulation() it ran before
  // both: files spread over the whole graph and the drill-down boxes stayed
  // 0×0, so folders could be neither seen nor dragged.
  if (state.layoutMode === 'static') {
    staticBootFreeze(state.simulation, state.currentNodes, isBigGraph() ? 60 : 150);
    ticked();
    // Fit AFTER the frozen positions exist (F4): the async auto-fit in
    // tickedNow can run against a pre-settle bbox, and a static simulation
    // never ticks again to correct it.
    state.hasFitted = true;
    if (!state.userZoomed) { fitToView(); }
  }
}
