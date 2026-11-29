import { describe, expect, it } from "vitest";
import { findClashes } from "../src/modules/clashes";

const item = (id: string, deadlineDate: string, remaining: number) => ({ opportunityId: id, title: id, deadlineDate, remaining });

describe("findClashes (contract #11)", () => {
  it("clashes when deadlines are within the window (inclusive)", () => {
    const result = findClashes([item("a", "2026-12-10", 1), item("b", "2026-12-13", 0)], 3);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ a: "a", b: "b", gapDays: 3 });
  });
  it("does not clash beyond the window", () => expect(findClashes([item("a", "2026-12-10", 1), item("b", "2026-12-14", 1)], 3)).toHaveLength(0));
  it("suggests the item with more checklist items left", () => {
    expect(findClashes([item("a", "2026-12-10", 1), item("b", "2026-12-11", 3)], 3)[0]?.suggestFirst).toBe("b");
    expect(findClashes([item("a", "2026-12-10", 3), item("b", "2026-12-11", 1)], 3)[0]?.suggestFirst).toBe("a");
  });
  it("ties go to the earlier deadline", () => expect(findClashes([item("a", "2026-12-10", 2), item("b", "2026-12-11", 2)], 3)[0]?.suggestFirst).toBe("a"));
  it("a custom window of 0 only flags the same day; chains are all reported pairwise", () => {
    expect(findClashes([item("a", "2026-12-10", 1), item("b", "2026-12-11", 1)], 0)).toHaveLength(0);
    expect(findClashes([item("a", "2026-12-10", 1), item("b", "2026-12-10", 1)], 0)).toHaveLength(1);
    expect(findClashes([item("a", "2026-12-10", 1), item("b", "2026-12-11", 1), item("c", "2026-12-12", 1)], 3)).toHaveLength(3);
  });
});
