import type { StudyMode } from "./types";

/**
 * A small journal of the answer that is being written right now.
 *
 * Mobile WebViews are killed without warning: switch apps, come back, and the
 * fetch that was mid-stream is gone. The journal is written as the words arrive
 * (throttled) so the half-finished answer survives the app dying, and the next
 * launch can put it back on screen instead of dropping the turn entirely.
 */

export interface StreamJournal {
  assistantId: string;
  studyId: string;
  modelId: string;
  providerId: string;
  mode: StudyMode;
  content: string;
  startedAt: number;
  updatedAt: number;
}

const STORAGE_KEY = "doraemon.pendingStream.v1";

/** An answer that stopped this long ago is history, not something to restore. */
export const STREAM_RESTORE_WINDOW_MS = 30 * 60 * 1000;

const WRITE_INTERVAL_MS = 450;

let lastWriteAt = 0;
let pendingTimer: ReturnType<typeof setTimeout> | null = null;
/** The live record: kept in memory so a fast stream does not re-parse storage. */
let current: StreamJournal | null = null;
let pendingContent: string | null = null;

function storage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function isRestorableStream(
  journal: StreamJournal | null,
  now: number = Date.now()
): journal is StreamJournal {
  if (!journal) return false;
  if (!journal.studyId || !journal.content.trim()) return false;
  if (!Number.isFinite(journal.updatedAt)) return false;
  return now - journal.updatedAt <= STREAM_RESTORE_WINDOW_MS;
}

export function beginStream(journal: Omit<StreamJournal, "startedAt" | "updatedAt" | "content">): void {
  const now = Date.now();
  const record: StreamJournal = { ...journal, content: "", startedAt: now, updatedAt: now };
  current = record;
  lastWriteAt = now;
  write(record);
}

/**
 * Record the answer so far. Writes are throttled, with one trailing write so
 * the final words are never lost when the app is backgrounded mid-sentence.
 */
export function patchStream(content: string): void {
  if (!current) return;
  pendingContent = content;

  const flush = () => {
    pendingTimer = null;
    if (!current) return;
    lastWriteAt = Date.now();
    current = { ...current, content: pendingContent ?? current.content, updatedAt: lastWriteAt };
    write(current);
  };

  // The very first words are written straight away; after that the journal
  // trails the stream by at most WRITE_INTERVAL_MS so storage is not thrashed.
  if (!current.content) {
    flush();
    return;
  }
  if (pendingTimer) return;
  const elapsed = Date.now() - lastWriteAt;
  if (elapsed >= WRITE_INTERVAL_MS) {
    flush();
    return;
  }
  pendingTimer = setTimeout(flush, WRITE_INTERVAL_MS - elapsed);
}

export function endStream(): void {
  if (pendingTimer) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  lastWriteAt = 0;
  current = null;
  pendingContent = null;
  storage()?.removeItem(STORAGE_KEY);
}

export function readStream(): StreamJournal | null {
  const raw = storage()?.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StreamJournal>;
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.studyId !== "string" || typeof parsed.content !== "string") return null;
    return {
      assistantId: String(parsed.assistantId ?? ""),
      studyId: parsed.studyId,
      modelId: String(parsed.modelId ?? ""),
      providerId: String(parsed.providerId ?? ""),
      mode: parsed.mode === "chat" ? "chat" : "understanding",
      content: parsed.content,
      startedAt: Number(parsed.startedAt ?? 0),
      updatedAt: Number(parsed.updatedAt ?? 0),
    };
  } catch {
    return null;
  }
}

function write(record: StreamJournal): void {
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    /* quota or private mode: the answer stays in memory, which is fine */
  }
}
