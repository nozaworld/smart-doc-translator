import { describe, expect, it } from "vitest";
import { termFromSelection } from "../lib/selection";

describe("termFromSelection", () => {
  it("前後の空白と句読点を外し，空白を1つにまとめる", () => {
    expect(termFromSelection("  Workflow\n  Execution. ")).toBe("Workflow Execution");
    expect(termFromSelection("“Heartbeat”,")).toBe("Heartbeat");
    expect(termFromSelection("src/index.ts")).toBe("src/index.ts");
  });

  it("英字のない選択，日本語を含む選択，長すぎる選択は登録しない", () => {
    expect(termFromSelection("123")).toBeNull();
    expect(termFromSelection("ワークフロー")).toBeNull();
    expect(termFromSelection("Workflowを実行")).toBeNull();
    expect(termFromSelection("one two three four five six seven")).toBeNull();
    expect(termFromSelection("a")).toBeNull();
  });
});
