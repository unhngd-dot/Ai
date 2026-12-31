import assert from "node:assert/strict";
import { test } from "node:test";
import { providerRequest, reasoningModel } from "./providers.js";

const baseArgs = {
  providerId: "openai",
  model: "gpt-5.2",
  key: "sk-test",
  messages: [{ role: "user", content: "hi" }],
  systemPrompt: "",
  temperature: 0.6,
  topP: 1,
  maxTokens: 100,
  stream: false,
};

test("reasoningModel handles vendor prefixes and chat variants", () => {
  assert.equal(reasoningModel("gpt-5.2"), true);
  assert.equal(reasoningModel("openai/gpt-5.2"), true);
  assert.equal(reasoningModel("o3-mini"), true);
  assert.equal(reasoningModel("gpt-5-chat-latest"), false);
  assert.equal(reasoningModel("openai/gpt-oss-120b"), false);
  assert.equal(reasoningModel("gpt-4o"), false);
  assert.equal(reasoningModel(""), false);
});

test("reasoning models get max_completion_tokens and no sampling params", () => {
  const { body } = providerRequest(baseArgs);
  assert.equal(body.max_completion_tokens, 100);
  assert.equal("max_tokens" in body, false);
  assert.equal("temperature" in body, false);
  assert.equal("top_p" in body, false);
});

test("prefixed reasoning ids via OpenRouter are classified too", () => {
  const { body } = providerRequest({ ...baseArgs, providerId: "openrouter", model: "openai/gpt-5.2" });
  assert.equal(body.max_completion_tokens, 100);
  assert.equal("temperature" in body, false);
});

test("chat models keep temperature/top_p and max_tokens", () => {
  const { body } = providerRequest({ ...baseArgs, model: "gpt-4o" });
  assert.equal(body.max_tokens, 100);
  assert.equal(body.temperature, 0.6);
  assert.equal(body.top_p, 1);
});
