import { ArrowUpRight, Cat, KeyRound, MessageCircle, RefreshCw, Sparkles } from "lucide-react";
import { APP_NAME, ABOUT_DORAEMON, CAT_NAME, CREATOR_HANDLE, INTRO_LINE, INTRO_SUB } from "../lib/brand";
import { formatAppVersion } from "../lib/version";
import { CatMascot } from "./CatMascot";
import { Btn } from "./ui";
import { useUpdates } from "./UpdateChecker";

export default function AboutPanel() {
  const {
    currentVersion,
    currentBuild,
    release,
    checking,
    checked,
    downloading,
    error,
    unavailable,
    checkForUpdates,
  } = useUpdates();

  const updateStatus = downloading
    ? "Downloading the update…"
    : release
      ? "A new version is ready."
      : checking
        ? "Checking for updates…"
        : unavailable
        ? "Update checks are unavailable for this build."
        : checked
          ? "You’re up to date."
          : "Updates are checked when Doraemon opens.";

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

      {/* About Doraemon */}
      <section className="sheet mb-4 p-3.5">
        <div className="mb-2 flex items-center gap-2">
          <Cat size={14} className="text-accent" />
          <span className="smallcaps text-ink3">About {CAT_NAME}</span>
        </div>
        <p className="text-[12.5px] leading-[1.75] text-ink2">{ABOUT_DORAEMON}</p>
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
            {CAT_NAME} teaches from first principles: he checks what you already know, explains <em>why</em> a thing
            exists before showing the formula, gives one idea at a time, and stops with a single question until you
            answer. He remembers your gaps, misconceptions, and your course's notation across studies.
          </p>
          <p>
            You can paste lecture notes or upload a PDF and he’ll follow your course's exact terminology — and tell
            you if the notes contain an error. He also draws live plots, diagrams, and typeset maths when a picture
            helps.
          </p>
        </div>
      </section>

      <section className="sheet mb-4 p-3.5">
        <div className="mb-2 flex items-center gap-2">
          <KeyRound size={14} className="text-accent2" />
          <span className="smallcaps text-ink3">How the API works</span>
        </div>
        <div className="space-y-2.5 text-[12.5px] leading-[1.7] text-ink2">
          <p>
            <strong>Bring your own key.</strong> Add an API key from OpenAI, Anthropic, Google Gemini, Groq,
            OpenRouter, DeepSeek, Mistral, or a local Ollama / custom endpoint in <em>Pocket → API</em>. Your key is
            encrypted with AES-256-GCM on the server (or kept only in this browser when running standalone), and never
            included in cloud backups.
          </p>
          <p>
            Every message you send goes straight to the model you picked with your study history, memory notes, and
            uploaded material included as context. Replies stream back token by token, and {CAT_NAME}'s animations react
            as he thinks, writes, and waits for your answer.
          </p>
          <p>
            <strong>No key yet?</strong> Open <em>Pocket → API</em> to connect a provider. Doraemon only returns tutoring
            answers after a real API connection is configured.
          </p>
        </div>
      </section>

      <section className="sheet mb-4 p-3.5" aria-label="App updates">
        <div className="mb-2 flex items-center gap-2">
          <RefreshCw size={14} className="text-accent2" />
          <span className="smallcaps text-ink3">Updates</span>
        </div>
        <div className="space-y-2 text-[12.5px] leading-relaxed text-ink2">
          <p className="font-mono text-[11px] text-ink">
            {formatAppVersion(currentVersion)}
            {currentBuild ? ` · build ${currentBuild}` : ""}
          </p>
          <p aria-live="polite">{updateStatus}</p>
          {error && <p role="alert" className="text-[12px] text-err">{error}</p>}
          {unavailable && !error && (
            <p className="text-[11px] leading-relaxed text-ink3">
              This build can’t see GitHub releases (the repository is private), so it can’t auto-update yet.
            </p>
          )}
          <Btn
            size="sm"
            variant="outline"
            onClick={() => void checkForUpdates()}
            disabled={checking || downloading}
          >
            <RefreshCw size={13} className={checking ? "animate-spin" : ""} />
            {checking ? "Checking…" : "Check for updates"}
          </Btn>
        </div>
      </section>

      <section className="sheet p-3.5" aria-label="Copyright and notices">
        <div className="mb-2">
          <span className="smallcaps text-ink3">Copyright & notices</span>
        </div>
        <div className="space-y-2 text-[12px] leading-relaxed text-ink2">
          <p>Copyright © {new Date().getFullYear()} {CREATOR_HANDLE}. All rights reserved.</p>
          <p>
            Third-party libraries, fonts, and artwork remain the property of their respective owners and are used under
            their respective licenses. See NOTICE for the project notice.
          </p>
        </div>
      </section>

      <p className="mt-5 text-center font-mono text-[10.5px] text-ink3">
        {APP_NAME} · {CAT_NAME} · by {CREATOR_HANDLE}
      </p>
    </div>
  );
}
