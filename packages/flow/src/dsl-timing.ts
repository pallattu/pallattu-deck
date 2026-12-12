import type { DslErrorFactory } from './dsl-sequence.js';
import type {
  FlowTimingConstraint,
  FlowTimingDiagram,
  FlowTimingLifeline,
  FlowTimingMessage,
} from './types.js';

export interface TimingDslParseHelpers {
  stripComment: (line: string) => string;
  unquote: (raw: string) => string;
  createError: DslErrorFactory;
}

function splitTopLevelCommas(raw: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (quote) {
      current += ch;
      if (ch === quote && raw[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === ',') {
      parts.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim().length > 0) parts.push(current.trim());
  return parts;
}

export function parseTimingDslLines(
  lines: string[],
  startIndex: number,
  helpers: TimingDslParseHelpers
): FlowTimingDiagram {
  let title: string | undefined;
  let unit: string | undefined;
  let minTime: number | undefined;
  let maxTime: number | undefined;
  const lifelines: FlowTimingLifeline[] = [];
  const lifelineById = new Map<string, FlowTimingLifeline>();
  const constraints: FlowTimingConstraint[] = [];
  const messages: FlowTimingMessage[] = [];

  for (let i = startIndex; i < lines.length; i++) {
    const lineNum = i + 1;
    const stripped = helpers.stripComment(lines[i] ?? '').trim();
    if (!stripped) continue;

    const titleMatch = /^title\s+(.+)$/i.exec(stripped);
    if (titleMatch) {
      const value = helpers.unquote(titleMatch[1]!.trim());
      if (!value) {
        throw helpers.createError('Timing title cannot be empty.', lineNum, 1, 'INVALID_TIMING_TITLE');
      }
      title = value;
      continue;
    }

    const unitMatch = /^unit\s+(.+)$/i.exec(stripped);
    if (unitMatch) {
      const value = helpers.unquote(unitMatch[1]!.trim());
      if (!value) {
        throw helpers.createError('Timing unit cannot be empty.', lineNum, 1, 'INVALID_TIMING_UNIT');
      }
      unit = value;
      continue;
    }

    const rangeMatch = /^range\s+(-?\d+(?:\.\d+)?)\s*(?:\.\.|\s+|,)\s*(-?\d+(?:\.\d+)?)$/i.exec(stripped);
    if (rangeMatch) {
      const lo = Number(rangeMatch[1]);
      const hi = Number(rangeMatch[2]);
      if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) {
        throw helpers.createError(
          `Timing range must have finite numbers with max > min (got "${stripped}").`,
          lineNum,
          1,
          'INVALID_TIMING_RANGE'
        );
      }
      minTime = lo;
      maxTime = hi;
      continue;
    }

    // lifeline <id> ["Label"] [as "Label"] states [s1, s2, ...] [color #hex]
    const lifelineMatch =
      /^(?:lifeline|concise|robust)\s+([A-Za-z0-9_.-]+)(?:\s+(?:as\s+)?("[^"]*"|'[^']*'))?\s+states\s+(?:\[([^\]]+)\]|([^\s]+(?:\s*,\s*[^\s]+)*))(?:\s+color\s+(#[0-9a-fA-F]{3,8}|[A-Za-z]+))?$/i.exec(
        stripped
      );
    if (lifelineMatch) {
      const id = lifelineMatch[1]!;
      if (lifelineById.has(id)) {
        throw helpers.createError(`Duplicate timing lifeline id "${id}".`, lineNum, 1, 'DUPLICATE_ID');
      }
      const rawLabel = lifelineMatch[2] ? helpers.unquote(lifelineMatch[2]) : id;
      const rawStates = lifelineMatch[3] ?? lifelineMatch[4] ?? '';
      const states = splitTopLevelCommas(rawStates)
        .map((s) => helpers.unquote(s))
        .filter((s) => s.length > 0);
      if (states.length === 0) {
        throw helpers.createError(
          `Timing lifeline "${id}" must define at least one state.`,
          lineNum,
          1,
          'INVALID_TIMING'
        );
      }
      const color = lifelineMatch[5]?.trim();
      const lf: FlowTimingLifeline = {
        id,
        label: rawLabel,
        states,
        changes: [],
        ...(color ? { color } : {}),
      };
      lifelines.push(lf);
      lifelineById.set(id, lf);
      continue;
    }

    // State transitions:
    //   at <time> <lifelineId> is <state> [: <note>]
    //   <lifelineId>@<time> is <state> [: <note>]
    const atMatch =
      /^at\s+(-?\d+(?:\.\d+)?)\s+([A-Za-z0-9_.-]+)\s+is\s+("[^"]*"|'[^']*'|[^:]+?)(?:\s*:\s*(.+))?$/i.exec(
        stripped
      );
    const shortAtMatch = !atMatch
      ? /^([A-Za-z0-9_.-]+)\s*@\s*(-?\d+(?:\.\d+)?)\s+(?:is|=)\s+("[^"]*"|'[^']*'|[^:]+?)(?:\s*:\s*(.+))?$/i.exec(
          stripped
        )
      : null;
    if (atMatch || shortAtMatch) {
      const time = Number(atMatch ? atMatch[1] : shortAtMatch![2]);
      const lfId = atMatch ? atMatch[2]! : shortAtMatch![1]!;
      const stateRaw = atMatch ? atMatch[3]! : shortAtMatch![3]!;
      const noteRaw = atMatch ? atMatch[4] : shortAtMatch![4];
      const lf = lifelineById.get(lfId);
      if (!lf) {
        throw helpers.createError(
          `Timing transition references unknown lifeline "${lfId}".`,
          lineNum,
          1,
          'INVALID_TIMING'
        );
      }
      const state = helpers.unquote(stateRaw.trim());
      if (!lf.states.includes(state)) {
        throw helpers.createError(
          `State "${state}" is not declared in lifeline "${lfId}".`,
          lineNum,
          1,
          'INVALID_TIMING'
        );
      }
      const note = noteRaw ? helpers.unquote(noteRaw.trim()) : undefined;
      lf.changes.push({
        time,
        state,
        ...(note ? { note } : {}),
      });
      continue;
    }

    // constraint <lifelineId> <start>..<end> : <label>
    const constraintMatch =
      /^constraint\s+([A-Za-z0-9_.-]+)\s+(-?\d+(?:\.\d+)?)\.\.(-?\d+(?:\.\d+)?)\s*(?::\s*)?(.+)$/i.exec(
        stripped
      );
    if (constraintMatch) {
      const lifelineId = constraintMatch[1]!;
      const startTime = Number(constraintMatch[2]);
      const endTime = Number(constraintMatch[3]);
      const label = helpers.unquote(constraintMatch[4]!.trim());
      if (!lifelineById.has(lifelineId)) {
        throw helpers.createError(
          `Timing constraint references unknown lifeline "${lifelineId}".`,
          lineNum,
          1,
          'INVALID_TIMING'
        );
      }
      if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime < startTime || !label) {
        throw helpers.createError(
          `Invalid timing constraint "${stripped}".`,
          lineNum,
          1,
          'INVALID_TIMING'
        );
      }
      constraints.push({
        id: `tc_${constraints.length + 1}`,
        lifelineId,
        startTime,
        endTime,
        label,
      });
      continue;
    }

    // [message] <from>@<fromTime> -> <to>@<toTime> [: <label>]
    const msgMatch =
      /^(?:message\s+)?([A-Za-z0-9_.-]+)\s*@\s*(-?\d+(?:\.\d+)?)\s*-+>\s*([A-Za-z0-9_.-]+)\s*@\s*(-?\d+(?:\.\d+)?)(?:\s*:\s*(.+))?$/i.exec(
        stripped
      );
    if (msgMatch) {
      const from = msgMatch[1]!;
      const fromTime = Number(msgMatch[2]);
      const to = msgMatch[3]!;
      const toTime = Number(msgMatch[4]);
      const label = msgMatch[5] ? helpers.unquote(msgMatch[5].trim()) : undefined;
      if (!lifelineById.has(from) || !lifelineById.has(to)) {
        throw helpers.createError(
          `Timing message references unknown lifeline (${from} -> ${to}).`,
          lineNum,
          1,
          'INVALID_TIMING'
        );
      }
      messages.push({
        id: `tm_${messages.length + 1}`,
        from,
        fromTime,
        to,
        toTime,
        ...(label ? { label } : {}),
      });
      continue;
    }

    throw helpers.createError(`Unrecognized timing statement "${stripped}".`, lineNum, 1, 'SYNTAX_ERROR');
  }

  if (lifelines.length === 0) {
    throw helpers.createError(
      'Timing diagram must define at least one lifeline.',
      lines.length,
      1,
      'INVALID_TIMING'
    );
  }

  return {
    ...(title ? { title } : {}),
    ...(unit ? { unit } : {}),
    ...(minTime !== undefined ? { minTime } : {}),
    ...(maxTime !== undefined ? { maxTime } : {}),
    lifelines,
    ...(constraints.length > 0 ? { constraints } : {}),
    ...(messages.length > 0 ? { messages } : {}),
  };
}

function formatStateToken(state: string): string {
  return /[\s,\[\]"':]/.test(state) ? `"${state.replace(/"/g, '\\"')}"` : state;
}

export function serializeTimingDsl(
  timing: FlowTimingDiagram,
  includeHeader: boolean,
  formatText: (text: string, forceQuote?: boolean) => string
): string {
  const lines: string[] = [];
  if (includeHeader) lines.push('timing');
  if (timing.title) lines.push(`title ${timing.title}`);
  if (timing.unit) lines.push(`unit ${timing.unit}`);
  if (timing.minTime !== undefined && timing.maxTime !== undefined) {
    lines.push(`range ${timing.minTime}..${timing.maxTime}`);
  }
  for (const lf of timing.lifelines) {
    const labelPart = lf.label && lf.label !== lf.id ? ` ${formatText(lf.label, true)}` : '';
    const stateList = lf.states.map(formatStateToken).join(', ');
    const colorPart = lf.color ? ` color ${lf.color}` : '';
    lines.push(`lifeline ${lf.id}${labelPart} states [${stateList}]${colorPart}`);
  }
  for (const lf of timing.lifelines) {
    for (const ch of lf.changes) {
      const stateOut = formatStateToken(ch.state);
      const notePart = ch.note ? ` : ${ch.note}` : '';
      lines.push(`at ${ch.time} ${lf.id} is ${stateOut}${notePart}`);
    }
  }
  for (const c of timing.constraints ?? []) {
    lines.push(`constraint ${c.lifelineId} ${c.startTime}..${c.endTime} : ${c.label}`);
  }
  for (const m of timing.messages ?? []) {
    const labelPart = m.label ? ` : ${m.label}` : '';
    lines.push(`${m.from}@${m.fromTime} -> ${m.to}@${m.toTime}${labelPart}`);
  }
  return lines.join('\n');
}
