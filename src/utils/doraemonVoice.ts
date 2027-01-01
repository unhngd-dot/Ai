import { CapacitorHttp } from '@capacitor/core';

const FISH_API_KEY = import.meta.env.VITE_FISH_API_KEY;
const DORAEMON_VOICE_ID = "83db483434e2412099047e34c58fc53c";
const TTS_ENDPOINT = "https://" + "api." + "fish.audio/v1/tts";

let currentAudio: HTMLAudioElement | null = null;

export function stopDoraemonSpeech() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
}

export async function speakAsDoraemon(rawText: string, onEnd?: () => void) {
  stopDoraemonSpeech();

  if (!FISH_API_KEY) {
    throw new Error("Missing VITE_FISH_API_KEY");
  }

  const cleanText = rawText
    .replace(/\[[^\]]*\]/g, " figure ")
    .replace(/[*#_`~>$]/g, "")
    .slice(0, 480);

  const response = await CapacitorHttp.post({
    url: TTS_ENDPOINT,
    headers: {
      "Authorization": `Bearer ${FISH_API_KEY}`,
      "Content-Type": "application/json",
      "model": "s2.1-pro-free",
    },
    data: {
      text: cleanText,
      reference_id: DORAEMON_VOICE_ID,
      format: "mp3",
    },
    responseType: "blob",
  });

  if (response.status !== 200 || !response.data) {
    throw new Error(`Voice error: ${response.status}`);
  }

  const audioSrc = `data:audio/mp3;base64,${response.data}`;
  const audio = new Audio(audioSrc);
  currentAudio = audio;
  audio.onended = () => {
    currentAudio = null;
    onEnd?.();
  };
  await audio.play();
}
