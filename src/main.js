import {
  COLORS,
  FEATURED_ORDER,
  dayIndexForX,
  exportChartPng,
  findNearestOtherSeason,
  renderEnsoChart,
  screenLayout,
} from './lib/chartRenderer.js';
import {
  dayIndexToIsoDate,
  dayIndexToMonthDay,
  dayIndexToSeasonDateLabel,
  formatIsoDateZh,
  formatSeasonLabel,
  formatSignedTemp,
  formatStatusZh,
} from './lib/formatters.js';

const REGION_ORDER = ['nino3', 'nino12', 'nino34'];
const STALE_AFTER_DAYS = 4;

const state = {
  data: null,
  selectedRegion: 'nino3',
  hoverDayIndex: null,
  activeRegion: null,
  options: {
    visibleFeatured: {
      '1982-83': true,
      '1997-98': true,
      '2015-16': true,
      '2023-24': true,
    },
    showOthers: true,
    extraSeason: 'none',
  },
};

const canvases = {};
const readouts = {};
const layouts = {};
const tabs = {};
const panels = {};
let liveAnnouncer = null;
let lastPointerType = 'mouse';

function announce(msg) {
  if (!liveAnnouncer) return;
  liveAnnouncer.textContent = '';
  requestAnimationFrame(() => {
    liveAnnouncer.textContent = msg;
  });
}

function hasExtraSeason() {
  const { meta } = state.data;
  const extra = state.options.extraSeason;
  return extra !== 'none' && extra !== meta.currentSeason && !meta.featuredSeasons.includes(extra);
}

function populateControls(data) {
  const select = document.getElementById('extra-season-select');
  const seasonsDesc = [...data.meta.seasons]
    .filter((s) => s !== data.meta.currentSeason && !data.meta.featuredSeasons.includes(s))
    .reverse();

  for (const s of seasonsDesc) {
    const opt = document.createElement('option');
    opt.value = s;
    opt.textContent = formatSeasonLabel(s);
    select.appendChild(opt);
  }

  document.getElementById('legend-current-label').textContent = `${formatSeasonLabel(data.meta.currentSeason)}（本季）`;
}

function daysSince(isoDate) {
  const then = Date.parse(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(then)) return 0;
  return Math.floor((Date.now() - then) / 86_400_000);
}

function makeChip(text, { strong = null, tone = '' } = {}) {
  const chip = document.createElement('span');
  chip.className = tone ? `stat-chip ${tone}` : 'stat-chip';
  if (strong !== null) {
    const b = document.createElement('strong');
    b.textContent = strong;
    chip.append(text, b);
  } else {
    chip.textContent = text;
  }
  return chip;
}

function updateMetadataAndSummary(data) {
  const { meta, regions } = data;
  const freshness = document.getElementById('freshness-meta');
  freshness.textContent = '';
  const lag = daysSince(meta.latestDate);
  const dateEl = document.createElement('span');
  dateEl.className = 'freshness-date';
  dateEl.textContent = `数据截至 ${formatIsoDateZh(meta.latestDate)}`;
  const statusEl = document.createElement('span');
  statusEl.className = meta.latestStatus === 'final' ? 'status-tag is-final' : 'status-tag';
  statusEl.textContent = formatStatusZh(meta.latestStatus);
  const srcEl = document.createElement('span');
  srcEl.className = 'freshness-src';
  srcEl.textContent = 'NOAA OISST v2.1 · 1991–2020 基线 · 每日自动更新';
  freshness.append(dateEl, statusEl, srcEl);
  if (lag > STALE_AFTER_DAYS) {
    const warn = document.createElement('span');
    warn.className = 'status-tag is-stale';
    warn.textContent = `已 ${lag} 天未更新`;
    freshness.insertBefore(warn, srcEl);
  }

  const tbody = document.getElementById('summary-table-body');
  tbody.innerHTML = '';
  const headers = [...document.querySelectorAll('thead th')].map((th) => th.textContent.trim());

  for (const key of REGION_ORDER) {
    const region = regions[key];
    const lt = region.latest;

    document.getElementById(`tab-val-${key}`).textContent = formatSignedTemp(lt.anomaly, 2);
    document.getElementById(`bounds-${key}`).textContent = region.boundsLabel;

    const statRow = document.getElementById(`stat-${key}`);
    statRow.textContent = '';
    statRow.append(
      makeChip(`${lt.date.slice(5).replace('-', '/')} `, { strong: formatSignedTemp(lt.anomaly, 2), tone: 'is-key' }),
      makeChip(lt.prevDayDelta === 0 ? '较前日持平' : `较前日 ${formatSignedTemp(lt.prevDayDelta, 2)}`),
      makeChip(`同期第 ${lt.rank} / ${lt.totalYears}`)
    );

    const figcap = document.getElementById(`figcaption-${key}`);
    figcap.textContent = `${region.title}，范围 ${region.boundsLabel}。${formatIsoDateZh(lt.date)} 最新海温距平为 ${formatSignedTemp(lt.anomaly, 2)}（海表温度 ${lt.sst.toFixed(2)} °C，${formatStatusZh(lt.status)}），在 1981 年以来同日观测中排名第 ${lt.rank} 位（共 ${lt.totalYears} 年）。`;

    canvases[key].setAttribute(
      'aria-label',
      `${region.title}：${formatIsoDateZh(lt.date)} 最新值 ${formatSignedTemp(lt.anomaly, 2)}，使用左右方向键可逐日浏览。`
    );

    const tr = document.createElement('tr');
    const peak = (s) => {
      const p = region.featuredPeaks[s];
      return p ? `${formatSignedTemp(p.anomaly, 2)} (${p.date.slice(0, 7)})` : '—';
    };
    const cells = [
      { tag: 'th', scope: 'row', text: region.shortName },
      { tag: 'td', text: region.boundsLabel },
      { tag: 'td', text: formatSignedTemp(lt.anomaly, 2), cls: 'is-key' },
      { tag: 'td', text: `${lt.date} (${formatStatusZh(lt.status)})` },
      { tag: 'td', text: `第 ${lt.rank} / ${lt.totalYears} 年` },
      ...FEATURED_ORDER.map((s) => ({ tag: 'td', text: peak(s) })),
    ];

    cells.forEach((c, i) => {
      const el = document.createElement(c.tag);
      if (c.scope) el.scope = c.scope;
      if (c.cls) el.className = c.cls;
      el.dataset.label = headers[i] ?? '';
      el.textContent = c.text;
      tr.appendChild(el);
    });
    tbody.appendChild(tr);
  }
}

function sizeAndDrawCanvas(regionKey) {
  if (!state.data) return;
  const canvas = canvases[regionKey];
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const layout = screenLayout(rect.width, rect.height);
  layouts[regionKey] = layout;
  const ctx = canvas.getContext('2d');
  const activeDay = state.activeRegion === regionKey ? state.hoverDayIndex : null;

  renderEnsoChart(ctx, layout, dpr, {
    region: state.data.regions[regionKey],
    meta: state.data.meta,
    options: state.options,
    hoverDayIndex: activeDay,
  });
}

function renderAllCharts() {
  sizeAndDrawCanvas(state.selectedRegion);
  updateReadout();
}

function readoutRows(region, meta, dayIdx) {
  const rows = [
    {
      label: formatSeasonLabel(meta.currentSeason),
      val: region.series[meta.currentSeason]?.[dayIdx],
      color: COLORS.current,
      isCurrent: true,
    },
  ];
  if (hasExtraSeason()) {
    rows.push({
      label: formatSeasonLabel(state.options.extraSeason),
      val: region.series[state.options.extraSeason]?.[dayIdx],
      color: COLORS.extra,
    });
  }
  for (const fs of FEATURED_ORDER) {
    if (state.options.visibleFeatured[fs]) {
      rows.push({ label: formatSeasonLabel(fs), val: region.series[fs]?.[dayIdx], color: COLORS[fs] });
    }
  }
  return rows;
}

// Fixed readout above the chart: shows the hovered/scrubbed day, or the latest day by default.
function updateReadout() {
  if (!state.data) return;
  const key = state.selectedRegion;
  const { meta, regions } = state.data;
  const region = regions[key];
  const el = readouts[key];
  const isHover = state.activeRegion === key && state.hoverDayIndex !== null;
  const dayIdx = isHover ? state.hoverDayIndex : region.latest.dayIndex;

  const curVal = region.series[meta.currentSeason]?.[dayIdx];
  const curStatus = meta.currentSeasonStatus?.[dayIdx];

  el.textContent = '';
  el.classList.toggle('is-hover', isHover);

  const head = document.createElement('div');
  head.className = 'readout-head';
  const date = document.createElement('span');
  date.className = 'readout-date';
  date.textContent =
    curVal !== null && curVal !== undefined
      ? dayIndexToSeasonDateLabel(meta.currentSeason, dayIdx)
      : dayIndexToMonthDay(dayIdx).label;
  head.appendChild(date);

  const tag = document.createElement('span');
  tag.className = 'readout-tag';
  tag.textContent = isHover ? (curStatus ? formatStatusZh(curStatus) : '同期对比') : '最新';
  head.appendChild(tag);

  if (isHover) {
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'readout-reset';
    reset.textContent = '回到最新';
    reset.addEventListener('click', () => {
      state.hoverDayIndex = null;
      state.activeRegion = null;
      renderAllCharts();
    });
    head.appendChild(reset);
  }
  el.appendChild(head);

  const ul = document.createElement('ul');
  ul.className = 'readout-rows';
  for (const r of readoutRows(region, meta, dayIdx)) {
    const li = document.createElement('li');
    li.className = r.isCurrent ? 'readout-row is-current' : 'readout-row';
    const dot = document.createElement('span');
    dot.className = 'readout-dot';
    dot.style.backgroundColor = r.color;
    const label = document.createElement('span');
    label.className = 'readout-label';
    label.textContent = r.label;
    const val = document.createElement('span');
    val.className = 'readout-val';
    val.textContent = formatSignedTemp(r.val, 2).replace(' °C', '');
    li.append(dot, label, val);
    ul.appendChild(li);
  }
  el.appendChild(ul);
}

function selectRegionTab(regionKey, { moveFocus = false } = {}) {
  if (!REGION_ORDER.includes(regionKey)) return;
  const changed = state.selectedRegion !== regionKey;
  state.selectedRegion = regionKey;
  if (changed) {
    state.hoverDayIndex = null;
    state.activeRegion = null;
  }

  for (const key of REGION_ORDER) {
    const isSelected = key === regionKey;
    tabs[key].setAttribute('aria-selected', String(isSelected));
    tabs[key].toggleAttribute('focusgroupstart', isSelected);
    if (isSelected) {
      panels[key].removeAttribute('hidden');
    } else {
      panels[key].setAttribute('hidden', 'until-found');
    }
  }

  if (moveFocus) {
    tabs[regionKey].focus({ preventScroll: true });
  }

  requestAnimationFrame(() => renderAllCharts());
}

function wireTabs() {
  for (const key of REGION_ORDER) {
    tabs[key].addEventListener('click', () => selectRegionTab(key));

    // Selection follows focus for instant responsive tab navigation
    tabs[key].addEventListener('focus', () => {
      if (state.selectedRegion !== key) selectRegionTab(key);
    });

    // Sync selection when native Find-in-Page reveals a hidden="until-found" panel
    panels[key].addEventListener('beforematch', () => selectRegionTab(key));
  }

  // Fallback arrow-key support if native focusGroup is unavailable before polyfill initializes
  const tablist = document.querySelector('.region-tablist');
  tablist.addEventListener('keydown', (ev) => {
    if (Object.hasOwn(HTMLElement.prototype, 'focusGroup')) return;
    const idx = REGION_ORDER.indexOf(document.activeElement?.dataset?.regionTab);
    if (idx === -1) return;

    let nextIdx = null;
    if (ev.key === 'ArrowRight') nextIdx = (idx + 1) % REGION_ORDER.length;
    else if (ev.key === 'ArrowLeft') nextIdx = (idx - 1 + REGION_ORDER.length) % REGION_ORDER.length;
    else if (ev.key === 'Home') nextIdx = 0;
    else if (ev.key === 'End') nextIdx = REGION_ORDER.length - 1;

    if (nextIdx !== null) {
      ev.preventDefault();
      selectRegionTab(REGION_ORDER[nextIdx], { moveFocus: true });
    }
  });
}

function attachChartInteractions(regionKey) {
  const canvas = canvases[regionKey];

  const toLocal = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const clearHover = () => {
    if (state.activeRegion === regionKey) {
      state.hoverDayIndex = null;
      state.activeRegion = null;
      renderAllCharts();
    }
  };

  const scrubTo = (ev) => {
    const layout = layouts[regionKey];
    if (!state.data || !layout || state.selectedRegion !== regionKey) return;
    const { x } = toLocal(ev.clientX, ev.clientY);
    const P = layout.plot;
    const slack = ev.pointerType === 'mouse' ? 8 : 24;
    if (x < P.left - slack || x > P.right + slack) {
      if (ev.pointerType === 'mouse') clearHover();
      return;
    }
    const next = dayIndexForX(x, P);
    if (state.activeRegion === regionKey && state.hoverDayIndex === next) return;
    state.activeRegion = regionKey;
    state.hoverDayIndex = next;
    renderAllCharts();
  };

  canvas.addEventListener('pointerdown', (ev) => {
    lastPointerType = ev.pointerType;
    scrubTo(ev);
  });

  canvas.addEventListener('pointermove', (ev) => {
    // Touch/pen only scrub while in contact; mouse scrubs on hover.
    if (ev.pointerType !== 'mouse' && ev.buttons === 0) return;
    scrubTo(ev);
  });

  // Mouse hover clears on leave; a touch selection stays until "回到最新" is tapped.
  canvas.addEventListener('pointerleave', (ev) => {
    if (ev.pointerType === 'mouse') clearHover();
  });

  canvas.addEventListener('click', (ev) => {
    // Locking a grey curve needs mouse precision; on touch a tap just reads the day.
    if (lastPointerType !== 'mouse') return;
    const layout = layouts[regionKey];
    if (!state.data || !layout || state.selectedRegion !== regionKey) return;
    const { x, y } = toLocal(ev.clientX, ev.clientY);
    const hit = findNearestOtherSeason(x, y, layout, state.data.regions[regionKey], state.data.meta, state.options);
    if (hit) {
      const next = state.options.extraSeason === hit ? 'none' : hit;
      state.options.extraSeason = next;
      document.getElementById('extra-season-select').value = next;
      renderAllCharts();
      announce(next === 'none' ? `已取消叠加 ${formatSeasonLabel(hit)}` : `已叠加对比 ${formatSeasonLabel(next)} 曲线`);
    }
  });

  canvas.addEventListener('keydown', (ev) => {
    if (!state.data || state.selectedRegion !== regionKey) return;
    const latestIdx = state.data.regions[regionKey].latest.dayIndex;
    const step = ev.shiftKey ? 7 : 1;
    const cur = state.hoverDayIndex ?? latestIdx;
    let next = null;

    if (ev.key === 'ArrowLeft') next = Math.max(0, cur - step);
    else if (ev.key === 'ArrowRight') next = Math.min(364, cur + step);
    else if (ev.key === 'Home') next = 0;
    else if (ev.key === 'End') next = latestIdx;
    else if (ev.key === 'Escape') {
      state.hoverDayIndex = null;
      state.activeRegion = null;
      renderAllCharts();
      return;
    }

    if (next !== null) {
      ev.preventDefault();
      state.activeRegion = regionKey;
      state.hoverDayIndex = next;
      renderAllCharts();
    }
  });
}

function wireControls() {
  document.querySelectorAll('.pill-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.toggle;
      const next = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(next));
      if (key === 'others') {
        state.options.showOthers = next;
      } else {
        state.options.visibleFeatured[key] = next;
      }
      renderAllCharts();
    });
  });

  const select = document.getElementById('extra-season-select');
  select.addEventListener('change', (ev) => {
    state.options.extraSeason = ev.target.value;
    select.closest('.select-group').classList.toggle('is-active', ev.target.value !== 'none');
    renderAllCharts();
    announce(ev.target.value === 'none' ? '已关闭额外历史年份叠加' : `已叠加对比 ${formatSeasonLabel(ev.target.value)}`);
  });

  document.querySelectorAll('[data-export]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!state.data) return;
      const key = btn.dataset.export;
      btn.disabled = true;
      try {
        await exportChartPng(state.data, key, state.options);
        announce(`已导出 ${state.data.regions[key].title} 高清 PNG`);
      } finally {
        btn.disabled = false;
      }
    });
  });

  document.getElementById('export-all-btn').addEventListener('click', async (ev) => {
    if (!state.data) return;
    const btn = ev.currentTarget;
    btn.disabled = true;
    try {
      for (const key of REGION_ORDER) {
        await exportChartPng(state.data, key, state.options);
      }
      announce('已导出全部三张高清 PNG 图表');
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('download-csv-btn').addEventListener('click', () => {
    if (!state.data) return;
    const { meta, regions } = state.data;
    const lines = ['date,season,nino3_anom,nino12_anom,nino34_anom'];
    for (const season of meta.seasons) {
      const len = regions.nino3.series[season]?.length ?? 0;
      for (let i = 0; i < len; i++) {
        const v3 = regions.nino3.series[season][i];
        const v12 = regions.nino12.series[season][i];
        const v34 = regions.nino34.series[season][i];
        if (v3 === null && v12 === null && v34 === null) continue;
        const iso = dayIndexToIsoDate(season, i);
        lines.push(`${iso},${season},${v3 ?? ''},${v12 ?? ''},${v34 ?? ''}`);
      }
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `enso-daily-anomaly-${meta.latestDate}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce('已导出逐日距平 CSV 数据');
  });
}

async function init() {
  liveAnnouncer = document.getElementById('live-announcer');

  if (!Object.hasOwn(HTMLElement.prototype, 'focusGroup')) {
    import('@microsoft/focusgroup-polyfill')
      .then(({ polyfill }) => polyfill())
      .catch(() => {});
  }

  if (window.matchMedia('(hover: none)').matches) {
    document.getElementById('chart-hint').textContent = '在图上左右拖动手指，可在上方读出每天各年份的数值。';
  }

  for (const key of REGION_ORDER) {
    canvases[key] = document.getElementById(`canvas-${key}`);
    readouts[key] = document.getElementById(`readout-${key}`);
    tabs[key] = document.getElementById(`tab-${key}`);
    panels[key] = document.getElementById(`panel-${key}`);
    attachChartInteractions(key);
  }
  wireTabs();
  wireControls();

  const resizeObserver = new ResizeObserver(() => renderAllCharts());
  for (const key of REGION_ORDER) {
    resizeObserver.observe(canvases[key]);
  }

  try {
    const resp = await fetch('./data/enso-daily.json', { cache: 'no-cache' });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const data = await resp.json();
    state.data = data;

    populateControls(data);
    updateMetadataAndSummary(data);

    document.getElementById('export-all-btn').disabled = false;
    document.getElementById('download-csv-btn').disabled = false;
    document.querySelectorAll('[data-export]').forEach((b) => {
      b.disabled = false;
    });
    document.body.classList.add('is-loaded');

    if (document.fonts?.ready) {
      document.fonts.ready.then(() => renderAllCharts());
    }
    renderAllCharts();
  } catch (err) {
    const banner = document.getElementById('load-error');
    banner.textContent = `无法读取图表数据（${err.message}）。请稍后刷新重试。`;
    banner.hidden = false;
    document.getElementById('freshness-meta').textContent = '数据载入失败';
  }
}

init();
