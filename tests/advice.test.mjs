// node --experimental-strip-types --test tests/advice.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { advise, capacity, priorities } from "../src/pages/public/advice.ts";

const asus = { id: 1, name: "ASUS", price: 34311200, ram: "16GB", ssd: "1TB SSD", cpu: "i7-14650HX", gpu: "RTX 4060", screen: '16″ 165 Hz' };
const dell = { id: 2, name: "Dell", price: 21141000, ram: "16 GB", ssd: "512GB SSD", cpu: "Core Ultra 5", screen: '14″ 2.2K' };
const msi = { ...asus, id: 3, name: "MSI", price: 24216500, cpu: "i7-13620H", screen: '15.6″ 144 Hz' };

test("normalizes RAM, disk size and unknown values", () => {
  assert.equal(capacity("2 x 8 GB DDR5"), 16);
  assert.equal(capacity("8GB × 2"), 16);
  assert.equal(capacity("1 TB SSD"), capacity("1024GB"));
  assert.equal(capacity("DDR5 5200MHz"), undefined);
});

test("Docker and web use different priorities and compare the final prices", () => {
  const dev = advise([asus, dell], "dev");
  assert.equal(dev.pick.id, asus.id);
  assert.equal(dev.deciding, "ssd");
  assert.match(dev.priceNote, /13\.170\.200/);
  const web = advise([asus, dell], "web");
  assert.equal(web.pick.id, dell.id);
  assert.match(web.priceNote, /Tiết kiệm/);
  assert.equal(advise([asus, { ...dell, ram: "32GB" }], "dev").deciding, "ram");
});

test("photo editing separates budget from screen accuracy", () => {
  const photo = advise([asus, dell], "photo");
  assert.equal(photo.pick.id, dell.id);
  assert.match(photo.caution, /Chưa đủ dữ liệu/);
  const gamut = advise([{ ...asus, screen: "100% sRGB" }, { ...dell, screen: "sRGB: 72%" }], "photo");
  assert.equal(gamut.pick.id, asus.id);
  assert.equal(gamut.deciding, "screen");
});

test("avoids a false winner for unavailable specs or equal prices", () => {
  assert.equal(advise([asus, { ...dell, ram: null }], "dev").pick, undefined);
  assert.equal(advise([dell, { ...dell, id: 4, price: 1 }], "gaming").pick, undefined);
  assert.equal(advise([asus, { ...msi, price: asus.price }], "dev").pick, undefined);
  assert.match(advise([asus, dell], "video").caution, /xác nhận GPU/);
  assert.equal(advise([asus, { ...dell, price: 0 }], "web").pick, undefined);
});

test("different priorities for 3 models are independent of selection order", () => {
  for (const use of Object.keys(priorities)) {
    const result = advise([asus, dell, msi], use);
    assert.equal(result.pick?.id, advise([msi, asus, dell], use).pick?.id);
    assert.doesNotMatch(JSON.stringify(result), /undefined|NaN/);
  }
  assert.equal(advise([asus, dell, msi], "dev").pick.id, msi.id);
  assert.equal(advise([asus, dell, msi], "office").pick.id, dell.id);
  assert.equal(advise([asus, dell, msi], "gaming").pick.id, asus.id);
  assert.equal(advise([{ ...asus, weight: "1,25 kg" }, { ...dell, weight: "1500 g" }], "study").pick.id, asus.id);
});
