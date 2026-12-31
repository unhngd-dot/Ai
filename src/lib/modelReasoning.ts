/**
 * Detects OpenAI-style reasoning models, which reject temperature/top_p
 * (only provider defaults are allowed) and expect `max_completion_tokens`
 * instead of `max_tokens`.
 *
 * Vendor-prefixed ids from aggregators must work ("openai/gpt-5.2" via
 * OpenRouter), while chat variants that do accept sampling parameters
 * ("gpt-5-chat-latest") and open-weight "gpt-oss" models must not match.
 * Keep in sync with `reasoningModel()` in server/providers.js.
 */
export function isReasoningModel(model: string | undefined | null): boolean {
  if (!model) return false;
  const bare = model.trim().toLowerCase().split("/").pop() ?? "";
  if (!bare) return false;
  if (/^gpt-oss(?:\b|-)/.test(bare)) return false;
  if (/^gpt-\d+-chat(?:\b|-)/.test(bare)) return false;
  if (/^o\d/.test(bare)) return true;
  if (/^gpt-[5-9](?:\.|-|$)/.test(bare)) return true;
  return false;
}
