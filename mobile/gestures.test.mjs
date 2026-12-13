import { test } from "node:test";
import assert from "node:assert/strict";
import { swipe } from "./gestures.ts";
for (const [x, y, action] of [
  [15, 5, "stay"],
  [100, 0, "apply"],
  [-150, 30, "skip"],
  [60, -140, "next"],
  [10, 100, "previous"],
  [75, 0, "stay"],
]) {
  test(action + " " + x, () => assert.equal(swipe(x, y, 390, 800), action));
}
import { applicationConsent } from "./gestures.ts";
test("anonymous submissions explicitly withhold identity", () => {
  assert.deepEqual(applicationConsent(true), {
    consent: true,
    anonymous: true,
    share_identity: false,
  });
  assert.deepEqual(applicationConsent(false), {
    consent: true,
    anonymous: false,
    share_identity: true,
  });
});
