import { CapacitorHttp } from "@capacitor/core";
import { splitForSpeech, toSpeechText } from "../lib/speechText";

const FISH_API_KEY = import.meta.env.VITE_FISH_API_KEY;
const DORAEMON_VOICE_ID = "83db483434e2412099047e34c58fc53c";
const TTS_ENDPOINT = "https://" + "api." + "fish.audio/v1/tts";

let currentAudio: HTMLAudioElement | null = null;
// Bumped on every stop so an in-flight chunked read-aloud stops at the next boundary.
let playbackGeneration = 0;
// Settles the chunk currently playing, so a stopped read-aloud never leaves a pending promise.
let settleCurrentChunk: (() => void) | null = null;

export function stopDoraemonSpeech() {
  playbackGeneration++;
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  settleCurrentChunk?.();
  settleCurrentChunk = null;
}

async function fetchSpeechChunk(text: string): Promise<string> {
  const response = await CapacitorHttp.post({
    url: TTS_ENDPOINT,
    headers: {
      "Authorization": `Bearer ${FISH_API_KEY}`,
      "Content-Type": "application/json",
      "model": "s2.1-pro-free",
    },
    data: {
      text,
      reference_id: DORAEMON_VOICE_ID,
      format: "mp3",
    },
    responseType: "blob",
  });

  if (response.status !== 200 || !response.data) {
    throw new Error(`Voice error: ${response.status}`);
  }
  return response.data as string;
}

function playChunk(base64Mp3: string): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const audio = new Audio(`data:audio/mp3;base64,${base64Mp3}`);
    currentAudio = audio;
    settleCurrentChunk = resolve;
    audio.onended = () => {
      if (currentAudio === audio) currentAudio = null;
      settleCurrentChunk = null;
      resolve();
    };
    audio.onerror = () => {
      settleCurrentChunk = null;
      reject(new Error("Audio playback failed"));
    };
    audio.play().catch((err) => {
      settleCurrentChunk = null;
      reject(err);
    });
  });
}

/**
 * Reads the whole reply, in sentence-sized chunks, so long answers and
 * equations are not cut off. Equations are spoken in words.
 */
export async function speakAsDoraemon(rawText: string, onEnd?: () => void) {
  stopDoraemonSpeech();
  const generation = playbackGeneration;

  if (!FISH_API_KEY) {
    throw new Error("Missing VITE_FISH_API_KEY");
  }

  const chunks = splitForSpeech(toSpeechText(rawText));
  if (!chunks.length) {
    onEnd?.();
    return;
  }

  for (const chunk of chunks) {
    if (generation !== playbackGeneration) return;
    const audioData = await fetchSpeechChunk(chunk);
    if (generation !== playbackGeneration) return;
    await playChunk(audioData);
  }

  if (generation === playbackGeneration) {
    currentAudio = null;
    onEnd?.();
  }
}
