import { useEffect, useState } from "react";
import { ArrowUpRight, Cat, KeyRound, MessageCircle, Sparkles } from "lucide-react";
import { APP_NAME, ABOUT_MIKO, CAT_NAME, CREATOR_HANDLE, INTRO_LINE, INTRO_SUB } from "../lib/brand";
import { getCurrentAppVersion } from "../lib/appVersion";
import { CatMascot } from "./CatMascot";

export default function AboutPanel() {
  const [version, setVersion] = useState("");

  useEffect(() => {
    void getCurrentAppVersion().then(setVersion);
  }, []);

  return (
    <div className="thin flex-1 overflow-y-auto p-4">
      <div className="mb-4 flex justify-center">
        <CatMascot mood="happy" size={132} />
      </div>

      <div className="text-center">
        <div className="smallcaps text-accent">About {APP_NAME}</div>
        <h2 className="display mt-1.5 text-[19px] text-ink">{INTRO_LINE}</h2>
        <p className="mx-auto mt-1.5 max-w-[34ch] text-[13px] leading-relaxed text-ink2">{INTRO_SUB}</p>
      </div>

      <div className="my-5 h-px" style={{ background: "var(--line)" }} />

      {/* About Miko */}
      <section className="sheet mb-4 p-3.5">
        <div className="mb-2 flex items-center gap-2">
          <Cat size={14} className="text-accent" />
          <span className="smallcaps text-ink3">About {CAT_NAME}</span>
        </div>
        <p className="text-[12.5px] leading-[1.75] text-ink2">{ABOUT_MIKO}</p>
      </section>

      {/* Creator / Telegram */}
      <section className="sheet mb-4 p-3.5">
        <div className="mb-2 flex items-center gap-2">
          <MessageCircle size={14} className="text-accent2" />
          <span className="smallcaps text-ink3">Made by</span>
        </div>
        <a
          href={`https://t.me/${CREATOR_HANDLE.slice(1)}`}
          target="_blank"
          rel="noreferrer"
          className="focus-ring group inline-flex items-center gap-1.5 rounded-md border border-line bg-paper2 px-3 py-1.5 font-mono text-[13px] text-ink hover:border-accent hover:text-accent"
        >
          {CREATOR_HANDLE}
          <ArrowUpRight size={13} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </a>
        <p className="mt-2 text-[11.5px] leading-relaxed text-ink3">
          Reach out on Telegram with feedback, ideas, or if you want to say hi to {CAT_NAME}.
        </p>
      </section>

      {/* How the app & API work */}
      <section className="sheet mb-4 p-3.5">
        <div className="mb-2 flex items-center gap-2">
          <Sparkles size={14} className="text-accent3" />
          <span className="smallcaps text-ink3">How {APP_NAME} works</span>
        </div>
        <div className="space-y-2.5 text-[12.5px] leading-[1.7] text-ink2">
          <p>
            {CAT_NAME} teaches from first principles: she checks what you already know, explains <em>why</em> a thing
            exists before showing the formula, gives one idea at a time, and stops with a single question until you
            answer. She remembers your gaps, misconceptions, and your course's notation across studies.
          </p>
          <p>
            You can paste lecture notes or upload a PDF and she'll follow your course's exact terminology — and tell
            you if the notes contain an error. She also draws live plots, diagrams, and typeset maths when a picture
            helps.
          </p>
        </div>
      </section>

      <section className="sheet p-3.5">
        <div className="mb-2 flex items-center gap-2">
          <KeyRound size={14} className="text-accent2" />
          <span className="smallcaps text-ink3">How the API works</span>
        </div>
        <div className="space-y-2.5 text-[12.5px] leading-[1.7] text-ink2">
          <p>
            <strong>Bring your own key.</strong> Add an API key from OpenAI, Anthropic, Google Gemini, Groq,
            OpenRouter, DeepSeek, Mistral, or a local Ollama / custom endpoint in <em>Margin → API</em>. Your key is
            encrypted with AES-256-GCM on the server (or kept only in this browser when running standalone), and never
            included in cloud backups.
          </p>
          <p>
            Every message you send goes straight to the model you picked with your study history, memory notes, and
            uploaded material included as context. Replies stream back token by token, and {CAT_NAME}'s animations react
            as she thinks, writes, and waits for your answer.
          </p>
          <p>
            <strong>No key yet?</strong> {CAT_NAME} still runs in local rehearsal mode so you can explore the interface,
            math, plots, diagrams, and themes — then paste a key whenever you're ready for live tutoring.
          </p>
        </div>
      </section>

      <p className="mt-5 text-center font-mono text-[10.5px] text-ink3">
        {APP_NAME} · {CAT_NAME} · by {CREATOR_HANDLE}
      </p>
      {version && <p className="mt-1 text-center font-mono text-[10px] text-ink3">v{version}</p>}
      <p className="mt-1 text-center font-mono text-[10px] text-ink3">
        © {new Date().getFullYear()} {CREATOR_HANDLE}. All rights reserved.
      </p>
    </div>
  );
}
