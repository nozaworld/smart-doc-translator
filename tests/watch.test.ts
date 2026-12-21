// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { isStatusNode, statusBox } from "../lib/status";
import { watchPage } from "../lib/watch";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("watchPage", () => {
  it("本文に増えたノードを，静かになってから1回だけ知らせる", async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const watcher = watchPage(document, { seen: new WeakSet(), ignore: () => false, onChange, quietMs: 300 });
    document.body.append(document.createElement("p"));
    await vi.advanceTimersByTimeAsync(100);
    document.body.append(document.createElement("p"));
    await vi.advanceTimersByTimeAsync(299);
    expect(onChange).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(onChange).toHaveBeenCalledTimes(1);
    watcher.stop();
  });

  it("変化が続いても，最初の変化からmaxWaitMsを過ぎたら知らせる", async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const watcher = watchPage(document, {
      seen: new WeakSet(),
      ignore: () => false,
      onChange,
      quietMs: 300,
      maxWaitMs: 1000,
    });
    for (let i = 0; i < 6; i += 1) {
      document.body.append(document.createElement("p"));
      await vi.advanceTimersByTimeAsync(200);
    }
    expect(onChange).toHaveBeenCalledTimes(1);
    watcher.stop();
  });

  it("拡張が差し込んだノードと状態の表示の変化は知らせない", async () => {
    const seen = new WeakSet<Node>();
    const onChange = vi.fn();
    const status = statusBox(document);
    const watcher = watchPage(document, { seen, ignore: isStatusNode, onChange, quietMs: 0 });
    const inserted = document.createTextNode("訳文");
    seen.add(inserted);
    document.body.append(inserted);
    status.show("訳している（1/2）");
    await tick();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(onChange).not.toHaveBeenCalled();
    watcher.stop();
  });

  it("止めた後は知らせない", async () => {
    const onChange = vi.fn();
    const watcher = watchPage(document, { seen: new WeakSet(), ignore: () => false, onChange, quietMs: 0 });
    watcher.stop();
    document.body.append(document.createElement("p"));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(onChange).not.toHaveBeenCalled();
  });
});
