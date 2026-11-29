import { describe, expect, it } from "vitest";

import { positionAtEnd, positionAtStart, positionBetween, positionForIndex } from "@/lib/tasks/calc/ordering";

// fractional-indexing validates its own key format strictly — a hand-typed
// string like "a0" isn't automatically a valid key (digits aren't even in
// its default alphabet). Every fixture below is generated through the
// helpers themselves, never typed literally.
function threeOrderedKeys(): [string, string, string] {
  const first = positionAtEnd([]);
  const second = positionAtEnd([first]);
  const third = positionAtEnd([first, second]);
  return [first, second, third];
}

describe("positionBetween", () => {
  it("returns a key between two existing keys", () => {
    const [low, high] = threeOrderedKeys();
    const key = positionBetween(low, high);
    expect(key > low).toBe(true);
    expect(key < high).toBe(true);
  });

  it("keeps splitting the same gap without blowing up key length", () => {
    const [low] = threeOrderedKeys();
    let high = positionAtEnd([low]);
    for (let i = 0; i < 20; i++) {
      const mid = positionBetween(low, high);
      expect(mid > low).toBe(true);
      expect(mid < high).toBe(true);
      high = mid;
    }
    expect(high.length).toBeLessThan(40);
  });
});

describe("positionAtEnd", () => {
  it("returns a starting key for an empty list", () => {
    expect(() => positionAtEnd([])).not.toThrow();
  });

  it("returns a key after the last existing key", () => {
    const first = positionAtEnd([]);
    const second = positionAtEnd([first]);
    expect(second > first).toBe(true);
  });
});

describe("positionAtStart", () => {
  it("returns a starting key for an empty list", () => {
    expect(() => positionAtStart([])).not.toThrow();
  });

  it("returns a key before the first existing key", () => {
    const first = positionAtStart([]);
    const second = positionAtStart([first]);
    expect(second < first).toBe(true);
  });
});

describe("positionForIndex", () => {
  it("returns a sortable key for an empty group", () => {
    expect(() => positionForIndex([], 0)).not.toThrow();
  });

  it("drops at the start before every existing position", () => {
    const keys = threeOrderedKeys();
    const key = positionForIndex(keys, 0);
    expect(key < keys[0]).toBe(true);
  });

  it("drops at the end after every existing position", () => {
    const keys = threeOrderedKeys();
    const key = positionForIndex(keys, 3);
    expect(key > keys[2]).toBe(true);
  });

  it("drops between the two neighbors at the target index", () => {
    const keys = threeOrderedKeys();
    const key = positionForIndex(keys, 2);
    expect(key > keys[1]).toBe(true);
    expect(key < keys[2]).toBe(true);
  });

  it("clamps an out-of-range index to the end", () => {
    const keys = threeOrderedKeys();
    const key = positionForIndex([keys[0], keys[1]], 99);
    expect(key > keys[1]).toBe(true);
  });
});
