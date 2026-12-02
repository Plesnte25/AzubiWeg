import { describe, expect, it } from "vitest";
import { linkEffect, teachesTopicIds } from "../src/services/learning/unit-topics.js";

describe("linkEffect", () => {
  it("completes a topic without an exercise", () => {
    expect(linkEffect({ exerciseType: null, masteryState: "not_started", completedAt: null })).toBe("complete");
  });
  it("leaves a topic with an exercise to it, putting it up to practise", () => {
    expect(linkEffect({ exerciseType: "check_set", masteryState: "not_started", completedAt: null })).toBe("learn");
    expect(linkEffect({ exerciseType: "check_set", masteryState: "learning", completedAt: null })).toBe("learn");
  });
  it("does nothing to a topic that's already done", () => {
    expect(linkEffect({ exerciseType: "check_set", masteryState: "passed", completedAt: new Date() })).toBe("none");
    expect(linkEffect({ exerciseType: null, masteryState: "not_started", completedAt: new Date() })).toBe("none");
  });
});

describe("teachesTopicIds", () => {
  it("adds confirmed topics to the tag matches and hides removed ones; suggestions don't count", () => {
    const links = [
      { syllabusItemId: "c1", status: "confirmed" },
      { syllabusItemId: "s1", status: "suggested" },
      { syllabusItemId: "t2", status: "rejected" },
    ];
    expect(teachesTopicIds(["t1", "t2"], links)).toEqual(["t1", "c1"]);
  });
});
