import { describe, expect, it } from "vitest";
import background from "../entrypoints/background";

describe("background", () => {
  it("defines a main function", () => {
    expect(background.main).toBeTypeOf("function");
  });
});
