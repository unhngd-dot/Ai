export interface ProviderModel {
  id: string;
  label: string;
  badge?: string;
}

export interface ProviderDefinition {
  id: string;
  name: string;
  shortName: string;
  subtitle: string;
  engine: "openai" | "anthropic" | "gemini";
  baseUrl: string;
  envKey?: string;
  needsKey: boolean;
  keyPlaceholder?: string;
  docsUrl?: string;
  supportsFetchModels: boolean;
  models: ProviderModel[];
}

export const AI_PROVIDERS: ProviderDefinition[] = [
  {
    id: "gemini",
    name: "Google Gemini",
    shortName: "Gemini",
    subtitle: "Free tier available · 1M context window for notes & textbooks",
    engine: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    envKey: "GEMINI_API_KEY",
    needsKey: true,
    keyPlaceholder: "AIzaSy...",
    docsUrl: "https://aistudio.google.com/app/apikey",
    supportsFetchModels: true,
    models: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", badge: "Popular · Free tier" },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", badge: "Deep Reasoning" },
      { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite", badge: "Fastest" },
      { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash", badge: "Reliable" },
      { id: "gemini-2.0-flash-lite", label: "Gemini 2.0 Flash Lite", badge: "Light" },
    ],
  },
  {
    id: "openai",
    name: "OpenAI",
    shortName: "OpenAI",
    subtitle: "GPT-4.1, GPT-4o & o-series reasoning models",
    engine: "openai",
    baseUrl: "https://api.openai.com/v1",
    envKey: "OPENAI_API_KEY",
    needsKey: true,
    keyPlaceholder: "sk-proj-...",
    docsUrl: "https://platform.openai.com/api-keys",
    supportsFetchModels: true,
    models: [
      { id: "gpt-4.1", label: "GPT-4.1", badge: "Flagship" },
      { id: "gpt-4.1-mini", label: "GPT-4.1 mini", badge: "Recommended" },
      { id: "gpt-4.1-nano", label: "GPT-4.1 nano", badge: "Fast & Cheap" },
      { id: "gpt-4o", label: "GPT-4o", badge: "Multimodal" },
      { id: "gpt-4o-mini", label: "GPT-4o mini", badge: "Fast" },
      { id: "o4-mini", label: "o4-mini", badge: "Reasoning" },
      { id: "o3-mini", label: "o3-mini", badge: "STEM" },
    ],
  },
  {
    id: "anthropic",
    name: "Anthropic Claude",
    shortName: "Claude",
    subtitle: "Claude 4 & 3.7 Sonnet — exceptional teaching & code clarity",
    engine: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    envKey: "ANTHROPIC_API_KEY",
    needsKey: true,
    keyPlaceholder: "sk-ant-api03-...",
    docsUrl: "https://console.anthropic.com/settings/keys",
    supportsFetchModels: true,
    models: [
      { id: "claude-sonnet-4-20250514", label: "Claude Sonnet 4", badge: "Flagship" },
      { id: "claude-3-7-sonnet-latest", label: "Claude 3.7 Sonnet", badge: "Reasoning" },
      { id: "claude-3-5-sonnet-latest", label: "Claude 3.5 Sonnet", badge: "Proven" },
      { id: "claude-3-5-haiku-latest", label: "Claude 3.5 Haiku", badge: "Fast" },
    ],
  },
  {
    id: "groq",
    name: "Groq",
    shortName: "Groq",
    subtitle: "Instant LPU streaming · Generous free developer tier",
    engine: "openai",
    baseUrl: "https://api.groq.com/openai/v1",
    envKey: "GROQ_API_KEY",
    needsKey: true,
    keyPlaceholder: "gsk_...",
    docsUrl: "https://console.groq.com/keys",
    supportsFetchModels: true,
    models: [
      { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B Versatile", badge: "Recommended" },
      { id: "meta-llama/llama-4-scout-17b-16e-instruct", label: "Llama 4 Scout 17B", badge: "Latest" },
      { id: "meta-llama/llama-4-maverick-17b-128e-instruct", label: "Llama 4 Maverick 17B", badge: "Smart" },
      { id: "deepseek-r1-distill-llama-70b", label: "DeepSeek R1 Distill 70B", badge: "Reasoning" },
      { id: "qwen-qwq-32b", label: "Qwen QwQ 32B", badge: "Math" },
      { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant", badge: "Ultra-fast" },
    ],
  },
  {
    id: "nvidia",
    name: "NVIDIA NIM",
    shortName: "NVIDIA",
    subtitle: "Free frontier Kimi K3.1 Pro, Nemotron 550B & DeepSeek via https://nvidia.com",
    engine: "openai",
    baseUrl: [\"https:/\", \"https://nvidia.com\", \"v1\"].join(\"/\"),
    envKey: "NVIDIA_API_KEY",
    needsKey: true,
    keyPlaceholder: "nvapi-...",
    docsUrl: "https://nvidia.com",
    supportsFetchModels: true,
    models: [
      { id: "moonshotai/kimi-k3.1-pro", label: "Kimi K3.1 Pro", badge: "Free Flagship" },
      { id: "nvidia/nemotron-3-ultra-550b-a55b", label: "Nemotron 3 Ultra 550B", badge: "Free Reasoning" },
      { id: "deepseek-ai/deepseek-v4.1-flash", label: "DeepSeek V4.1 Flash", badge: "Free Fast" },
    ],
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    shortName: "OpenRouter",
    subtitle: "One key for 300+ models including free DeepSeek, Qwen & Llama",
    engine: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    envKey: "OPENROUTER_API_KEY",
    needsKey: true,
    keyPlaceholder: "sk-or-v1-...",
    docsUrl: "https://openrouter.ai/keys",
    supportsFetchModels: true,
    models: [
      { id: "z-ai/glm-5.3:free", label: "GLM 5.3 (Free)", badge: "Top Free" },
      { id: "nvidia/nemotron-3-ultra-550b-a55b:free", label: "Nemotron 3 Ultra 550B (Free)", badge: "Free" },
      { id: "deepseek/deepseek-chat-v3-0324:free", label: "DeepSeek V3 (Free)", badge: "Free" },
      { id: "deepseek/deepseek-r1:free", label: "DeepSeek R1 (Free)", badge: "Free · Reasoning" },
      { id: "meta-llama/llama-3.3-70b-instruct:free", label: "Llama 3.3 70B (Free)", badge: "Free" },
      { id: "google/gemini-2.5-flash-preview", label: "Gemini 2.5 Flash", badge: "Fast" },
      { id: "anthropic/claude-sonnet-4", label: "Claude Sonnet 4", badge: "Top Tier" },
      { id: "openai/gpt-4.1-mini", label: "GPT-4.1 mini", badge: "Balanced" },
      { id: "qwen/qwen-2.5-72b-instruct", label: "Qwen 2.5 72B", badge: "Strong" },
    ],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    shortName: "DeepSeek",
    subtitle: "DeepSeek V3 & R1 — powerhouse math, logic & coding",
    engine: "openai",
    baseUrl: "https://api.deepseek.com/v1",
    envKey: "DEEPSEEK_API_KEY",
    needsKey: true,
    keyPlaceholder: "sk-...",
    docsUrl: "https://platform.deepseek.com/api_keys",
    supportsFetchModels: true,
    models: [
      { id: "deepseek-chat", label: "DeepSeek V3 (Chat)", badge: "Recommended" },
      { id: "deepseek-reasoner", label: "DeepSeek R1 (Reasoner)", badge: "Deep Math" },
    ],
  },
  {
    id: "mistral",
    name: "Mistral AI",
    shortName: "Mistral",
    subtitle: "Mistral Large, Small & Codestral · Free La Plateforme tier",
    engine: "openai",
    baseUrl: "https://api.mistral.ai/v1",
    envKey: "MISTRAL_API_KEY",
    needsKey: true,
    keyPlaceholder: "Mistral API key...",
    docsUrl: "https://console.mistral.ai/api-keys",
    supportsFetchModels: true,
    models: [
      { id: "mistral-small-latest", label: "Mistral Small Latest", badge: "Recommended" },
      { id: "mistral-large-latest", label: "Mistral Large Latest", badge: "Flagship" },
      { id: "codestral-latest", label: "Codestral Latest", badge: "Code" },
      { id: "pixtral-large-latest", label: "Pixtral Large", badge: "Vision" },
    ],
  },
  {
    id: "xai",
    name: "xAI Grok",
    shortName: "xAI",
    subtitle: "Grok 3 & Grok 3 Mini reasoning over /v1/chat/completions",
    engine: "openai",
    baseUrl: "https://api.x.ai/v1",
    envKey: "XAI_API_KEY",
    needsKey: true,
    keyPlaceholder: "xai-...",
    docsUrl: "https://console.x.ai/",
    supportsFetchModels: true,
    models: [
      { id: "grok-3", label: "Grok 3", badge: "Flagship" },
      { id: "grok-3-mini", label: "Grok 3 Mini", badge: "Fast Reasoning" },
      { id: "grok-2-latest", label: "Grok 2", badge: "Balanced" },
    ],
  },
  {
    id: "custom",
    name: "Custom / Ollama",
    shortName: "Custom",
    subtitle: "Ollama, LM Studio, Together, Cerebras, Fireworks or vLLM",
    engine: "openai",
    baseUrl: "http://localhost:11434/v1",
    needsKey: false,
    keyPlaceholder: "Optional Bearer token...",
    supportsFetchModels: true,
    models: [
      { id: "llama3.2", label: "llama3.2 (Ollama)", badge: "Local" },
      { id: "qwen2.5:14b", label: "qwen2.5:14b (Ollama)", badge: "Local" },
      { id: "deepseek-r1:8b", label: "deepseek-r1:8b (Ollama)", badge: "Local" },
      { id: "gemma3:12b", label: "gemma3:12b (Ollama)", badge: "Local" },
    ],
  },
];

export function getProvider(id?: string): ProviderDefinition {
  return AI_PROVIDERS.find((p) => p.id === id) ?? AI_PROVIDERS[0];
}

export { buildDoraemonSystemPrompt } from "./prompt";
