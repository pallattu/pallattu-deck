import { sanitizeFlowColor } from './shapes.js';
import type { FlowPoint, FlowRect, FlowTimingDiagram } from './types.js';
import type { FlowTheme } from './ui-types.js';

export interface TimingTickLayout {
  value: number;
  x: number;
  label: string;
}

export interface TimingStateRowLayout {
  state: string;
  y: number;
}

export interface TimingPointMarker {
  x: number;
  y: number;
  time: number;
  state: string;
  note?: string;
}

export interface TimingLifelineLayout {
  id: string;
  label: string;
  color: string;
  bandRect: FlowRect;
  labelX: number;
  labelY: number;
  stateRows: TimingStateRowLayout[];
  waveformPath: string;
  points: FlowPoint[];
  markers: TimingPointMarker[];
}

export interface TimingConstraintLayout {
  id: string;
  lifelineId: string;
  x1: number;
  x2: number;
  y: number;
  label: string;
  labelX: number;
  labelY: number;
}

export interface TimingMessageLayout {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label?: string;
  labelX: number;
  labelY: number;
}

export interface TimingDiagramLayout {
  title?: string;
  titleY?: number;
  unit?: string;
  minTime: number;
  maxTime: number;
  plotRect: FlowRect;
  axisY: number;
  ticks: TimingTickLayout[];
  lifelines: TimingLifelineLayout[];
  constraints: TimingConstraintLayout[];
  messages: TimingMessageLayout[];
  bounds: FlowRect;
}

export interface BuildTimingSvgOptions {
  theme?: FlowTheme;
  padding?: number;
  title?: string;
  idPrefix?: string;
}

const TIMING_PALETTE = ['#2563eb', '#0d9488', '#7c3aed', '#d97706', '#0284c7'];

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildNiceTicks(minTime: number, maxTime: number): number[] {
  const span = Math.max(1e-6, maxTime - minTime);
  const rawStep = span / 6;
  const pow10 = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / pow10;
  const niceFactor = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  const step = niceFactor * pow10;

  const ticks: number[] = [minTime];
  const firstTick = Math.ceil(minTime / step) * step;
  for (let t = firstTick; t < maxTime; t += step) {
    const rounded = Number(t.toFixed(6));
    if (rounded > minTime && rounded < maxTime) {
      ticks.push(rounded);
    }
  }
  if (ticks[ticks.length - 1] !== maxTime) {
    ticks.push(maxTime);
  }
  return ticks;
}

export function layoutTimingDiagram(timing: FlowTimingDiagram): TimingDiagramLayout {
  const times: number[] = [];
  for (const lf of timing.lifelines) {
    for (const ch of lf.changes) {
      if (Number.isFinite(ch.time)) times.push(ch.time);
    }
  }
  for (const c of timing.constraints ?? []) {
    if (Number.isFinite(c.startTime)) times.push(c.startTime);
    if (Number.isFinite(c.endTime)) times.push(c.endTime);
  }
  for (const m of timing.messages ?? []) {
    if (Number.isFinite(m.fromTime)) times.push(m.fromTime);
    if (Number.isFinite(m.toTime)) times.push(m.toTime);
  }

  const minTime = timing.minTime ?? (times.length > 0 ? Math.min(0, ...times) : 0);
  const candidateMax = timing.maxTime ?? (times.length > 0 ? Math.max(...times) : 100);
  const maxTime = candidateMax > minTime ? candidateMax : minTime + 10;

  const plotLeft = 208;
  const plotWidth = 600;
  const titleOffset = timing.title ? 36 : 0;
  const topOrigin = 24 + titleOffset;
  const rowHeight = 28;
  const bandHeadSpace = 26;
  const bandTailSpace = 14;
  const bandGap = 14;

  const xOf = (t: number): number => {
    const ratio = (t - minTime) / Math.max(1e-6, maxTime - minTime);
    return Math.round((plotLeft + Math.max(0, Math.min(1, ratio)) * plotWidth) * 10) / 10;
  };

  let curY = topOrigin;
  const lifelinesLayout: TimingLifelineLayout[] = [];
  const stateYByLifeline = new Map<string, Map<string, number>>();
  const bandTopByLifeline = new Map<string, number>();
  const sortedChangesByLifeline = new Map<string, typeof timing.lifelines[number]['changes']>();

  timing.lifelines.forEach((lf, idx) => {
    const color = sanitizeFlowColor(lf.color) ?? TIMING_PALETTE[idx % TIMING_PALETTE.length]!;
    const stateCount = Math.max(1, lf.states.length);
    const bandHeight = bandHeadSpace + stateCount * rowHeight + bandTailSpace;
    const bandRect: FlowRect = {
      x: 24,
      y: curY,
      width: plotLeft - 24 + plotWidth + 24,
      height: bandHeight,
    };

    const stateMap = new Map<string, number>();
    const stateRows: TimingStateRowLayout[] = [];
    for (let s = stateCount - 1; s >= 0; s--) {
      const stateName = lf.states[s] ?? 'State';
      const sy = curY + bandHeadSpace + (stateCount - 1 - s) * rowHeight + rowHeight / 2;
      stateMap.set(stateName, sy);
      stateRows.push({ state: stateName, y: sy });
    }
    stateYByLifeline.set(lf.id, stateMap);
    bandTopByLifeline.set(lf.id, curY);

    const sortedChanges = [...lf.changes].sort((a, b) => a.time - b.time);
    sortedChangesByLifeline.set(lf.id, sortedChanges);

    const points: FlowPoint[] = [];
    const markers: TimingPointMarker[] = [];
    const fallbackY = stateRows[stateRows.length - 1]?.y ?? curY + bandHeight / 2;
    const yForState = (state: string): number => stateMap.get(state) ?? fallbackY;

    if (sortedChanges.length > 0) {
      const first = sortedChanges[0]!;
      const firstY = yForState(first.state);
      const firstX = xOf(first.time);
      if (first.time > minTime) {
        points.push({ x: plotLeft, y: firstY });
      }
      points.push({ x: firstX, y: firstY });
      markers.push({ x: firstX, y: firstY, time: first.time, state: first.state, ...(first.note ? { note: first.note } : {}) });

      let prevY = firstY;
      for (let c = 1; c < sortedChanges.length; c++) {
        const ch = sortedChanges[c]!;
        const cx = xOf(ch.time);
        const cy = yForState(ch.state);
        points.push({ x: cx, y: prevY });
        if (cy !== prevY) {
          points.push({ x: cx, y: cy });
        }
        markers.push({ x: cx, y: cy, time: ch.time, state: ch.state, ...(ch.note ? { note: ch.note } : {}) });
        prevY = cy;
      }

      const endX = plotLeft + plotWidth;
      if (points[points.length - 1]!.x < endX) {
        points.push({ x: endX, y: prevY });
      }
    }

    const waveformPath =
      points.length > 0
        ? points.map((p, pIdx) => `${pIdx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
        : '';

    lifelinesLayout.push({
      id: lf.id,
      label: lf.label,
      color,
      bandRect,
      labelX: 36,
      labelY: curY + 18,
      stateRows,
      waveformPath,
      points,
      markers,
    });

    curY += bandHeight + bandGap;
  });

  const yAtTime = (lifelineId: string, time: number): number => {
    const stateMap = stateYByLifeline.get(lifelineId);
    const changes = sortedChangesByLifeline.get(lifelineId) ?? [];
    if (!stateMap || changes.length === 0) {
      const bandTop = bandTopByLifeline.get(lifelineId) ?? topOrigin;
      return bandTop + bandHeadSpace + rowHeight / 2;
    }
    let activeState = changes[0]!.state;
    for (const ch of changes) {
      if (ch.time <= time) activeState = ch.state;
      else break;
    }
    return stateMap.get(activeState) ?? stateMap.values().next().value ?? topOrigin;
  };

  const constraints: TimingConstraintLayout[] = [];
  for (const c of timing.constraints ?? []) {
    const bandTop = bandTopByLifeline.get(c.lifelineId);
    if (bandTop === undefined) continue;
    const x1 = xOf(c.startTime);
    const x2 = xOf(c.endTime);
    const y = bandTop + 14;
    constraints.push({
      id: c.id,
      lifelineId: c.lifelineId,
      x1,
      x2,
      y,
      label: c.label,
      labelX: (x1 + x2) / 2,
      labelY: y - 4,
    });
  }

  const messages: TimingMessageLayout[] = [];
  for (const m of timing.messages ?? []) {
    const x1 = xOf(m.fromTime);
    const x2 = xOf(m.toTime);
    const y1 = yAtTime(m.from, m.fromTime);
    const y2 = yAtTime(m.to, m.toTime);
    messages.push({
      id: m.id,
      x1,
      y1,
      x2,
      y2,
      ...(m.label ? { label: m.label } : {}),
      labelX: (x1 + x2) / 2 + (x1 === x2 ? 12 : 0),
      labelY: (y1 + y2) / 2 - 4,
    });
  }

  const plotHeight = Math.max(80, curY - bandGap - topOrigin);
  const axisY = topOrigin + plotHeight + 8;
  const ticks: TimingTickLayout[] = buildNiceTicks(minTime, maxTime).map((value) => ({
    value,
    x: xOf(value),
    label: timing.unit ? `${value}${timing.unit}` : String(value),
  }));

  const plotRect: FlowRect = { x: plotLeft, y: topOrigin, width: plotWidth, height: plotHeight };
  const totalWidth = plotLeft + plotWidth + 44;
  const totalHeight = axisY + 34;

  return {
    ...(timing.title ? { title: timing.title, titleY: 32 } : {}),
    ...(timing.unit ? { unit: timing.unit } : {}),
    minTime,
    maxTime,
    plotRect,
    axisY,
    ticks,
    lifelines: lifelinesLayout,
    constraints,
    messages,
    bounds: { x: 12, y: 12, width: totalWidth - 12, height: totalHeight - 12 },
  };
}

export function buildTimingSvgMarkup(
  timing: FlowTimingDiagram,
  options: BuildTimingSvgOptions = {}
): string {
  const layout = layoutTimingDiagram(timing);
  const pad = options.padding ?? 24;
  const dark = options.theme === 'dark';

  const bg = dark ? '#0f172a' : '#ffffff';
  const bandBg = dark ? '#1e293b' : '#f8fafc';
  const headerBg = dark ? '#0f172a' : '#f1f5f9';
  const border = dark ? '#334155' : '#cbd5e1';
  const gridColor = dark ? '#334155' : '#e2e8f0';
  const text = dark ? '#f8fafc' : '#0f172a';
  const textMuted = dark ? '#94a3b8' : '#475569';
  const accent = dark ? '#60a5fa' : '#1d4ed8';
  const msgStroke = dark ? '#e2e8f0' : '#0f172a';

  const vbX = layout.bounds.x - pad;
  const vbY = layout.bounds.y - pad;
  const vbW = layout.bounds.width + pad * 2;
  const vbH = layout.bounds.height + pad * 2;

  const markerId = options.idPrefix ? `${options.idPrefix}timing-arrow` : 'pf-timing-arrow';
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" width="${vbW}" height="${vbH}" role="img" aria-label="${escapeXml(options.title ?? timing.title ?? 'Timing diagram')}">`
  );
  parts.push(
    `<defs><marker id="${escapeXml(markerId)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="${msgStroke}"/></marker></defs>`
  );
  parts.push(`<rect x="${vbX}" y="${vbY}" width="${vbW}" height="${vbH}" fill="${bg}"/>`);

  if (layout.title && layout.titleY !== undefined) {
    parts.push(
      `<text x="${layout.plotRect.x + layout.plotRect.width / 2 - 40}" y="${layout.titleY}" fill="${text}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="700">${escapeXml(layout.title)}</text>`
    );
  }

  for (const lf of layout.lifelines) {
    parts.push(`<g data-timing-lifeline="${escapeXml(lf.id)}">`);
    parts.push(
      `<rect x="${lf.bandRect.x}" y="${lf.bandRect.y}" width="${lf.bandRect.width}" height="${lf.bandRect.height}" rx="8" fill="${bandBg}" stroke="${border}" stroke-width="1.25"/>`
    );
    parts.push(
      `<rect x="${lf.bandRect.x}" y="${lf.bandRect.y}" width="${layout.plotRect.x - lf.bandRect.x}" height="${lf.bandRect.height}" rx="8" fill="${headerBg}" stroke="${border}" stroke-width="1"/>`
    );
    parts.push(
      `<text x="${lf.labelX}" y="${lf.labelY}" fill="${text}" font-family="system-ui, sans-serif" font-size="12.5" font-weight="700">${escapeXml(lf.label)}</text>`
    );
    for (const row of lf.stateRows) {
      parts.push(
        `<line x1="${layout.plotRect.x}" y1="${row.y}" x2="${layout.plotRect.x + layout.plotRect.width}" y2="${row.y}" stroke="${gridColor}" stroke-width="1" stroke-dasharray="3 3"/>`
      );
      parts.push(
        `<text x="${layout.plotRect.x - 10}" y="${row.y + 4}" fill="${textMuted}" text-anchor="end" font-family="system-ui, sans-serif" font-size="11">${escapeXml(row.state)}</text>`
      );
    }
    parts.push('</g>');
  }

  // Vertical time gridlines & bottom time axis
  for (const tk of layout.ticks) {
    parts.push(
      `<line x1="${tk.x}" y1="${layout.plotRect.y}" x2="${tk.x}" y2="${layout.axisY}" stroke="${gridColor}" stroke-width="1" stroke-dasharray="4 4"/>`
    );
    parts.push(
      `<text x="${tk.x}" y="${layout.axisY + 18}" fill="${textMuted}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="11">${escapeXml(tk.label)}</text>`
    );
  }
  parts.push(
    `<line x1="${layout.plotRect.x}" y1="${layout.axisY}" x2="${layout.plotRect.x + layout.plotRect.width}" y2="${layout.axisY}" stroke="${border}" stroke-width="1.5"/>`
  );

  // Waveforms
  for (const lf of layout.lifelines) {
    if (!lf.waveformPath) continue;
    parts.push(`<g data-timing-waveform="${escapeXml(lf.id)}">`);
    parts.push(
      `<path d="${lf.waveformPath}" fill="none" stroke="${lf.color}" stroke-width="2.5" stroke-linejoin="round"/>`
    );
    for (const mk of lf.markers) {
      parts.push(`<circle cx="${mk.x}" cy="${mk.y}" r="3.5" fill="${bg}" stroke="${lf.color}" stroke-width="2"/>`);
      if (mk.note) {
        parts.push(
          `<text x="${mk.x + 6}" y="${mk.y - 6}" fill="${text}" font-family="system-ui, sans-serif" font-size="10.5" font-weight="600">${escapeXml(mk.note)}</text>`
        );
      }
    }
    parts.push('</g>');
  }

  // Duration constraint brackets
  for (const c of layout.constraints) {
    parts.push(`<g data-timing-constraint="${escapeXml(c.id)}">`);
    parts.push(
      `<line x1="${c.x1}" y1="${c.y}" x2="${c.x2}" y2="${c.y}" stroke="${accent}" stroke-width="1.5"/>` +
        `<line x1="${c.x1}" y1="${c.y - 5}" x2="${c.x1}" y2="${c.y + 5}" stroke="${accent}" stroke-width="1.5"/>` +
        `<line x1="${c.x2}" y1="${c.y - 5}" x2="${c.x2}" y2="${c.y + 5}" stroke="${accent}" stroke-width="1.5"/>` +
        `<text x="${c.labelX}" y="${c.labelY}" fill="${accent}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="600">${escapeXml(c.label)}</text>`
    );
    parts.push('</g>');
  }

  // Cross-lifeline event messages
  for (const m of layout.messages) {
    parts.push(`<g data-timing-message="${escapeXml(m.id)}">`);
    parts.push(
      `<line x1="${m.x1}" y1="${m.y1}" x2="${m.x2}" y2="${m.y2}" stroke="${msgStroke}" stroke-width="1.75" marker-end="url(#${escapeXml(markerId)})"/>`
    );
    if (m.label) {
      const pillW = Math.max(28, m.label.length * 6.5 + 12);
      parts.push(
        `<rect x="${m.labelX - pillW / 2}" y="${m.labelY - 12}" width="${pillW}" height="16" rx="4" fill="${bg}" stroke="${border}" stroke-width="1"/>` +
          `<text x="${m.labelX}" y="${m.labelY}" fill="${text}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="600">${escapeXml(m.label)}</text>`
      );
    }
    parts.push('</g>');
  }

  parts.push('</svg>');
  return parts.join('');
}
