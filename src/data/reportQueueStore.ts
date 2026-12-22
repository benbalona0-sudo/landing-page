import {useSyncExternalStore} from 'react';

export interface QueuedReport {
  id: string;
  questionId: string;
  moduleId: string;
  reasons: string[];
  details: string;
  createdAt: number;
  status: 'queued';
}

const STORAGE_KEY = 'lumo.reportQueue.v1';
const EMPTY_QUEUE: QueuedReport[] = [];

function readStoredQueue(): QueuedReport[] {
  if (typeof window === 'undefined') {
    return EMPTY_QUEUE;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return EMPTY_QUEUE;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return EMPTY_QUEUE;
    }
    return parsed.filter(
      (item): item is QueuedReport =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.questionId === 'string' &&
        Array.isArray(item.reasons),
    );
  } catch {
    return EMPTY_QUEUE;
  }
}

let currentQueue: QueuedReport[] = readStoredQueue();
const listeners = new Set<() => void>();

function persistQueue(next: QueuedReport[]): void {
  currentQueue = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }
  listeners.forEach((listener) => listener());
}

export function getReportQueue(): QueuedReport[] {
  return currentQueue;
}

export function enqueueReport(input: {
  questionId: string;
  moduleId: string;
  reasons: string[];
  details: string;
}): QueuedReport {
  const now = Date.now();
  const entry: QueuedReport = {
    id: `rep-${now}-${currentQueue.length + 1}`,
    questionId: input.questionId,
    moduleId: input.moduleId,
    reasons: input.reasons.slice(),
    details: input.details.slice(0, 140).trim(),
    createdAt: now,
    status: 'queued',
  };
  persistQueue([...currentQueue, entry]);
  return entry;
}

export function removeReport(reportId: string): void {
  const next = currentQueue.filter((entry) => entry.id !== reportId);
  if (next.length !== currentQueue.length) {
    persistQueue(next);
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useReportQueue(): QueuedReport[] {
  return useSyncExternalStore(subscribe, getReportQueue, () => EMPTY_QUEUE);
}
