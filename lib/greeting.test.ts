import { describe, expect, it } from "vitest";

import { getGreeting } from "@/lib/greeting";

function at(hour: number): Date {
  const date = new Date(2026, 0, 1);
  date.setHours(hour, 0, 0, 0);
  return date;
}

describe("getGreeting", () => {
  it("says good morning from 5 to before 11", () => {
    expect(getGreeting(at(5))).toBe("Dobré ráno");
    expect(getGreeting(at(10))).toBe("Dobré ráno");
  });

  it("says good day from 11 to before 18", () => {
    expect(getGreeting(at(11))).toBe("Dobrý deň");
    expect(getGreeting(at(17))).toBe("Dobrý deň");
  });

  it("says good evening from 18 to before 22", () => {
    expect(getGreeting(at(18))).toBe("Dobrý večer");
    expect(getGreeting(at(21))).toBe("Dobrý večer");
  });

  it("says good night from 22 through before 5", () => {
    expect(getGreeting(at(22))).toBe("Dobrú noc");
    expect(getGreeting(at(23))).toBe("Dobrú noc");
    expect(getGreeting(at(0))).toBe("Dobrú noc");
    expect(getGreeting(at(4))).toBe("Dobrú noc");
  });
});
