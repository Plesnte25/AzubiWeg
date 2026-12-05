import { describe, expect, it } from "vitest";
import { autoStationKey, effectiveStation } from "../src/services/learning/source-station.js";

const t = (id: string, level: string, theme: string | null) => ({ id, level, theme });
const order = new Map(["a", "b", "c", "d"].map((id, i) => [id, i]));

describe("autoStationKey", () => {
  it("picks the station most of the lessons' topics belong to", () => {
    expect(autoStationKey([t("a", "a1", "Wohnen"), t("c", "a1", "Essen"), t("d", "a1", "Essen")], order)).toBe("a1:Essen");
  });

  it("counts a topic once per lesson that covers it", () => {
    expect(autoStationKey([t("a", "a1", "Wohnen"), t("a", "a1", "Wohnen"), t("c", "a1", "Essen")], order)).toBe("a1:Wohnen");
  });

  it("breaks ties toward the earlier station in the syllabus", () => {
    expect(autoStationKey([t("c", "a1", "Essen"), t("a", "a1", "Wohnen")], order)).toBe("a1:Wohnen");
  });

  it("groups unthemed topics like the journey does, and is null without topics", () => {
    expect(autoStationKey([t("a", "a2", null)], order)).toBe("a2:More topics");
    expect(autoStationKey([], order)).toBeNull();
  });
});

describe("effectiveStation", () => {
  it("follows the topics unless pinned", () => {
    expect(effectiveStation({ stationKey: "a1:Alltag", stationPinned: false }, "a1:Essen")).toEqual({ stationKey: "a1:Essen", stationFromTopics: true });
    expect(effectiveStation({ stationKey: "a1:Alltag", stationPinned: true }, "a1:Essen")).toEqual({ stationKey: "a1:Alltag", stationFromTopics: false });
  });

  it("keeps the stored pick (or a pinned 'No station') when there are no topics", () => {
    expect(effectiveStation({ stationKey: "a1:Alltag", stationPinned: false }, null)).toEqual({ stationKey: "a1:Alltag", stationFromTopics: false });
    expect(effectiveStation({ stationKey: null, stationPinned: true }, "a1:Essen")).toEqual({ stationKey: null, stationFromTopics: false });
  });
});
