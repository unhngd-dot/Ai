import { CapacitorHttp } from "@capacitor/core";
import { splitForSpeech, toSpeechText } from "../lib/speechText";
import { getProviderApiKey, hydrateBrowserKeys } from "../lib/storage";

const DORAEMON_VOICE_ID = "83db483434e2412099047e34c58fc53c";
const TTS_ENDPOINT = "https://api.fish.audio/v1/tts";

function getConfiguredServerUrl(): string {
  return String(import.meta.env.VITE_SERVER_URL || "").trim().replace(/\/+$/, "");
}

function getStoredAuthToken(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage?.getItem("fp_token")?.trim() || window.localStorage?.getItem("fp_token")?.trim() || "";
  } catch {
    return "";
  }
}

export function resolveVoiceTransport():
  | { kind: "proxy"; url: string; token: string }
  | { kind: "direct"; apiKey: string }
  | { kind: "none" } {
  const userFishKey = getProviderApiKey("fish");
  if (userFishKey) return { kind: "direct", apiKey: userFishKey };
  const serverUrl = getConfiguredServerUrl();
  const token = getStoredAuthToken();
  if (serverUrl) return { kind: "proxy", url: `${serverUrl}/api/tts`, token };
  return { kind: "none" };
}

// Short chunks keep every request quick and stay under the browser voice's
// per-utterance limit (long utterances get cut off on some platforms).
const CHUNK_CHARS = 240;

/* ------------------------------------------------------------------ *
 * Speaking state: the character's mouth listens to this.
 * ------------------------------------------------------------------ */
type SpeakingListener = (speaking: boolean) => void;
const speakingListeners = new Set<SpeakingListener>();
let speaking = false;

function setSpeaking(next: boolean) {
  if (speaking === next) return;
  speaking = next;
  speakingListeners.forEach((l) => l(next));
}

export function subscribeDoraemonSpeaking(listener: SpeakingListener): () => void {
  speakingListeners.add(listener);
  return () => {
    speakingListeners.delete(listener);
  };
}

export function isDoraemonSpeaking(): boolean {
  return speaking;
}

/* ------------------------------------------------------------------ *
 * Playback control. `session` changes on every start or stop, so an
 * old read-aloud can never continue after a newer one has begun.
 * ------------------------------------------------------------------ */
let session = 0;
let currentAudio: HTMLAudioElement | null = null;
// Settles whatever is currently playing (audio or browser voice) when stopped.
let settleCurrent: (() => void) | null = null;

function browserSynth(): SpeechSynthesis | null {
  return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
}

export function stopDoraemonSpeech() {
  session++;
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  browserSynth()?.cancel();
  const settle = settleCurrent;
  settleCurrent = null;
  settle?.();
  setSpeaking(false);
}

type Fetched = { ok: true; data: string } | { ok: false; reason: string };

/** Turns a voice HTTP failure into a sentence the user can act on. */
export function describeVoiceFailure(status: number, isProxy: boolean): string {
  if (status === 401 || status === 403) {
    return isProxy
      ? "Sign in again to use Doraemon's voice. Using your phone's voice instead."
      : "Fish rejected your voice key. Check it in Settings. Using your phone's voice instead.";
  }
  if (status === 503) return "Doraemon's voice isn't set up on the server. Using your phone's voice instead.";
  if (status === 0) return "Couldn't reach Doraemon's voice. Using your phone's voice instead.";
  return `Doraemon's voice failed (${status}). Using your phone's voice instead.`;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return dataUrl.slice(dataUrl.indexOf(",") + 1);
}

async function fetchSpeechChunk(text: string): Promise<string> {
  await hydrateBrowserKeys();
  const transport = resolveVoiceTransport();
  if (transport.kind === "none") throw new Error("Voice proxy not configured");

  const isProxy = transport.kind === "proxy";
  const headers: Record<string, string> = isProxy
    ? {
        ...(transport.token ? { Authorization: `Bearer ${transport.token}` } : {}),
        "Content-Type": "application/json",
      }
    : {
        Authorization: `Bearer ${transport.apiKey}`,
        "Content-Type": "application/json",
        model: "s2.1-pro-free",
      };

  let response: Awaited<ReturnType<typeof CapacitorHttp.post>>;
  try {
    response = await CapacitorHttp.post({
    url: isProxy ? transport.url : TTS_ENDPOINT,
    headers,
    data: {
      text,
      reference_id: DORAEMON_VOICE_ID,
      format: "mp3",
    },
    responseType: "blob",
    });
  } catch {
    throw new VoiceFailure(describeVoiceFailure(0, isProxy));
  }

  if (response.status !== 200 || !response.data) {
    throw new VoiceFailure(describeVoiceFailure(response.status, isProxy));
  }
  const data: unknown = response.data;
  if (typeof data === "string") return data;
  if (data instanceof Blob) return blobToBase64(data);
  throw new Error("Unexpected voice response");
}

class VoiceFailure extends Error {}

/** Start fetching a chunk now so it is ready the moment the previous one ends. */
function prefetch(text: string): Promise<Fetched> {
  return fetchSpeechChunk(text).then(
    (data) => ({ ok: true as const, data }),
    (err: unknown) => ({
      ok: false as const,
      reason: err instanceof VoiceFailure ? err.message : describeVoiceFailure(0, false),
    }),
  );
}

/** Resolves true when the clip finishes, false if it was stopped or failed. */
function playChunk(base64Mp3: string): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const audio = new Audio(`data:audio/mp3;base64,${base64Mp3}`);
    currentAudio = audio;
    const finish = (ok: boolean) => {
      if (currentAudio === audio) currentAudio = null;
      if (settleCurrent === stop) settleCurrent = null;
      resolve(ok);
    };
    const stop = () => finish(false);
    settleCurrent = stop;
    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);
    audio.play().catch(() => finish(false));
  });
}

/** Browser voice fallback for one chunk. Resolves when it ends, fails, or times out. */
function speakWithBrowserVoice(text: string): Promise<void> {
  const synth = browserSynth();
  if (!synth || typeof SpeechSynthesisUtterance === "undefined") return Promise.resolve();

  return new Promise<void>((resolve) => {
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.98;
    // Some engines never fire `onend` (e.g. when paused), so cap the wait.
    const guard = setTimeout(done, text.length * 90 + 2000);
    function done() {
      clearTimeout(guard);
      if (settleCurrent === cancel) settleCurrent = null;
      resolve();
    }
    const cancel = () => {
      synth!.cancel();
      done();
    };
    utter.onend = done;
    utter.onerror = done;
    settleCurrent = cancel;
    synth.resume();
    synth.speak(utter);
  });
}

/**
 * Reads the whole reply aloud. Chunks are fetched ahead of playback so the
 * voice doesn't pause between sentences. If a voice request fails, the rest of
 * the reply continues with the browser voice from that point, so nothing is
 * re-read and nothing is dropped.
 */
export async function speakAsDoraemon(
  rawText: string,
  onEnd?: () => void,
  onNotice?: (message: string) => void,
) {
  stopDoraemonSpeech();
  const id = session;
  const live = () => id === session;

  const chunks = splitForSpeech(toSpeechText(rawText), CHUNK_CHARS);
  if (!chunks.length) {
    onEnd?.();
    return;
  }

  // Tell the user at most once per reply why Doraemon's own voice isn't used.
  let noticed = false;
  const notify = (message: string) => {
    if (noticed || !live()) return;
    noticed = true;
    onNotice?.(message);
  };

  setSpeaking(true);
  await hydrateBrowserKeys();
  if (!live()) return;

  const transport = resolveVoiceTransport();
  if (transport.kind === "none") {
    notify("Doraemon's voice needs a Fish key in Settings or a server. Using your phone's voice instead.");
  }
  let next: Promise<Fetched> | null = transport.kind !== "none" ? prefetch(chunks[0]) : null;

  for (let i = 0; i < chunks.length && live(); i++) {
    let played = false;

    if (next) {
      const res = await next;
      next = null;
      if (!live()) break;
      if (res.ok) {
        next = i + 1 < chunks.length ? prefetch(chunks[i + 1]) : null;
        played = await playChunk(res.data);
      } else {
        notify(res.reason);
      }
      // If the voice request failed, `next` stays null and the rest use the browser voice.
    }

    if (!played && live()) {
      if (!browserSynth()) {
        notify("This device has no read-aloud voice.");
        break;
      }
      await speakWithBrowserVoice(chunks[i]);
    }
  }

  if (live()) {
    setSpeaking(false);
    onEnd?.();
  }
}
