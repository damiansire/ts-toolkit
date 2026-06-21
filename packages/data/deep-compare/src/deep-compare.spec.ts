import { deepEqual } from "./index";

describe("deepEqual", () => {
  it("compares primitives", () => {
    expect(deepEqual(1, 1)).toBe(true);
    expect(deepEqual(1, 2)).toBe(false);
    expect(deepEqual("a", "a")).toBe(true);
    expect(deepEqual(null, null)).toBe(true);
    expect(deepEqual(null, {})).toBe(false);
  });

  it("compares nested objects", () => {
    expect(deepEqual({ a: 1, b: { c: 2 } }, { a: 1, b: { c: 2 } })).toBe(true);
    expect(deepEqual({ a: 1 }, { a: 2 })).toBe(false);
    expect(deepEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
  });

  it("compares arrays", () => {
    expect(deepEqual([1, 2, 3], [1, 2, 3])).toBe(true);
    expect(deepEqual([1, 2], [1, 2, 3])).toBe(false);
    expect(deepEqual([{ a: 1 }], [{ a: 1 }])).toBe(true);
  });

  it("does not treat an array as an equivalent object", () => {
    expect(deepEqual([1, 2], { 0: 1, 1: 2 })).toBe(false);
  });

  it("compares Dates by timestamp", () => {
    expect(deepEqual(new Date("2020-01-01"), new Date("2020-01-01"))).toBe(true);
    expect(deepEqual(new Date("2020-01-01"), new Date("2021-01-01"))).toBe(false);
    // Date vs non-Date with the same timestamp value must not be equal.
    expect(deepEqual(new Date(0), 0)).toBe(false);
    expect(deepEqual(new Date("2020-01-01"), { getTime: () => 0 })).toBe(false);
  });

  it("treats NaN as equal to itself", () => {
    expect(deepEqual(NaN, NaN)).toBe(true);
    expect(deepEqual(NaN, 1)).toBe(false);
    expect(deepEqual({ a: NaN }, { a: NaN })).toBe(true);
    expect(deepEqual([NaN], [NaN])).toBe(true);
  });

  it("compares RegExp by source and flags", () => {
    expect(deepEqual(/abc/gi, /abc/gi)).toBe(true);
    expect(deepEqual(/abc/g, /abc/i)).toBe(false);
    expect(deepEqual(/abc/, /abd/)).toBe(false);
    expect(deepEqual(/abc/, "abc")).toBe(false);
  });

  it("compares Maps by size and contents", () => {
    expect(
      deepEqual(
        new Map([
          ["a", 1],
          ["b", 2],
        ]),
        new Map([
          ["a", 1],
          ["b", 2],
        ])
      )
    ).toBe(true);
    // Order does not matter, only key/value pairs.
    expect(
      deepEqual(
        new Map([
          ["a", 1],
          ["b", 2],
        ]),
        new Map([
          ["b", 2],
          ["a", 1],
        ])
      )
    ).toBe(true);
    // Different value, different size, and different key.
    expect(deepEqual(new Map([["a", 1]]), new Map([["a", 2]]))).toBe(false);
    expect(
      deepEqual(new Map([["a", 1]]), new Map([["a", 1], ["b", 2]]))
    ).toBe(false);
    expect(deepEqual(new Map([["a", 1]]), new Map([["b", 1]]))).toBe(false);
    // Values are compared deeply.
    expect(
      deepEqual(new Map([["a", { x: 1 }]]), new Map([["a", { x: 1 }]]))
    ).toBe(true);
    expect(deepEqual(new Map([["a", 1]]), { a: 1 })).toBe(false);
    // Object keys are compared deeply, not by reference.
    expect(
      deepEqual(new Map([[{ k: 1 }, "v"]]), new Map([[{ k: 1 }, "v"]]))
    ).toBe(true);
    expect(
      deepEqual(new Map([[{ k: 1 }, "v"]]), new Map([[{ k: 2 }, "v"]]))
    ).toBe(false);
    expect(
      deepEqual(new Map([[{ k: 1 }, "a"]]), new Map([[{ k: 1 }, "b"]]))
    ).toBe(false);
  });

  it("compares Sets by size and members", () => {
    expect(deepEqual(new Set([1, 2, 3]), new Set([3, 2, 1]))).toBe(true);
    expect(deepEqual(new Set([1, 2]), new Set([1, 2, 3]))).toBe(false);
    expect(deepEqual(new Set([1, 2]), new Set([1, 3]))).toBe(false);
    expect(deepEqual(new Set([1, 2]), [1, 2])).toBe(false);
    // Object members are compared deeply, not by reference.
    expect(deepEqual(new Set([{ x: 1 }]), new Set([{ x: 1 }]))).toBe(true);
    expect(deepEqual(new Set([{ x: 1 }]), new Set([{ x: 2 }]))).toBe(false);
    expect(
      deepEqual(new Set([{ x: 1 }, { y: 2 }]), new Set([{ y: 2 }, { x: 1 }]))
    ).toBe(true);
    // Distinct object members must not both match the same member of B.
    expect(
      deepEqual(new Set([{ x: 1 }, { x: 1 }]), new Set([{ x: 1 }, { x: 2 }]))
    ).toBe(false);
  });
});
