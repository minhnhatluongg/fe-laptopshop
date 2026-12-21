import test from "node:test";
import assert from "node:assert/strict";
import { formatDiscount } from "../src/utils/format.ts";

test("discount labels use at most one Vietnamese decimal digit", () => {
  assert.equal(formatDiscount(20.761245674740483), "20,8%");
  assert.equal(formatDiscount(12.5), "12,5%");
  assert.equal(formatDiscount(15), "15%");
});
