import type {
  ChatMessage,
  MemoryItem,
  SourceDocument,
  StudySummary,
  WorkspaceSettings,
} from "./types";

/**
 * Deterministic, localStorage-free workspace used only by `?demo=app`.
 * Lets you review the real UI — landing, conversation, figures, Pocket,
 * model picker, themes — without an API key or touching saved data.
 */
export const DEMO_STUDY_ID = "demo-study-derivatives";
export const DEMO_SECOND_STUDY_ID = "demo-study-orbits";

const now = new Date("2027-01-02T10:20:00.000Z").getTime();
const iso = (offsetMinutes: number) => new Date(now + offsetMinutes * 60_000).toISOString();

export const DEMO_SETTINGS: WorkspaceSettings = {
  displayName: "Nobita",
  theme: "doraemon-sky",
  providerId: "gemini",
  modelId: "gemini-2.5-flash",
  companionEnabled: true,
  customBaseUrl: "",
  configuredProviders: {
    gemini: { hasKey: true, masked: "AIza••••7k2" },
    anthropic: { hasKey: true, masked: "sk-a••••9f1" },
  },
  fetchedModels: {
    gemini: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
    ],
  },
};

export const DEMO_STUDIES: StudySummary[] = [
  {
    id: DEMO_STUDY_ID,
    title: "Intuition behind derivatives",
    topic: "Derivatives from first principles",
    mode: "understanding",
    level: "beginner",
    goal: "Build intuition before formulas",
    pinned: true,
    messageCount: 2,
    sourceCount: 1,
    createdAt: iso(-45),
    updatedAt: iso(-4),
  },
  {
    id: DEMO_SECOND_STUDY_ID,
    title: "Why orbits never fall",
    topic: "Orbital mechanics",
    mode: "understanding",
    level: "intermediate",
    goal: "Physical intuition",
    pinned: false,
    messageCount: 2,
    sourceCount: 0,
    createdAt: iso(-1440),
    updatedAt: iso(-1440),
  },
  {
    id: "demo-study-sky",
    title: "Why is the sky blue?",
    topic: "Rayleigh scattering",
    mode: "chat",
    level: "beginner",
    goal: "Direct answer",
    pinned: false,
    messageCount: 2,
    sourceCount: 0,
    createdAt: iso(-2880),
    updatedAt: iso(-2880),
  },
];

export const DEMO_MEMORY: MemoryItem[] = [
  {
    id: "demo-mem-1",
    studyId: DEMO_STUDY_ID,
    kind: "known",
    text: "A derivative measures instantaneous rate of change — the slope of a tangent line.",
    source: "tutor",
    settled: true,
    reviews: 2,
    nextReviewAt: iso(1440),
    createdAt: iso(-40),
  },
  {
    id: "demo-mem-2",
    studyId: DEMO_STUDY_ID,
    kind: "misconception",
    text: "A derivative is not a ratio of two tiny numbers; it is the limit of that ratio.",
    source: "tutor",
    settled: false,
    reviews: 0,
    nextReviewAt: iso(60),
    createdAt: iso(-35),
  },
  {
    id: "demo-mem-3",
    studyId: DEMO_SECOND_STUDY_ID,
    kind: "goal",
    text: "Understand orbits without memorizing the circular-motion equations.",
    source: "student",
    settled: false,
    reviews: 0,
    nextReviewAt: iso(60),
    createdAt: iso(-1400),
  },
];

export const DEMO_SOURCES: SourceDocument[] = [
  {
    id: "demo-src-1",
    studyId: DEMO_STUDY_ID,
    title: "Lecture 3 — Rates of Change",
    content:
      "We approximate average speed over shorter and shorter intervals. The instantaneous speed is the limit of the average speed as the interval shrinks toward zero.",
    charCount: 171,
    createdAt: iso(-44),
  },
];

const DEMO_ASSISTANT_REPLY = `## Start with the question, not the formula

Imagine you drive from Jimma to Addis Ababa. Your **average speed** is easy: total distance divided by total time. But what is your speed *right now*, at this exact instant?

There is no "exact instant" to measure — a single moment has zero elapsed time and zero distance travelled. So we do the clever thing: measure a tiny window around that moment, then shrink the window.

> [!why] The core idea
> The derivative is the **limit of an average rate of change** as the interval shrinks to zero. We never divide by zero; we watch what value the ratio approaches.

### Watch it settle

For $f(x) = x^2$, the average slope between $x$ and $x + h$ is:

$$
\\frac{(x+h)^2 - x^2}{h} = 2x + h
$$

As $h \\to 0$, the extra $+h$ disappears and the slope becomes $2x$.

\`\`\`plot
label: Average slope of x² approaches 2x as h shrinks
x = -2 | 2
f(x) = 2*x + h
h = 1.0 | 0 | 2 | 0.1
\`\`\`

| Window size $h$ | Average slope at $x = 1$ |
| --- | --- |
| 1.0 | 3.0 |
| 0.1 | 2.1 |
| 0.01 | 2.01 |
| → 0 | **2.0** |

> [!check] Your turn
> If $f(x) = x^3$, what does the average slope $\\frac{(x+h)^3 - x^3}{h}$ approach as $h$ shrinks? Try expanding the numerator first.`;

export const DEMO_MESSAGES: Record<string, ChatMessage[]> = {
  [DEMO_STUDY_ID]: [
    {
      id: "demo-msg-1",
      studyId: DEMO_STUDY_ID,
      role: "user",
      content:
        "Teach me derivatives from first principles — start with why we need them before any formulas.",
      model: "gemini-2.5-flash",
      attachments: [],
      stats: null,
      createdAt: iso(-6),
    },
    {
      id: "demo-msg-2",
      studyId: DEMO_STUDY_ID,
      role: "assistant",
      content: DEMO_ASSISTANT_REPLY,
      model: "gemini-2.5-flash",
      attachments: [],
      stats: { ms: 2140, tokens: 486, mode: "understanding", provider: "gemini" },
      createdAt: iso(-4),
    },
  ],
  [DEMO_SECOND_STUDY_ID]: [
    {
      id: "demo-msg-3",
      studyId: DEMO_SECOND_STUDY_ID,
      role: "user",
      content: "Why don't astronauts in orbit just fall straight down?",
      model: "gemini-2.5-flash",
      attachments: [],
      stats: null,
      createdAt: iso(-1440),
    },
    {
      id: "demo-msg-4",
      studyId: DEMO_SECOND_STUDY_ID,
      role: "assistant",
      content:
        "They **are** falling — just sideways fast enough that the Earth curves away beneath them at the same rate.\n\n> [!why] Newton's cannonball\n> Fire a cannonball horizontally from a tall mountain. Slowly, it lands nearby. Fire it fast enough and the ground curves away as fast as it falls: it never hits.\n\nThat horizontal speed is about **7.8 km/s** just above Earth's surface. Orbit is continuous free fall with enough sideways velocity to miss the ground.\n\n> [!check] Your turn\n> If you doubled the sideways speed, would the astronaut fall *more* or *less* toward Earth per second?",
      model: "gemini-2.5-flash",
      attachments: [],
      stats: { ms: 1820, tokens: 312, mode: "understanding", provider: "gemini" },
      createdAt: iso(-1439),
    },
  ],
  "demo-study-sky": [
    {
      id: "demo-msg-5",
      studyId: "demo-study-sky",
      role: "user",
      content: "Why is the daytime sky blue and crimson-orange at sunset?",
      model: "gemini-2.5-flash",
      attachments: [],
      stats: null,
      createdAt: iso(-2880),
    },
    {
      id: "demo-msg-6",
      studyId: "demo-study-sky",
      role: "assistant",
      content:
        "Sunlight contains every color. Air molecules scatter **short wavelengths (blue) far more strongly** than long ones — roughly with a $1/\\lambda^4$ dependence.\n\nAt noon, sunlight takes a short path through the atmosphere, so scattered blue reaches your eyes from every direction. At sunset, the light travels through much more air: most of the blue is scattered away before it reaches you, leaving reds and oranges.\n\n> [!summary] In one line\n> Blue sky = short wavelengths scattering in every direction. Red sunset = the blue got filtered out over a long path.",
      model: "gemini-2.5-flash",
      attachments: [],
      stats: { ms: 1210, tokens: 214, mode: "chat", provider: "gemini" },
      createdAt: iso(-2879),
    },
  ],
};

export const DEMO_CANNED_REPLIES: { match: RegExp; content: string }[] = [
  {
    match: /derivative|rate|slope/i,
    content: DEMO_ASSISTANT_REPLY,
  },
  {
    match: /orbit|satellite|fall|gravity/i,
    content: DEMO_MESSAGES[DEMO_SECOND_STUDY_ID][1].content,
  },
  {
    match: /sky|sunset|scatter/i,
    content: DEMO_MESSAGES["demo-study-sky"][1].content,
  },
  {
    match: /recursion|call stack/i,
    content:
      "Think of recursion as **opening a nested set of boxes**, each slightly smaller, until you reach one box that opens directly — the base case. Then you close them back up in reverse order.\n\n> [!why] Why the call stack matters\n> Every function call gets its own little workspace (its arguments and local variables) stacked on top of the previous one. When a call finishes, its workspace is popped off and the caller continues exactly where it paused.\n\n> [!check] Your turn\n> For `factorial(4)`, how many workspaces are on the stack at the deepest point?",
  },
];

export function getDemoReply(prompt: string): string {
  return (
    DEMO_CANNED_REPLIES.find((entry) => entry.match.test(prompt))?.content ??
    `Great question — let's build the intuition before reaching for notation.\n\n**Start from what you already know:** where does this idea show up in everyday experience, and what puzzle does it resolve? Once that picture is clear, the formal definition is just a compact way to say it.\n\n> [!why] First principles\n> Strip the topic down to the smallest assumptions you cannot dispute, then rebuild step by step.\n\n> [!check] Your turn\n> Try explaining the core idea in one sentence of your own words, and I'll help sharpen it.`
  );
}
