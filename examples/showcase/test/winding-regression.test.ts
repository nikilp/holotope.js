/** Copy beside complex-maps.test.ts in a check-out of 573825d. Red on that revision. */
import { describe, expect, it } from "vitest";
import { measureLoop } from "../src/complex-maps/model.js";
const at = (r: number, a: number): readonly [number, number] => [
  r * Math.cos(a),
  r * Math.sin(a),
];
describe("near-tangent winding never reports an impossible count", () => {
  for (const [d, truth] of [
    [-1e-5, 2],
    [1e-5, 0],
  ] as const) {
    it(`square at signed clearance ${d}`, () => {
      const got = measureLoop("square", at(0.47 + d, Math.PI / 256));
      expect([truth, undefined]).toContain(got);
    });
  }
  it("declines a loop which touches the double zero", () => {
    expect(measureLoop("square", at(0.47, Math.PI / 256))).toBeUndefined();
  });
  it("declines an arc entering the omitted disk between two samples", () => {
    expect(
      measureLoop("reciprocal", at(0.47 + 0.27 - 1e-5, Math.PI / 256)),
    ).toBeUndefined();
  });
});
