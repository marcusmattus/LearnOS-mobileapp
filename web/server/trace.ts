import { randomUUID } from 'node:crypto';
import type { TraceEvent } from '../shared/types.ts';

// In-memory observability bus. Every model call and agent decision lands here,
// is kept in a ring buffer for the debug panel, and is pushed live over SSE.

const buffer: TraceEvent[] = [];
const listeners = new Set<(e: TraceEvent) => void>();
const MAX = 200;

export function trace(e: Omit<TraceEvent, 'id' | 'at' | 'ok'> & { ok?: boolean }): TraceEvent {
  const event: TraceEvent = { id: randomUUID(), at: new Date().toISOString(), ok: true, ...e };
  buffer.push(event);
  if (buffer.length > MAX) buffer.shift();
  for (const l of listeners) l(event);
  return event;
}

/** A status line with no model call behind it, for the live activity feed. */
export const status = (text: string) => trace({ status: text, route: 'engine', model: 'engine', task: 'status' });

export const recentTrace = () => [...buffer];
export const clearTrace = () => void (buffer.length = 0);
export function subscribe(l: (e: TraceEvent) => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}
