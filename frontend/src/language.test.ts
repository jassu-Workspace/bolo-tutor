import { describe, expect, it } from "vitest";
import { recognitionLanguage } from "./speech";

describe("recognition language", () => {
  it("follows the medium the student chose", () => {
    expect(recognitionLanguage("te")).toBe("te-IN");
    expect(recognitionLanguage("en")).toBe("en-IN");
  });
});
