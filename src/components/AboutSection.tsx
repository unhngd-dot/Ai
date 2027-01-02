import { ExternalLink, KeyRound, ShieldCheck } from "lucide-react";
import { DoraemonCharacter } from "./doraemon/DoraemonCharacter";
import { formatAppVersion } from "@/lib/version";

export interface AboutSectionProps {
  version: string;
  onOpenModelPicker: () => void;
}

export function AboutSection({ version, onOpenModelPicker }: AboutSectionProps) {
  const cardStyle = {
    background: "var(--bg-elevated)",
    borderColor: "var(--border-subtle)",
  } as const;

  return (
    <div className="space-y-4" aria-labelledby="about-doraemon-heading">
      <section className="rounded-[14px] border p-4 shadow-[var(--shadow-card)]" style={cardStyle}>
        <div className="flex items-center gap-3">
          <span
            className="inline-flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border"
            style={{ background: "var(--bg-subtle)", borderColor: "var(--border-subtle)" }}
          >
            <DoraemonCharacter avatarOnly size={42} />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em]" style={{ color: "var(--text-muted)" }}>
              About this app
            </p>
            <h4
              id="about-doraemon-heading"
              className="mt-1 text-[14px] font-extrabold tracking-tight"
              style={{ color: "var(--text-primary)" }}
            >
              A little study room by @unhngd
            </h4>
          </div>
        </div>

        <p className="mt-3 text-[12.5px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          Doraemon here! This unofficial fan-made app was made by{" "}
          <a
            href="https://t.me/unhngd"
            target="_blank"
            rel="noreferrer noopener"
            className="font-bold underline decoration-1 underline-offset-2"
            style={{ color: "var(--accent-text)" }}
          >
            @unhngd on Telegram
          </a>
          .
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span
            className="rounded-full px-2.5 py-1 font-mono text-[10.5px] font-bold"
            style={{ background: "var(--dora-blue-soft)", color: "var(--accent-text)" }}
          >
            {formatAppVersion(version)}
          </span>
          <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            Your learning, kept close.
          </span>
        </div>
      </section>

      <section className="rounded-[14px] border p-4 shadow-[var(--shadow-card)]" style={cardStyle}>
        <div className="flex items-center gap-2">
          <KeyRound size={15} style={{ color: "var(--accent-text)" }} />
          <h4 className="text-[13px] font-extrabold" style={{ color: "var(--text-primary)" }}>
            How the API works
          </h4>
        </div>
        <p className="mt-2 text-[12px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          Doraemon is the interface, not the AI model. Pick a provider and model, then add your own API key. The app sends your prompt to that provider, and the provider returns the reply.
        </p>
        <p className="mt-2 text-[11.5px] leading-relaxed" style={{ color: "var(--text-muted)" }}>
          Browser keys are encrypted locally when supported; chats and notes stay in this workspace. Custom/Ollama can use a local endpoint instead. Keep your key private.
        </p>
        <button
          type="button"
          onClick={onOpenModelPicker}
          className="btn-primary mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-2xl py-2 text-[11.5px]"
        >
          <KeyRound size={13} />
          <span>API &amp; Models</span>
          <ExternalLink size={12} />
        </button>
      </section>

      <section className="rounded-[14px] border p-4 shadow-[var(--shadow-card)]" style={cardStyle}>
        <div className="flex items-center gap-2">
          <ShieldCheck size={15} style={{ color: "var(--accent-text)" }} />
          <h4 className="text-[13px] font-extrabold" style={{ color: "var(--text-primary)" }}>
            Unofficial fan project
          </h4>
        </div>
        <p className="mt-2 text-[11.5px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          Doraemon is a copyrighted character created by Fujiko F. Fujio. This app is not affiliated with or endorsed by the character&apos;s rightsholders. Doraemon and related characters, names, and marks belong to their respective owners.
        </p>
        <p className="mt-2 text-[11px] leading-relaxed" style={{ color: "var(--text-muted)" }}>
          Original app code and UI © @unhngd. All rights reserved. Third-party libraries remain under their respective licenses.
        </p>
      </section>
    </div>
  );
}
