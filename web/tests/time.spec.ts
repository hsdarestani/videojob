import { expect, test } from "@playwright/test";
import { localInstant } from "../app/inbox";
for (const zone of ["Europe/Berlin", "Europe/Vienna", "Europe/Zurich"]) {
  test("DST gap, fold and UTC conversion in " + zone, () => {
    const prior = process.env.TZ;
    try {
      process.env.TZ = zone;
      expect(localInstant("2027-03-28T02:15")).toBeNull();
      expect(localInstant("2027-10-31T02:15")).toBeNull();
      expect(localInstant("2027-03-28T03:15")).toBe("2027-03-28T01:15:00.000Z");
      expect(localInstant("2027-10-31T03:15")).toBe("2027-10-31T02:15:00.000Z");
    } finally {
      if (prior) process.env.TZ = prior;
      else delete process.env.TZ;
    }
  });
}
