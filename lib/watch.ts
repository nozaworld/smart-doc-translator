export type WatchOptions = {
  seen: WeakSet<Node>;
  ignore: (node: Node) => boolean;
  onChange: () => void;
  quietMs?: number;
  maxWaitMs?: number;
};

export type Watcher = { stop(): void };

export function isRelevant(record: MutationRecord, seen: WeakSet<Node>, ignore: (node: Node) => boolean): boolean {
  if (ignore(record.target)) return false;
  if (record.type === "characterData") {
    return record.target.isConnected && (!seen.has(record.target) || (record.target.nodeValue ?? "") !== "");
  }
  const added = Array.from(record.addedNodes).some((node) => node.isConnected && !seen.has(node) && !ignore(node));
  return added || Array.from(record.removedNodes).some((node) => seen.has(node));
}

export function watchPage(doc: Document, options: WatchOptions): Watcher {
  const quietMs = options.quietMs ?? 300;
  const maxWaitMs = options.maxWaitMs ?? 2000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let firstAt: number | undefined;
  const fire = () => {
    clearTimeout(timer);
    timer = undefined;
    firstAt = undefined;
    options.onChange();
  };
  const observer = new MutationObserver((records) => {
    if (!records.some((record) => isRelevant(record, options.seen, options.ignore))) return;
    const now = Date.now();
    firstAt ??= now;
    clearTimeout(timer);
    if (now - firstAt >= maxWaitMs) fire();
    else timer = setTimeout(fire, quietMs);
  });
  observer.observe(doc.body, { childList: true, subtree: true, characterData: true });
  return {
    stop() {
      observer.disconnect();
      clearTimeout(timer);
    },
  };
}
