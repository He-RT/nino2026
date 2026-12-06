import {
  ENSO_MONTHS,
  MONTH_START_INDICES,
  formatAxisTick,
  formatIsoDateZh,
  formatSeasonLabel,
  formatSignedTemp,
} from './formatters.js';

export const EXPORT_WIDTH = 1080;
export const EXPORT_HEIGHT = 980;

export const FEATURED_ORDER = ['1982-83', '1997-98', '2015-16', '2023-24'];
const FEATURED_DRAW_ORDER = [...FEATURED_ORDER].reverse();

export const COLORS = {
  paper: '#F6F3EC',
  inkPrimary: '#1C1B18',
  inkSecondary: '#5C574E',
  footnote: '#625D54',
  grid: '#E3DDD1',
  zeroLine: '#7A756B',
  current: '#A62C2B',
  '1982-83': '#3B6B8C',
  '1997-98': '#B07D2B',
  '2015-16': '#5E7344',
  '2023-24': '#6D4C7D',
  extra: '#2A7B76',
  others: '#9B948A',
};

const FONT_SERIF = '"Noto Serif SC", "Songti SC", "STSong", "Noto Serif CJK SC", Georgia, serif';
const FONT_SANS = '"Noto Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';

// Fixed poster layout used for PNG export (unchanged from the original design).
export const EXPORT_LAYOUT = {
  width: EXPORT_WIDTH,
  height: EXPORT_HEIGHT,
  plot: { left: 108, right: 1020, top: 138, bottom: 842 },
  title: { font: `700 38px ${FONT_SERIF}`, x: 68, y: 76 },
  tickFont: `400 17px ${FONT_SANS}`,
  tickGap: 14,
  unit: { mode: 'side', offset: 48 },
  monthFont: `400 16.5px ${FONT_SANS}`,
  monthGap: 14,
  monthStep: 1,
  widths: { others: 0.9, extra: 2.2, featured: 1.9, current: 3.15 },
  othersAlpha: 0.34,
  dot: { outer: 6.5, inner: 4.6 },
  callout: {
    big: `700 25px ${FONT_SANS}`,
    small: `600 15px ${FONT_SANS}`,
    gap: 18,
    lineH: 25,
    flipMargin: 210,
    clampTop: 30,
    clampBottom: 42,
    shortDate: false,
  },
  legend: { font: `400 16px ${FONT_SANS}`, dx: 16, dy: 10, rowH: 25, w: 132 },
  footnote: { font: `400 15.5px ${FONT_SANS}`, x: 68, y: 928 },
  hover: { outer: 5.2, inner: 3.4 },
  hitRadius: 14,
};

// Layout drawn at the canvas's real CSS size so text stays legible on phones.
export function screenLayout(width, height) {
  const compact = width < 560;
  const plot = {
    left: compact ? 34 : 46,
    right: width - (compact ? 10 : 18),
    top: compact ? 24 : 28,
    bottom: height - (compact ? 26 : 32),
  };
  const slot = (plot.right - plot.left) / 12;
  return {
    width,
    height,
    compact,
    plot,
    title: null,
    tickFont: `400 ${compact ? 11 : 12.5}px ${FONT_SANS}`,
    tickGap: compact ? 6 : 9,
    unit: { mode: 'top' },
    monthFont: `400 ${compact ? 11 : 12.5}px ${FONT_SANS}`,
    monthGap: compact ? 8 : 10,
    monthStep: slot < 34 ? 2 : 1,
    widths: compact
      ? { others: 0.7, extra: 1.8, featured: 1.4, current: 2.4 }
      : { others: 0.8, extra: 2, featured: 1.6, current: 2.7 },
    othersAlpha: 0.3,
    dot: { outer: 5, inner: 3.6 },
    callout: {
      big: `700 ${compact ? 14 : 18}px ${FONT_SANS}`,
      small: `600 ${compact ? 10.5 : 12}px ${FONT_SANS}`,
      gap: compact ? 8 : 12,
      lineH: compact ? 15 : 19,
      flipMargin: compact ? 84 : 130,
      clampTop: 12,
      clampBottom: 26,
      shortDate: true,
    },
    legend: null,
    footnote: null,
    hover: { outer: 4.8, inner: 3.2 },
    hitRadius: compact ? 10 : 8,
  };
}

export function computeYBounds(region, meta, options) {
  let yMin = region.defaultYMin;
  let yMax = region.defaultYMax;
  const visibleSeasons = getVisibleSeasonKeys(meta, options);

  for (const season of visibleSeasons) {
    const arr = region.series[season];
    if (!arr) continue;
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i];
      if (v === null || v === undefined) continue;
      if (v > yMax - 0.15) yMax = Math.ceil(v + 0.15);
      if (v < yMin + 0.15) yMin = Math.floor(v - 0.15);
    }
  }
  return { yMin, yMax };
}

export function getVisibleSeasonKeys(meta, options) {
  const keys = [];
  if (options.showOthers) {
    for (const s of meta.seasons) {
      if (s !== meta.currentSeason && !meta.featuredSeasons.includes(s) && s !== options.extraSeason) {
        keys.push(s);
      }
    }
  }
  if (options.extraSeason && options.extraSeason !== 'none' && options.extraSeason !== meta.currentSeason) {
    keys.push(options.extraSeason);
  }
  for (const fs of FEATURED_DRAW_ORDER) {
    if (options.visibleFeatured[fs]) keys.push(fs);
  }
  keys.push(meta.currentSeason);
  return keys;
}

export function xForDayIndex(dayIndex, plot) {
  return plot.left + (dayIndex / 365) * (plot.right - plot.left);
}

export function dayIndexForX(x, plot) {
  const ratio = (x - plot.left) / (plot.right - plot.left);
  return Math.max(0, Math.min(364, Math.round(ratio * 365)));
}

export function yForValue(val, yMin, yMax, plot) {
  const ratio = (val - yMin) / (yMax - yMin);
  return plot.bottom - ratio * (plot.bottom - plot.top);
}

function strokeSeries(ctx, arr, yMin, yMax, { color, width, alpha = 1, plot }) {
  if (!arr) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.globalAlpha = alpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();

  let inSegment = false;
  for (let i = 0; i < arr.length; i++) {
    const val = arr[i];
    if (val === null || val === undefined) {
      inSegment = false;
      continue;
    }
    const px = xForDayIndex(i, plot);
    const py = yForValue(val, yMin, yMax, plot);
    if (!inSegment) {
      ctx.moveTo(px, py);
      inSegment = true;
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.stroke();
  ctx.restore();
}

export function renderEnsoChart(ctx, layout, pixelRatio, { region, meta, options, hoverDayIndex = null }) {
  const L = layout;
  const P = L.plot;
  const xOf = (i) => xForDayIndex(i, P);
  const yOf = (v) => yForValue(v, yMin, yMax, P);

  ctx.save();
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

  // 1. Cream paper background
  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(0, 0, L.width, L.height);

  const { yMin, yMax } = computeYBounds(region, meta, options);

  // 2. Title (export only; on screen the card header carries it)
  if (L.title) {
    ctx.fillStyle = COLORS.inkPrimary;
    ctx.font = L.title.font;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(region.title, L.title.x, L.title.y);
  }

  // 3. Horizontal gridlines & y-axis ticks
  ctx.font = L.tickFont;
  ctx.textBaseline = 'middle';
  for (let tick = yMin; tick <= yMax; tick++) {
    const py = Math.round(yOf(tick)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(P.left, py);
    ctx.lineTo(P.right, py);
    if (tick === 0) {
      ctx.strokeStyle = COLORS.zeroLine;
      ctx.lineWidth = 1.4;
    } else {
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
    }
    ctx.stroke();

    ctx.fillStyle = COLORS.inkSecondary;
    ctx.textAlign = 'right';
    ctx.fillText(formatAxisTick(tick), P.left - L.tickGap, py);
  }

  // Unit label (°C)
  ctx.fillStyle = COLORS.inkSecondary;
  ctx.font = L.tickFont;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  if (L.unit.mode === 'side') {
    const unitYVal = Math.max(yMin + 1, Math.min(yMax - 1, region.unitYVal ?? 1));
    ctx.fillText('°C', P.left - L.unit.offset, yOf(unitYVal));
  } else {
    ctx.fillText('°C', P.left - L.tickGap, P.top - 16);
  }

  // 4. X-axis month labels
  ctx.font = L.monthFont;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let i = 0; i < ENSO_MONTHS.length; i++) {
    const px = xOf(MONTH_START_INDICES[i]);
    if (L.monthStep > 1) {
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.round(px) + 0.5, P.bottom);
      ctx.lineTo(Math.round(px) + 0.5, P.bottom + 4);
      ctx.stroke();
      if (i % L.monthStep !== 0) continue;
    }
    ctx.fillStyle = COLORS.inkSecondary;
    ctx.fillText(ENSO_MONTHS[i], px, P.bottom + L.monthGap);
  }

  const hasExtra =
    options.extraSeason &&
    options.extraSeason !== 'none' &&
    options.extraSeason !== meta.currentSeason &&
    !meta.featuredSeasons.includes(options.extraSeason);

  // 5. Series curves (z-order: others -> extra -> featured -> current)
  if (options.showOthers) {
    for (const season of meta.seasons) {
      if (
        season === meta.currentSeason ||
        meta.featuredSeasons.includes(season) ||
        season === options.extraSeason
      ) {
        continue;
      }
      strokeSeries(ctx, region.series[season], yMin, yMax, {
        color: COLORS.others,
        width: L.widths.others,
        alpha: L.othersAlpha,
        plot: P,
      });
    }
  }

  if (hasExtra) {
    strokeSeries(ctx, region.series[options.extraSeason], yMin, yMax, {
      color: COLORS.extra,
      width: L.widths.extra,
      alpha: 0.95,
      plot: P,
    });
  }

  for (const fs of FEATURED_DRAW_ORDER) {
    if (options.visibleFeatured[fs]) {
      strokeSeries(ctx, region.series[fs], yMin, yMax, {
        color: COLORS[fs],
        width: L.widths.featured,
        alpha: 0.96,
        plot: P,
      });
    }
  }

  const curArr = region.series[meta.currentSeason];
  strokeSeries(ctx, curArr, yMin, yMax, {
    color: COLORS.current,
    width: L.widths.current,
    alpha: 1,
    plot: P,
  });

  // 6. Current-season terminal marker & callout
  const latestIdx = region.latest.dayIndex;
  const latestPlotVal = curArr?.[latestIdx] ?? region.latest.anomaly;
  if (latestPlotVal !== null && latestPlotVal !== undefined) {
    const C = L.callout;
    const dotX = xOf(latestIdx);
    const dotY = yOf(latestPlotVal);

    ctx.save();
    ctx.fillStyle = COLORS.paper;
    ctx.beginPath();
    ctx.arc(dotX, dotY, L.dot.outer, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = COLORS.current;
    ctx.beginPath();
    ctx.arc(dotX, dotY, L.dot.inner, 0, Math.PI * 2);
    ctx.fill();

    const placeRight = dotX < P.right - C.flipMargin;
    const textX = placeRight ? dotX + C.gap : dotX - C.gap;
    const clampedY = Math.max(P.top + C.clampTop, Math.min(P.bottom - C.clampBottom, dotY - 4));
    const dateLabel = C.shortDate
      ? `${Number(region.latest.date.slice(5, 7))}月${Number(region.latest.date.slice(8, 10))}日`
      : formatIsoDateZh(region.latest.date);

    ctx.textAlign = placeRight ? 'left' : 'right';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(246, 243, 236, 0.9)';
    ctx.lineWidth = 4;
    ctx.fillStyle = COLORS.current;
    ctx.font = C.big;
    const valueLabel = formatSignedTemp(region.latest.anomaly, 2);
    if (C.shortDate) ctx.strokeText(valueLabel, textX, clampedY);
    ctx.fillText(valueLabel, textX, clampedY);

    ctx.font = C.small;
    if (C.shortDate) ctx.strokeText(dateLabel, textX, clampedY + C.lineH);
    ctx.fillText(dateLabel, textX, clampedY + C.lineH);
    ctx.restore();
  }

  // 7. In-plot legend (export only; on screen the toggle pills are the legend)
  if (L.legend) {
    const G = L.legend;
    const legendItems = [
      { label: formatSeasonLabel(meta.currentSeason), color: COLORS.current, width: 3.1, alpha: 1 },
    ];
    for (const fs of FEATURED_ORDER) {
      if (options.visibleFeatured[fs]) {
        legendItems.push({ label: formatSeasonLabel(fs), color: COLORS[fs], width: 1.9, alpha: 1 });
      }
    }
    if (hasExtra) {
      legendItems.push({
        label: formatSeasonLabel(options.extraSeason),
        color: COLORS.extra,
        width: 2.2,
        alpha: 1,
      });
    }
    if (options.showOthers) {
      legendItems.push({ label: '其他年份', color: COLORS.others, width: 1.0, alpha: 0.72 });
    }

    const legX = P.left + G.dx;
    const legY = P.top + G.dy;
    const legH = legendItems.length * G.rowH + 14;

    ctx.save();
    ctx.fillStyle = 'rgba(246, 243, 236, 0.86)';
    ctx.fillRect(legX, legY, G.w, legH);

    ctx.font = G.font;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < legendItems.length; i++) {
      const item = legendItems[i];
      const cy = legY + 18 + i * G.rowH;

      ctx.save();
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.width;
      ctx.globalAlpha = item.alpha;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(legX + 10, cy);
      ctx.lineTo(legX + 38, cy);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = COLORS.inkPrimary;
      ctx.fillText(item.label, legX + 48, cy + 0.5);
    }
    ctx.restore();
  }

  // 8. Footnote (export only)
  if (L.footnote) {
    ctx.fillStyle = COLORS.footnote;
    ctx.font = L.footnote.font;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(
      `1981 年 9 月起，NOAA OISST v2.1，1991–2020 年同期均值，${region.boundsLabel}`,
      L.footnote.x,
      L.footnote.y
    );
  }

  // 9. Interactive crosshair (never drawn in PNG export)
  if (hoverDayIndex !== null) {
    const hx = xOf(hoverDayIndex);
    ctx.save();
    ctx.strokeStyle = 'rgba(28, 27, 24, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(hx, P.top);
    ctx.lineTo(hx, P.bottom);
    ctx.stroke();
    ctx.setLineDash([]);

    const markerKeys = [
      ...(hasExtra ? [{ key: options.extraSeason, color: COLORS.extra }] : []),
      ...FEATURED_DRAW_ORDER
        .filter((fs) => options.visibleFeatured[fs])
        .map((fs) => ({ key: fs, color: COLORS[fs] })),
      { key: meta.currentSeason, color: COLORS.current },
    ];

    for (const m of markerKeys) {
      const val = region.series[m.key]?.[hoverDayIndex];
      if (val === null || val === undefined) continue;
      const my = yOf(val);
      ctx.fillStyle = COLORS.paper;
      ctx.beginPath();
      ctx.arc(hx, my, L.hover.outer, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(hx, my, L.hover.inner, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

export function findNearestOtherSeason(x, y, layout, region, meta, options) {
  if (!options.showOthers) return null;
  const P = layout.plot;
  if (x < P.left || x > P.right || y < P.top || y > P.bottom) {
    return null;
  }

  const dayIdx = dayIndexForX(x, P);
  const { yMin, yMax } = computeYBounds(region, meta, options);
  let bestSeason = null;
  let bestDist = layout.hitRadius;

  for (const season of meta.seasons) {
    if (season === meta.currentSeason || meta.featuredSeasons.includes(season)) continue;
    const val = region.series[season]?.[dayIdx];
    if (val === null || val === undefined) continue;
    const py = yForValue(val, yMin, yMax, P);
    const dist = Math.abs(py - logicalY);
    if (dist < bestDist) {
      bestDist = dist;
      bestSeason = season;
    }
  }
  return bestSeason;
}

export async function exportChartPng(data, regionKey, options) {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }
  const region = data.regions[regionKey];
  const scale = 2;
  const offscreen = document.createElement('canvas');
  offscreen.width = EXPORT_WIDTH * scale;
  offscreen.height = EXPORT_HEIGHT * scale;
  const ctx = offscreen.getContext('2d');
  renderEnsoChart(ctx, EXPORT_LAYOUT, scale, {
    region,
    meta: data.meta,
    options,
    hoverDayIndex: null,
  });

  const blob = await new Promise((resolve) => offscreen.toBlob(resolve, 'image/png'));
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${regionKey}-${region.latest.date}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
