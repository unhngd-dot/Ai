import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "miko-backend-test-"));
process.env.DATABASE_PATH = path.join(tempDir, "test.db");
process.env.KEY_ENCRYPTION_KEY = "MikoTestKeyMikoTestKeyMikoTestKey32";
process.env.CORS_ORIGIN = "http://localhost:5173";
process.env.AUTH_RATE_LIMIT = "8";

const { app, closeDatabase } = await import("./index.js");
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

async function request(route, { method = "GET", body, token, headers = {} } = {}) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* SSE or plain text */ }
  return { status: response.status, body: json, text, headers: response.headers };
}

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDatabase();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test("email/password auth and the study API work together", async (t) => {
  let token;
  let sessionId;
  let memoryId;
  let problemId;
  let sourceId;

  await t.test("health and auth guard", async () => {
    const health = await request("/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.body.mode, "fullstack");
    assert.equal(health.body.database, "sqlite");
    assert.equal(health.headers.get("x-content-type-options"), "nosniff");
    assert.equal(health.headers.get("x-frame-options"), "DENY");
    assert.equal(health.headers.get("cache-control"), "no-store");
    assert.equal(health.body.voiceProxy, false);
    assert.equal((await request("/api/sessions")).status, 401);
    assert.equal((await request("/api/tts", { method: "POST", body: { text: "Hello" } })).status, 401);
  });

  await t.test("registration imports a workspace and creates a session", async () => {
    const response = await request("/api/auth/register", {
      method: "POST",
      body: {
        email: "Student@Example.com",
        password: "correct-horse",
        name: "Test Student",
        workspace: {
          settings: { theme: "nordic" },
          sessions: [{ id: "local-study", title: "Calculus", topic: "Limits", mode: "exam", examStyle: "simple", messages: [], memory: [], problems: [], sources: [] }],
        },
      },
    });
    assert.equal(response.status, 201, response.text);
    assert.equal(response.body.ok, true);
    assert.equal(response.body.user.email, "student@example.com");
    assert.equal(response.body.user.settings.theme, "nordic");
    assert.equal(response.body.token, undefined);
  });

  await t.test("duplicate emails and wrong passwords are rejected", async () => {
    const duplicate = await request("/api/auth/register", {
      method: "POST", body: { email: "student@example.com", password: "correct-horse", name: "Duplicate" },
    });
    assert.equal(duplicate.status, 409);
    const wrong = await request("/api/auth/login", {
      method: "POST", body: { email: "student@example.com", password: "wrong-password" },
    });
    assert.equal(wrong.status, 401);
  });

  await t.test("login and bearer-token refresh return the workspace", async () => {
    const login = await request("/api/auth/login", {
      method: "POST", body: { email: "STUDENT@example.com", password: "correct-horse" },
    });
    assert.equal(login.status, 200, login.text);
    assert.ok(login.body.token);
    token = login.body.token;
    assert.equal(login.body.sessions.length, 1);
    assert.equal(login.body.sessions[0].mode, "chat");
    assert.equal(login.body.sessions[0].examStyle, undefined);
    sessionId = login.body.sessions[0].id;
    assert.equal(sessionId, "local-study");
    const me = await request("/api/auth/me", { token });
    assert.equal(me.status, 200);
    assert.equal(me.body.sessions[0].title, "Calculus");
  });

  await t.test("session patch and memory review persist", async () => {
    const patched = await request(`/api/sessions/${sessionId}`, {
      method: "PATCH", token, body: { topic: "Derivatives", mode: "chat" },
    });
    assert.equal(patched.status, 200, patched.text);
    assert.equal(patched.body.session.mode, "chat");
    assert.equal(patched.body.session.examStyle, undefined);
    const memory = await request(`/api/sessions/${sessionId}/memory`, {
      method: "POST", token, body: { kind: "gap", text: "Chain rule", source: "student" },
    });
    assert.equal(memory.status, 201, memory.text);
    memoryId = memory.body.session.memory[0].id;
    const due = await request("/api/memories/due", { token });
    assert.equal(due.body.items.length, 1);
    const review = await request(`/api/memories/${memoryId}/review`, {
      method: "POST", token, body: { recalled: true },
    });
    assert.equal(review.status, 200, review.text);
    assert.equal(review.body.item.settled, true);
    assert.equal(review.body.item.kind, "known");
  });

  await t.test("practice, source, and encrypted key routes persist", async () => {
    const problems = await request(`/api/sessions/${sessionId}/problems`, {
      method: "POST", token, body: { items: [{ text: "Differentiate x squared", tier: 1 }] },
    });
    assert.equal(problems.status, 201, problems.text);
    problemId = problems.body.session.problems[0].id;
    const problem = await request(`/api/problems/${problemId}`, {
      method: "PATCH", token, body: { attempt: "2x", status: "attempted" },
    });
    assert.equal(problem.body.session.problems[0].attempt, "2x");
    const source = await request(`/api/sessions/${sessionId}/sources`, {
      method: "POST", token, body: { title: "Lecture", text: "The derivative measures instantaneous rate of change." },
    });
    assert.equal(source.status, 201, source.text);
    sourceId = source.body.session.sources[0].id;
    const key = await request("/api/keys/openai", {
      method: "PUT", token, body: { key: "sk-test-1234567890" },
    });
    assert.equal(key.status, 200, key.text);
    assert.ok(key.body.status.masked.includes("•"));
    assert.ok(!key.body.status.masked.includes("sk-test-1234567890"));
    const me = await request("/api/auth/me", { token });
    assert.ok(me.body.keyStatus.openai.masked.includes("•"));
  });

  await t.test("another account cannot read or modify the first account's session", async () => {
    const other = await request("/api/auth/register", {
      method: "POST", body: { email: "other@example.com", password: "other-password", name: "Other" },
    });
    assert.equal(other.status, 201, other.text);
    const otherLogin = await request("/api/auth/login", {
      method: "POST", body: { email: "other@example.com", password: "other-password" },
    });
    assert.equal(otherLogin.status, 200, otherLogin.text);
    const otherToken = otherLogin.body.token;
    const read = await request(`/api/sessions/${sessionId}`, { token: otherToken });
    assert.equal(read.status, 404);
    const patch = await request(`/api/sessions/${sessionId}`, {
      method: "PATCH", token: otherToken, body: { title: "Stolen" },
    });
    assert.equal(patch.status, 404);
  });

  await t.test("streaming chat returns deltas and saves the assistant reply", async () => {
    const mock = http.createServer((req, res) => {
      req.resume();
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: "Hello" } }] })}\n\n`);
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: " world" } }] })}\n\n`);
      res.end("data: [DONE]\n\n");
    });
    await new Promise((resolve) => mock.listen(0, "127.0.0.1", resolve));
    const mockBase = `http://127.0.0.1:${mock.address().port}/v1`;
    try {
      const response = await request("/api/chat/stream", {
        method: "POST",
        token,
        body: {
          sessionId,
          action: "send",
          text: "Say hello",
          providerId: "custom",
          model: "mock-model",
          customBaseUrl: mockBase,
          systemPrompt: "Test tutor",
          temperature: 0,
          topP: 1,
          maxTokens: 100,
          stream: true,
        },
      });
      assert.equal(response.status, 200, response.text);
      assert.ok(response.text.includes('"type":"delta"'));
      assert.ok(response.text.includes('"type":"done"'));
      const done = response.text.split("\n").filter((line) => line.startsWith("data: ")).map((line) => JSON.parse(line.slice(6))).find((event) => event.type === "done");
      assert.equal(done.session.messages.at(-1).content, "Hello world");
      assert.equal(done.session.messages.at(-1).streaming, false);
    } finally {
      await new Promise((resolve) => mock.close(resolve));
    }
  });

  await t.test("authenticated tts proxy returns 503 when FISH_API_KEY is unset", async () => {
    const res = await request("/api/tts", { method: "POST", token, body: { text: "Hello Doraemon" } });
    assert.equal(res.status, 503, res.text);
  });

  await t.test("logout revokes the token", async () => {
    assert.equal((await request("/api/auth/logout", { method: "POST", token })).status, 200);
    assert.equal((await request("/api/auth/me", { token })).status, 401);
  });

  await t.test("overlong passwords are rejected", async () => {
    const response = await request("/api/auth/login", {
      method: "POST", body: { email: "student@example.com", password: "x".repeat(2000) },
    });
    assert.equal(response.status, 400);
  });

  await t.test("repeated auth attempts are rate limited", async () => {
    let limited = null;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const response = await request("/api/auth/login", {
        method: "POST", body: { email: "student@example.com", password: "wrong-password" },
      });
      if (response.status === 429) {
        limited = response;
        break;
      }
    }
    assert.ok(limited, "expected a 429 response after repeated login attempts");
    assert.ok(Number(limited.headers.get("retry-after")) > 0);
  });
});
