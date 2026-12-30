import assert from "node:assert/strict";
import test from "node:test";
import { createRateLimiter } from "./rateLimit.js";

function fakeRequest(ip = "203.0.113.7") {
  return { ip, socket: { remoteAddress: ip } };
}

function fakeResponse() {
  const headers = {};
  const res = {
    statusCode: 200,
    headers,
    body: null,
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    status(code) {
      res.statusCode = code;
      return res;
    },
    json(body) {
      res.body = body;
      return res;
    },
  };
  return res;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("allows up to the limit and then answers 429", () => {
  const limiter = createRateLimiter({ max: 2, windowMs: 60_000 });
  let passed = 0;
  const next = () => {
    passed += 1;
  };

  for (let i = 0; i < 2; i += 1) {
    const res = fakeResponse();
    limiter(fakeRequest(), res, next);
    assert.equal(res.statusCode, 200);
  }
  assert.equal(passed, 2);

  const blocked = fakeResponse();
  limiter(fakeRequest(), blocked, next);
  assert.equal(blocked.statusCode, 429);
  assert.match(String(blocked.body?.error), /too many attempts/i);
  assert.ok(Number(blocked.headers["retry-after"]) >= 1);
  assert.equal(passed, 2, "the blocked request must not reach the route");
});

test("sends budget headers on every response", () => {
  const limiter = createRateLimiter({ max: 5, windowMs: 60_000 });
  const first = fakeResponse();
  limiter(fakeRequest(), first, () => {});
  assert.equal(first.headers["ratelimit-limit"], "5");
  assert.equal(first.headers["ratelimit-remaining"], "4");

  const second = fakeResponse();
  limiter(fakeRequest(), second, () => {});
  assert.equal(second.headers["ratelimit-remaining"], "3");
});

test("separate clients get separate budgets", () => {
  const limiter = createRateLimiter({ max: 1, windowMs: 60_000 });
  const next = () => {};

  const blocked = fakeResponse();
  limiter(fakeRequest("198.51.100.1"), blocked, next);
  assert.equal(blocked.statusCode, 200);
  limiter(fakeRequest("198.51.100.1"), fakeResponse(), next);

  const other = fakeResponse();
  limiter(fakeRequest("198.51.100.2"), other, next);
  assert.equal(other.statusCode, 200);
});

test("the window resets after it expires", async () => {
  const limiter = createRateLimiter({ max: 1, windowMs: 40 });
  const next = () => {};

  limiter(fakeRequest(), fakeResponse(), next);
  const blocked = fakeResponse();
  limiter(fakeRequest(), blocked, next);
  assert.equal(blocked.statusCode, 429);

  await sleep(60);
  const afterReset = fakeResponse();
  limiter(fakeRequest(), afterReset, next);
  assert.equal(afterReset.statusCode, 200);
});

test("a custom key function can bucket by account instead of address", () => {
  const limiter = createRateLimiter({ max: 1, windowMs: 60_000, key: (req) => req.userId });
  const next = () => {};

  limiter({ userId: "user-a" }, fakeResponse(), next);
  const secondSameUser = fakeResponse();
  limiter({ userId: "user-a" }, secondSameUser, next);
  assert.equal(secondSameUser.statusCode, 429);

  const otherUser = fakeResponse();
  limiter({ userId: "user-b" }, otherUser, next);
  assert.equal(otherUser.statusCode, 200);
});
