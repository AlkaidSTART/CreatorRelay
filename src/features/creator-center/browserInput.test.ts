import { expect, it } from "vitest";
import { createInputQueue } from "./browserInput";

const tab = { id: "page", accountId: "one", origin: "https://example.org" };
const wheel = () => ({ ...tab, input: { kind: "wheel", dx: 1, dy: 2 } });

it("combines queued scrolls without changing in-flight events or crossing a click", async () => {
  const sent: unknown[] = [];
  const send = createInputQueue(
    async (c) => {
      sent.push(c.input);
    },
    (e) => {
      throw e;
    },
  );
  void send(wheel());
  await Promise.resolve();
  for (let i = 0; i < 100; i++) void send(wheel());
  void send({ ...tab, input: { kind: "mouse" } });
  await send(wheel());
  expect(sent).toEqual([
    wheel().input,
    { kind: "wheel", dx: 100, dy: 200 },
    { kind: "mouse" },
    wheel().input,
  ]);
});

it("isolates scrolls by account, page and origin", async () => {
  const sent: unknown[] = [];
  const send = createInputQueue(
    async (c) => {
      sent.push(c);
    },
    (e) => {
      throw e;
    },
  );
  void send(wheel());
  void send({ ...wheel(), accountId: "two" });
  void send({ ...wheel(), accountId: "two", id: "other" });
  await send({ ...wheel(), accountId: "two", id: "other", origin: "https://example.net" });
  expect(sent).toHaveLength(4);
});
