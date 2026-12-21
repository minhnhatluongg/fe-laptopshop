import test from "node:test";
import assert from "node:assert/strict";
import { guestCart } from "../src/utils/guestCart.ts";

function localCart() {
  let lines = [];
  return {
    ...guestCart,
    get: () => structuredClone(lines),
    set: items => { lines = items; },
  };
}

test("guest cart keeps separate variants of the same product", () => {
  const cart = localCart();
  cart.add(1413, 1, 16);
  cart.add(1413, 2, 17);
  cart.add(1413, 1, 16);
  assert.equal(cart.totalQty(), 4);
  cart.setQuantity(1413, 3, 17);
  cart.setQuantity(1413, 0, 16);
  assert.deepEqual(cart.get(), [{ productId: 1413, variantId: 17, quantity: 3 }]);
});

test("legacy guest lines match null but do not overwrite an explicit variant", () => {
  const cart = localCart();
  cart.set([{ productId: 1, quantity: 2 }]);
  cart.add(1, 1, null);
  cart.add(1, 2, 5);
  assert.equal(cart.get().length, 2);
  assert.equal(cart.get()[0].quantity, 3);
  cart.remove(1);
  assert.deepEqual(cart.get(), [{ productId: 1, variantId: 5, quantity: 2 }]);
});
