import { uid } from "./cn";
import {
  clearBrowserKeys,
  extractLegacyKeys,
  loadBrowserKeys,
  saveBrowserKeys,
  scrubLegacyKeysJson,
} from "./keyVault";
import { AI_PROVIDERS, getProvider } from "./providers";
import type {
  AttachmentItem,
  ChatMessage,
  FetchedModelOption,
  MemoryItem,
  MemoryKind,
  SourceDocument,
  StudyDetail,
  StudyMode,
  StudySummary,
  ThemeId,
  WorkspaceSettings,
} from "./types";

const WORKSPACE_STORAGE_KEY = "doraemon.workspace.v2";
const LEGACY_KEYS_STORAGE_KEY = "doraemon.keys.v2";
const LEGACY_WORKSPACE_KEY = "first-principles-v1";

interface PersistedWorkspaceData {
  version: 2;
  displayName: string;
  theme: ThemeId;
  providerId: string;
  modelId: string;
  companionEnabled: boolean;
  customBaseUrl: string;
  fetchedModels: Record<string, FetchedModelOption[]>;
  studies: StudyDetail[];
  memory: MemoryItem[];
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // storage disabled
  }
  return null;
}

function maskKey(k?: string): string | undefined {
  if (!k || k.trim().length < 6) return undefined;
  const clean = k.trim();
  return `${clean.slice(0, 4)}••••${clean.slice(-3)}`;
}

export function makeStudyTitle(text: string): string {
  const cleaned = text
    .replace(/\s+/g, " ")
    .replace(/^[#>*\-\s]+/, "")
    .trim();
  if (cleaned.length <= 54) return cleaned || "New Study";
  return `${cleaned.slice(0, 51).trim()}…`;
}

function defaultWorkspaceData(): PersistedWorkspaceData {
  return {
    version: 2,
    displayName: "",
    theme: "doraemon-sky",
    providerId: "gemini",
    modelId: "gemini-2.5-flash",
    companionEnabled: true,
    customBaseUrl: "",
    fetchedModels: {},
    studies: [],
    memory: [],
  };
}

/** Migrate legacy `first-principles-v1` studies & memory if upgrading an existing install. */
function tryMigrateLegacyData(storage: Storage): PersistedWorkspaceData | null {
  try {
    const raw = storage.getItem(LEGACY_WORKSPACE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return null;

    const base = defaultWorkspaceData();

    const legacySessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
    const migratedStudies: StudyDetail[] = [];
    const migratedMemory: MemoryItem[] = [];

    for (const rawSession of legacySessions) {
      if (!rawSession || typeof rawSession !== "object") continue;
      const s = rawSession as Record<string, unknown>;
      const rawMsgs = Array.isArray(s.messages) ? s.messages : [];
      const rawSources = Array.isArray(s.sources) ? s.sources : [];
      const rawMem = Array.isArray(s.memory) ? s.memory : [];

      if (rawMsgs.length === 0 && rawSources.length === 0 && !String(s.topic || "").trim()) {
        continue;
      }

      const studyId = typeof s.id === "string" && s.id ? s.id : uid("study");
      const createdIso = new Date(Number(s.createdAt) || Date.now()).toISOString();
      const updatedIso = new Date(Number(s.updatedAt) || Date.now()).toISOString();
      const mode: StudyMode = s.mode === "chat" ? "chat" : "understanding";

      const messages: ChatMessage[] = rawMsgs
        .filter((m: Record<string, unknown>) => m && !m.hidden && (m.role === "user" || m.role === "assistant"))
        .map((m: Record<string, unknown>) => ({
          id: typeof m.id === "string" ? m.id : uid("msg"),
          studyId,
          role: m.role === "user" ? "user" : "assistant",
          content: String(m.content || ""),
          model: typeof m.model === "string" ? m.model : "gemini-2.5-flash",
          attachments: Array.isArray(m.attachments) ? (m.attachments as AttachmentItem[]) : [],
          stats: m.stats && typeof m.stats === "object" ? (m.stats as ChatMessage["stats"]) : null,
          createdAt: new Date(Number(m.createdAt) || Date.now()).toISOString(),
        }));

      const sources: SourceDocument[] = rawSources.map((src: Record<string, unknown>) => {
        const content = String(src.text || src.content || "");
        return {
          id: typeof src.id === "string" ? src.id : uid("src"),
          studyId,
          title: String(src.title || "Course Notes"),
          content,
          charCount: content.length,
          createdAt: new Date(Number(src.addedAt) || Date.now()).toISOString(),
        };
      });

      const studyMem: MemoryItem[] = [];
      for (const mem of rawMem) {
        if (!mem || typeof mem !== "object") continue;
        const mObj = mem as Record<string, unknown>;
        const text = String(mObj.text || "").trim();
        if (!text) continue;
        const item: MemoryItem = {
          id: typeof mObj.id === "string" ? mObj.id : uid("mem"),
          studyId,
          kind: (["known", "gap", "misconception", "preference", "goal", "term"].includes(
            String(mObj.kind)
          )
            ? mObj.kind
            : "known") as MemoryKind,
          text,
          source: mObj.source === "tutor" ? "tutor" : "student",
          settled: Boolean(mObj.settled),
          reviews: Number(mObj.reviews) || 0,
          nextReviewAt: new Date(Number(mObj.nextReview) || Date.now()).toISOString(),
          createdAt: new Date(Number(mObj.createdAt) || Date.now()).toISOString(),
        };
        studyMem.push(item);
        migratedMemory.push(item);
      }

      migratedStudies.push({
        id: studyId,
        title: String(s.title || s.topic || "Study Session"),
        topic: String(s.topic || ""),
        mode,
        level: String(s.level || ""),
        goal: String(s.goal || ""),
        pinned: false,
        messageCount: messages.length,
        sourceCount: sources.length,
        createdAt: createdIso,
        updatedAt: updatedIso,
        messages,
        sources,
        memory: studyMem,
      });
    }

    base.studies = migratedStudies;
    base.memory = migratedMemory;
    return base;
  } catch {
    return null;
  }
}

/* ---------------- Encrypted API key cache (backed by keyVault) ---------------- */

let cachedKeys: Record<string, string> = {};
let hydrationPromise: Promise<Record<string, string>> | null = null;
let keysHydrated = false;
let pendingKeySave: Promise<void> = Promise.resolve();
const pendingKeyEdits = new Map<string, string | null>();

function parseLegacyKeyMap(raw: string | null): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "string" && v.trim()) {
        out[k] = v.trim();
      }
    }
    return out;
  } catch {
    return {};
  }
}

function readRawKeys(): Record<string, string> {
  return { ...cachedKeys };
}

function queueKeySave(keys: Record<string, string>): Promise<void> {
  const snapshot = { ...keys };
  pendingKeySave = pendingKeySave
    .catch(() => {})
    .then(async () => {
      await saveBrowserKeys(snapshot);
    });
  return pendingKeySave;
}

function applyKeyEdit(providerId: string, apiKey: string): void {
  const clean = apiKey.trim();
  if (!clean) {
    delete cachedKeys[providerId];
    if (!keysHydrated) pendingKeyEdits.set(providerId, null);
  } else {
    cachedKeys[providerId] = clean;
    if (!keysHydrated) pendingKeyEdits.set(providerId, clean);
  }
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(LEGACY_KEYS_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  void queueKeySave(cachedKeys);
}

/** Wait for any in-flight encrypted key write to settle. */
export function flushBrowserKeySaves(): Promise<void> {
  return pendingKeySave;
}

/**
 * Decrypts browser API keys from the IndexedDB AES-256-GCM vault into memory,
 * migrating and scrubbing any legacy plaintext keys found in localStorage.
 */
export function hydrateBrowserKeys(): Promise<Record<string, string>> {
  if (hydrationPromise) return hydrationPromise;
  hydrationPromise = (async () => {
    const storage = getStorage();
    const rawV2 = (() => {
      try {
        return storage?.getItem(LEGACY_KEYS_STORAGE_KEY) ?? null;
      } catch {
        return null;
      }
    })();
    const rawV1 = (() => {
      try {
        return storage?.getItem(LEGACY_WORKSPACE_KEY) ?? null;
      } catch {
        return null;
      }
    })();

    const v2Keys = parseLegacyKeyMap(rawV2);
    const v1Keys = extractLegacyKeys(rawV1);
    const vaultKeys = await loadBrowserKeys(null);

    const hasLegacyV2 = rawV2 !== null;
    const scrubbedV1 = scrubLegacyKeysJson(rawV1);
    const hasLegacyKeys = Object.keys(v2Keys).length > 0 || Object.keys(v1Keys).length > 0;

    const merged: Record<string, string> = {
      ...v1Keys,
      ...v2Keys,
      ...vaultKeys,
    };

    // Preserve edits the user made while hydration was still in flight.
    const hadPendingEdits = pendingKeyEdits.size > 0;
    for (const [providerId, value] of pendingKeyEdits.entries()) {
      if (value === null) delete merged[providerId];
      else merged[providerId] = value;
    }
    pendingKeyEdits.clear();

    cachedKeys = merged;
    keysHydrated = true;

    if (hasLegacyKeys || hadPendingEdits) {
      await queueKeySave(merged);
    }

    if (storage) {
      try {
        if (hasLegacyV2) storage.removeItem(LEGACY_KEYS_STORAGE_KEY);
        if (scrubbedV1 !== null) storage.setItem(LEGACY_WORKSPACE_KEY, scrubbedV1);
      } catch {
        // ignore storage errors
      }
    }

    return { ...cachedKeys };
  })();
  return hydrationPromise;
}

/** Removes all encrypted and legacy local API keys from memory and device storage. */
export async function clearAllBrowserApiKeys(): Promise<void> {
  cachedKeys = {};
  pendingKeyEdits.clear();
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(LEGACY_KEYS_STORAGE_KEY);
      const scrubbedV1 = scrubLegacyKeysJson(storage.getItem(LEGACY_WORKSPACE_KEY));
      if (scrubbedV1 !== null) storage.setItem(LEGACY_WORKSPACE_KEY, scrubbedV1);
    } catch {
      // ignore
    }
  }
  await clearBrowserKeys();
}

function readRawWorkspace(): PersistedWorkspaceData {
  const storage = getStorage();
  if (!storage) return defaultWorkspaceData();

  try {
    const raw = storage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) {
      const migrated = tryMigrateLegacyData(storage);
      if (migrated) {
        writeRawWorkspace(migrated);
        return migrated;
      }
      return defaultWorkspaceData();
    }

    const parsed = JSON.parse(raw) as Partial<PersistedWorkspaceData>;
    const defaults = defaultWorkspaceData();
    const provider = getProvider(parsed.providerId);

    return {
      version: 2,
      displayName: typeof parsed.displayName === "string" ? parsed.displayName : defaults.displayName,
      theme: (parsed.theme as ThemeId) || defaults.theme,
      providerId: provider.id,
      modelId: typeof parsed.modelId === "string" && parsed.modelId ? parsed.modelId : provider.models[0].id,
      companionEnabled:
        typeof parsed.companionEnabled === "boolean" ? parsed.companionEnabled : defaults.companionEnabled,
      customBaseUrl: typeof parsed.customBaseUrl === "string" ? parsed.customBaseUrl : defaults.customBaseUrl,
      fetchedModels:
        parsed.fetchedModels && typeof parsed.fetchedModels === "object" ? parsed.fetchedModels : {},
      studies: Array.isArray(parsed.studies) ? parsed.studies : [],
      memory: Array.isArray(parsed.memory) ? parsed.memory : [],
    };
  } catch {
    return defaultWorkspaceData();
  }
}

function writeRawWorkspace(data: PersistedWorkspaceData): void {
  const storage = getStorage();
  if (!storage) return;

  try {
    storage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // QuotaExceeded fallback: strip large base64 dataUrls on older messages so chats never fail to save
    try {
      const compacted: PersistedWorkspaceData = {
        ...data,
        studies: data.studies.map((s, idx) =>
          idx === 0
            ? s
            : {
                ...s,
                messages: s.messages.map((m) => ({
                  ...m,
                  attachments: (m.attachments ?? []).map((a) => ({ ...a, dataUrl: undefined })),
                })),
              }
        ),
      };
      storage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(compacted));
    } catch {
      // ignore if storage completely full
    }
  }
}

export function getProviderApiKey(providerId: string): string {
  const keys = readRawKeys();
  return keys[providerId]?.trim() || "";
}

export function buildWorkspaceSettings(
  data = readRawWorkspace(),
  keys = readRawKeys()
): WorkspaceSettings {
  const configuredProviders: Record<string, { hasKey: boolean; masked?: string; fromEnv?: boolean }> = {};

  for (const p of AI_PROVIDERS) {
    const k = keys[p.id]?.trim();
    if (!p.needsKey) {
      configuredProviders[p.id] = { hasKey: true, masked: k ? maskKey(k) : undefined };
    } else if (k) {
      configuredProviders[p.id] = { hasKey: true, masked: maskKey(k), fromEnv: false };
    } else {
      configuredProviders[p.id] = { hasKey: false };
    }
  }

  const provider = getProvider(data.providerId);

  return {
    displayName: data.displayName,
    theme: data.theme,
    providerId: provider.id,
    modelId: data.modelId || provider.models[0].id,
    companionEnabled: data.companionEnabled,
    customBaseUrl: data.customBaseUrl,
    configuredProviders,
    fetchedModels: data.fetchedModels ?? {},
  };
}

function summarizeStudies(studies: StudyDetail[]): StudySummary[] {
  return [...studies]
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return Number(b.pinned) - Number(a.pinned);
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    })
    .map((s) => ({
      id: s.id,
      title: s.title,
      topic: s.topic,
      mode: s.mode,
      level: s.level,
      goal: s.goal,
      pinned: s.pinned,
      messageCount: s.messages.length,
      sourceCount: s.sources.length,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    }));
}

export function loadLocalWorkspace(): {
  settings: WorkspaceSettings;
  studies: StudySummary[];
  memory: MemoryItem[];
} {
  const data = readRawWorkspace();
  const keys = readRawKeys();
  return {
    settings: buildWorkspaceSettings(data, keys),
    studies: summarizeStudies(data.studies),
    memory: [...data.memory].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    ),
  };
}

export function saveLocalSettings(patch: Record<string, unknown>): WorkspaceSettings {
  const data = readRawWorkspace();

  if (patch.setApiKey && typeof patch.setApiKey === "object") {
    const { providerId, apiKey } = patch.setApiKey as { providerId: string; apiKey: string };
    if (providerId) {
      applyKeyEdit(providerId, typeof apiKey === "string" ? apiKey : "");
    }
  }

  if (typeof patch.displayName === "string") data.displayName = patch.displayName.slice(0, 60);
  if (typeof patch.theme === "string") data.theme = patch.theme as ThemeId;
  if (typeof patch.providerId === "string") data.providerId = patch.providerId;
  if (typeof patch.modelId === "string") data.modelId = patch.modelId;
  if (typeof patch.companionEnabled === "boolean") data.companionEnabled = patch.companionEnabled;
  if (typeof patch.customBaseUrl === "string") data.customBaseUrl = patch.customBaseUrl.trim();

  writeRawWorkspace(data);
  return buildWorkspaceSettings(data, readRawKeys());
}

export function saveLocalFetchedModels(opts: {
  providerId: string;
  models: FetchedModelOption[];
  apiKey?: string;
  saveKey?: boolean;
  activateProvider?: boolean;
  selectedModelId?: string;
  customBaseUrl?: string;
}): WorkspaceSettings {
  const data = readRawWorkspace();

  data.fetchedModels = {
    ...(data.fetchedModels ?? {}),
    [opts.providerId]: opts.models.slice(0, 250),
  };

  if (opts.saveKey && opts.apiKey?.trim()) {
    applyKeyEdit(opts.providerId, opts.apiKey);
  }

  if (opts.customBaseUrl?.trim() && opts.providerId === "custom") {
    data.customBaseUrl = opts.customBaseUrl.trim();
  }

  if (opts.activateProvider) {
    const provider = getProvider(opts.providerId);
    data.providerId = provider.id;
    data.modelId =
      opts.selectedModelId?.trim() || opts.models[0]?.id || provider.models[0]?.id || data.modelId;
  }

  writeRawWorkspace(data);
  return buildWorkspaceSettings(data, readRawKeys());
}

export function getLocalStudyDetail(studyId: string): StudyDetail | null {
  const data = readRawWorkspace();
  return data.studies.find((s) => s.id === studyId) ?? null;
}

export function createLocalStudy(opts: {
  title?: string;
  topic?: string;
  mode?: StudyMode;
  level?: string;
  goal?: string;
}): StudyDetail {
  const data = readRawWorkspace();
  const now = new Date().toISOString();
  const mode: StudyMode = opts.mode === "chat" ? "chat" : "understanding";
  const rawTopic = (opts.topic || opts.title || "").trim();
  const title = opts.title?.trim() ? makeStudyTitle(opts.title) : makeStudyTitle(rawTopic || "New Study");

  const study: StudyDetail = {
    id: uid("study"),
    title,
    topic: rawTopic.slice(0, 240),
    mode,
    level: (opts.level || "").trim().slice(0, 120),
    goal: (opts.goal || "").trim().slice(0, 160),
    pinned: false,
    messageCount: 0,
    sourceCount: 0,
    createdAt: now,
    updatedAt: now,
    messages: [],
    sources: [],
    memory: [],
  };

  data.studies.unshift(study);
  writeRawWorkspace(data);
  return study;
}

export function updateLocalStudy(
  studyId: string,
  patch: Partial<Pick<StudyDetail, "title" | "topic" | "mode" | "pinned" | "level" | "goal">>
): StudySummary[] {
  const data = readRawWorkspace();
  const target = data.studies.find((s) => s.id === studyId);
  if (target) {
    if (typeof patch.title === "string" && patch.title.trim()) {
      target.title = patch.title.trim().slice(0, 100);
    }
    if (typeof patch.topic === "string") target.topic = patch.topic.slice(0, 240);
    if (patch.mode === "chat" || patch.mode === "understanding") target.mode = patch.mode;
    if (typeof patch.pinned === "boolean") target.pinned = patch.pinned;
    if (typeof patch.level === "string") target.level = patch.level.slice(0, 120);
    if (typeof patch.goal === "string") target.goal = patch.goal.slice(0, 160);
    target.updatedAt = new Date().toISOString();
    writeRawWorkspace(data);
  }
  return summarizeStudies(data.studies);
}

export function deleteLocalStudy(studyId: string): StudySummary[] {
  const data = readRawWorkspace();
  data.studies = data.studies.filter((s) => s.id !== studyId);
  data.memory = data.memory.filter((m) => m.studyId !== studyId);
  writeRawWorkspace(data);
  return summarizeStudies(data.studies);
}

export function recordUserTurnInStudy(opts: {
  studyId?: string | null;
  prompt: string;
  mode: StudyMode;
  modelId: string;
  attachments: AttachmentItem[];
  regenerate?: boolean;
}): { study: StudyDetail; allMemories: MemoryItem[] } {
  const data = readRawWorkspace();
  const now = new Date().toISOString();
  let study = opts.studyId ? data.studies.find((s) => s.id === opts.studyId) : undefined;

  if (!study) {
    const titleSource = opts.prompt || opts.attachments[0]?.name || "Study Session";
    study = {
      id: uid("study"),
      title: makeStudyTitle(titleSource),
      topic: opts.prompt.slice(0, 240),
      mode: opts.mode,
      level: "",
      goal: "",
      pinned: false,
      messageCount: 0,
      sourceCount: 0,
      createdAt: now,
      updatedAt: now,
      messages: [],
      sources: [],
      memory: [],
    };
    data.studies.unshift(study);
  } else {
    if (study.title === "New Study" && opts.prompt.trim()) {
      study.title = makeStudyTitle(opts.prompt);
    }
    if (!study.topic && opts.prompt.trim()) {
      study.topic = opts.prompt.slice(0, 240);
    }
    study.mode = opts.mode;
    study.updatedAt = now;
  }

  for (const att of opts.attachments) {
    if (att.textExcerpt && att.textExcerpt.trim()) {
      const trimmed = att.textExcerpt.slice(0, 40000);
      study.sources.unshift({
        id: uid("src"),
        studyId: study.id,
        title: att.name || "Attached Note",
        content: trimmed,
        charCount: trimmed.length,
        createdAt: now,
      });
    }
  }

  if (opts.regenerate) {
    const last = study.messages[study.messages.length - 1];
    if (last && last.role === "assistant") {
      study.messages.pop();
    }
  } else {
    study.messages.push({
      id: uid("msg"),
      studyId: study.id,
      role: "user",
      content: opts.prompt || `Attached: ${opts.attachments.map((a) => a.name).join(", ")}`,
      model: opts.modelId,
      attachments: opts.attachments,
      stats: null,
      createdAt: now,
    });
  }

  study.messageCount = study.messages.length;
  study.sourceCount = study.sources.length;
  writeRawWorkspace(data);

  return {
    study: structuredClone(study),
    allMemories: [...data.memory],
  };
}

export function saveAssistantTurnInStudy(opts: {
  studyId: string;
  content: string;
  modelId: string;
  stats: ChatMessage["stats"];
  interrupted?: boolean;
}): ChatMessage {
  const data = readRawWorkspace();
  const now = new Date().toISOString();
  const study = data.studies.find((s) => s.id === opts.studyId);

  const msg: ChatMessage = {
    id: uid("msg"),
    studyId: opts.studyId,
    role: "assistant",
    content: opts.content,
    model: opts.modelId,
    attachments: [],
    stats: opts.stats,
    createdAt: now,
    ...(opts.interrupted ? { interrupted: true } : {}),
  };

  if (study) {
    study.messages.push(msg);
    study.messageCount = study.messages.length;
    study.updatedAt = now;
    writeRawWorkspace(data);
  }

  return msg;
}

export function addLocalSourceDoc(studyId: string, title: string, content: string): SourceDocument {
  const data = readRawWorkspace();
  const now = new Date().toISOString();
  const trimmed = content.trim().slice(0, 50000);

  const doc: SourceDocument = {
    id: uid("src"),
    studyId,
    title: title.trim().slice(0, 120) || "Course Notes",
    content: trimmed,
    charCount: trimmed.length,
    createdAt: now,
  };

  const study = data.studies.find((s) => s.id === studyId);
  if (study) {
    study.sources.unshift(doc);
    study.sourceCount = study.sources.length;
    study.updatedAt = now;
    writeRawWorkspace(data);
  }

  return doc;
}

export function deleteLocalSourceDoc(studyId: string, sourceId: string): void {
  const data = readRawWorkspace();
  const study = data.studies.find((s) => s.id === studyId);
  if (study) {
    study.sources = study.sources.filter((s) => s.id !== sourceId);
    study.sourceCount = study.sources.length;
    writeRawWorkspace(data);
  }
}

export function addLocalMemoryItem(opts: {
  studyId: string | null;
  kind: MemoryKind;
  text: string;
  source?: "student" | "tutor" | "auto";
}): MemoryItem {
  const data = readRawWorkspace();
  const now = new Date().toISOString();

  const item: MemoryItem = {
    id: uid("mem"),
    studyId: opts.studyId,
    kind: opts.kind,
    text: opts.text.trim().slice(0, 360),
    source: opts.source ?? "student",
    settled: opts.kind === "known",
    reviews: 0,
    nextReviewAt: now,
    createdAt: now,
  };

  data.memory.unshift(item);
  writeRawWorkspace(data);
  return item;
}

export function updateLocalMemoryItem(
  id: string,
  patch: { settled?: boolean; markReviewed?: boolean; kind?: MemoryKind; text?: string }
): MemoryItem | null {
  const data = readRawWorkspace();
  const target = data.memory.find((m) => m.id === id);
  if (!target) return null;

  if (typeof patch.settled === "boolean") target.settled = patch.settled;
  if (patch.markReviewed) {
    target.reviews += 1;
    const daysOut = target.settled ? Math.min(30, Math.pow(2, target.reviews + 1)) : 1;
    target.nextReviewAt = new Date(Date.now() + daysOut * 86400 * 1000).toISOString();
  }
  if (patch.kind) target.kind = patch.kind;
  if (typeof patch.text === "string" && patch.text.trim()) {
    target.text = patch.text.trim().slice(0, 360);
  }

  writeRawWorkspace(data);
  return { ...target };
}

export function deleteLocalMemoryItem(id: string): void {
  const data = readRawWorkspace();
  data.memory = data.memory.filter((m) => m.id !== id);
  writeRawWorkspace(data);
}

export function exportWorkspaceBackup(): string {
  const data = readRawWorkspace();
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: "Doraemon",
      workspace: data,
    },
    null,
    2
  );
}

export function importWorkspaceBackup(rawJson: string): {
  settings: WorkspaceSettings;
  studies: StudySummary[];
  memory: MemoryItem[];
} {
  const parsed = JSON.parse(rawJson) as { workspace?: Partial<PersistedWorkspaceData> };
  const incoming = parsed?.workspace ?? (parsed as Partial<PersistedWorkspaceData>);
  if (!incoming || typeof incoming !== "object" || !Array.isArray(incoming.studies)) {
    throw new Error("That file is not a valid Doraemon workspace backup.");
  }

  const current = readRawWorkspace();
  const mergedMap = new Map<string, StudyDetail>();
  for (const s of incoming.studies) {
    if (s && typeof s.id === "string") mergedMap.set(s.id, s);
  }
  for (const s of current.studies) {
    if (!mergedMap.has(s.id)) mergedMap.set(s.id, s);
  }

  const memMap = new Map<string, MemoryItem>();
  for (const m of Array.isArray(incoming.memory) ? incoming.memory : []) {
    if (m && typeof m.id === "string") memMap.set(m.id, m);
  }
  for (const m of current.memory) {
    if (!memMap.has(m.id)) memMap.set(m.id, m);
  }

  const next: PersistedWorkspaceData = {
    ...current,
    displayName: incoming.displayName || current.displayName,
    theme: (incoming.theme as ThemeId) || current.theme,
    studies: Array.from(mergedMap.values()),
    memory: Array.from(memMap.values()),
  };

  writeRawWorkspace(next);
  return loadLocalWorkspace();
}
