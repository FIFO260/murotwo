import { describe, expect, it } from "vitest";

import { dateForBucketDrop, dueBucketFor, groupTasksByBucket, isTentoTyzdenBucketAvailable } from "@/lib/tasks/calc/buckets";

// 2026-11-12 is a Thursday — week (Monday-start) runs 2026-11-09..2026-11-15.
const THURSDAY = "2026-11-12";
// 2026-11-14/15 are the Saturday/Sunday of that same week.
const SATURDAY = "2026-11-14";
const SUNDAY = "2026-11-15";

describe("isTentoTyzdenBucketAvailable", () => {
  it("is available on a weekday with days left in the week", () => {
    expect(isTentoTyzdenBucketAvailable(THURSDAY)).toBe(true);
  });

  it("is unavailable on Saturday — zajtra is already the last day of the week", () => {
    expect(isTentoTyzdenBucketAvailable(SATURDAY)).toBe(false);
  });

  it("is unavailable on Sunday — zajtra falls into next week", () => {
    expect(isTentoTyzdenBucketAvailable(SUNDAY)).toBe(false);
  });
});

describe("dueBucketFor", () => {
  it("classifies dnes/zajtra/po-terminu/bez-terminu on a weekday", () => {
    expect(dueBucketFor({ due_date: THURSDAY }, THURSDAY)).toBe("dnes");
    expect(dueBucketFor({ due_date: "2026-11-13" }, THURSDAY)).toBe("zajtra");
    expect(dueBucketFor({ due_date: "2026-11-11" }, THURSDAY)).toBe("po-terminu");
    expect(dueBucketFor({ due_date: null }, THURSDAY)).toBe("bez-terminu");
  });

  it("puts the rest of the week into tento-tyzden on a weekday", () => {
    expect(dueBucketFor({ due_date: SATURDAY }, THURSDAY)).toBe("tento-tyzden");
    expect(dueBucketFor({ due_date: SUNDAY }, THURSDAY)).toBe("tento-tyzden");
  });

  it("pushes past the end of the week into neskor", () => {
    expect(dueBucketFor({ due_date: "2026-11-16" }, THURSDAY)).toBe("neskor");
  });

  it("never classifies anything as tento-tyzden on a Saturday", () => {
    expect(dueBucketFor({ due_date: SATURDAY }, SATURDAY)).toBe("dnes");
    expect(dueBucketFor({ due_date: SUNDAY }, SATURDAY)).toBe("zajtra");
    expect(dueBucketFor({ due_date: "2026-11-16" }, SATURDAY)).toBe("neskor");
  });

  it("never classifies anything as tento-tyzden on a Sunday", () => {
    expect(dueBucketFor({ due_date: SUNDAY }, SUNDAY)).toBe("dnes");
    expect(dueBucketFor({ due_date: "2026-11-16" }, SUNDAY)).toBe("zajtra");
    expect(dueBucketFor({ due_date: "2026-11-17" }, SUNDAY)).toBe("neskor");
  });
});

describe("dateForBucketDrop", () => {
  it("maps dnes/zajtra/bez-terminu to concrete dates", () => {
    expect(dateForBucketDrop("dnes", THURSDAY)).toBe(THURSDAY);
    expect(dateForBucketDrop("zajtra", THURSDAY)).toBe("2026-11-13");
    expect(dateForBucketDrop("bez-terminu", THURSDAY)).toBeNull();
  });

  it("maps tento-tyzden to the end of the week and neskor to the day after", () => {
    expect(dateForBucketDrop("tento-tyzden", THURSDAY)).toBe(SUNDAY);
    expect(dateForBucketDrop("neskor", THURSDAY)).toBe("2026-11-16");
  });
});

describe("groupTasksByBucket", () => {
  it("groups and sorts tasks by position within each bucket", () => {
    const tasks = [
      { id: "1", due_date: THURSDAY, position: "b" },
      { id: "2", due_date: THURSDAY, position: "a" },
      { id: "3", due_date: null, position: "a" },
    ];

    const groups = groupTasksByBucket(tasks, THURSDAY);
    expect(groups.dnes.map((t) => t.id)).toEqual(["2", "1"]);
    expect(groups["bez-terminu"].map((t) => t.id)).toEqual(["3"]);
    expect(groups.zajtra).toEqual([]);
  });
});
