import { describe, it, expect } from "vitest";
import {
  chapterAt,
  clearLoop,
  formatTimestamp,
  loopJump,
  NO_LOOP,
  parseChapters,
  setLoopEnd,
  setLoopStart,
} from "../src/data/videoTools";

describe("parseChapters", () => {
  it("reads the release's JSON, in time order", () => {
    expect(parseChapters('[{"time":65,"title":"B"},{"time":0,"title":" A "}]')).toEqual([
      { time: 0, title: "A" },
      { time: 65, title: "B" },
    ]);
  });

  it("drops bad entries and survives bad or missing data", () => {
    expect(parseChapters('[{"time":-1,"title":"x"},{"time":5},{"time":"5","title":"y"},{"time":3,"title":"ok"}]')).toEqual([
      { time: 3, title: "ok" },
    ]);
    expect(parseChapters("not json")).toEqual([]);
    expect(parseChapters('{"time":1}')).toEqual([]);
    expect(parseChapters(undefined)).toEqual([]);
    expect(parseChapters("")).toEqual([]);
  });
});

describe("chapterAt and formatTimestamp", () => {
  it("finds the current chapter", () => {
    const chapters = [
      { time: 10, title: "A" },
      { time: 20, title: "B" },
    ];
    expect(chapterAt(chapters, 0)).toBe(-1);
    expect(chapterAt(chapters, 12)).toBe(0);
    expect(chapterAt(chapters, 20)).toBe(1);
  });

  it("formats times", () => {
    expect(formatTimestamp(65)).toBe("1:05");
    expect(formatTimestamp(3725)).toBe("1:02:05");
  });
});

describe("A–B loop", () => {
  it("sets a start, then an end", () => {
    const a = setLoopStart(NO_LOOP, 12);
    expect(a).toEqual({ start: 12, end: null });
    expect(setLoopEnd(a, 20)).toEqual({ start: 12, end: 20 });
  });

  it("moving the start keeps an end still after it", () => {
    expect(setLoopStart({ start: 12, end: 20 }, 15)).toEqual({ start: 15, end: 20 });
  });

  it("moving the start to or past the end clears the end", () => {
    expect(setLoopStart({ start: 12, end: 20 }, 20)).toEqual({ start: 20, end: null });
    expect(setLoopStart({ start: 12, end: 20 }, 25)).toEqual({ start: 25, end: null });
    // Too close to the end to be a real loop.
    expect(setLoopStart({ start: 12, end: 20 }, 19.8)).toEqual({ start: 19.8, end: null });
  });

  it("ignores an end without a start", () => {
    expect(setLoopEnd(NO_LOOP, 20)).toBe(NO_LOOP);
  });

  it("ignores an end that would make the loop too short", () => {
    const a = { start: 30, end: null };
    expect(setLoopEnd(a, 30.1)).toBe(a);
    expect(setLoopEnd(a, 29.9)).toBe(a);
  });

  it("swaps an end set before the start", () => {
    expect(setLoopEnd({ start: 30, end: null }, 10)).toEqual({ start: 10, end: 30 });
  });

  it("replaces an existing end", () => {
    expect(setLoopEnd({ start: 12, end: 20 }, 25)).toEqual({ start: 12, end: 25 });
  });

  it("clears", () => {
    expect(clearLoop()).toEqual(NO_LOOP);
  });

  it("jumps back at the end", () => {
    expect(loopJump({ start: 12, end: 20 }, 21)).toBe(12);
    expect(loopJump({ start: 12, end: 20 }, 15)).toBeNull();
    expect(loopJump({ start: 12, end: null }, 50)).toBeNull();
  });
});
