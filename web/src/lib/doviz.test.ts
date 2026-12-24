import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDoviz, formatGun, formatKur, kaynakYanitiniCoz, tlKarsiligi, tutarOku, yanitiCoz } from "./doviz.ts";

const ornek = { amount: 1, base: "TRY", date: "2026-12-23", rates: { USD: 0.028, EUR: 0.025, GBP: 0.021 } };

test("döviz: geçerli Frankfurter yanıtı çözülür", () => {
  const r = kaynakYanitiniCoz(ornek);
  assert.deepEqual(r, { tarih: "2026-12-23", kurlar: { USD: 0.028, EUR: 0.025, GBP: 0.021 } });
});

test("döviz: eksik kur, yanlış taban ya da sıfır kur reddedilir", () => {
  assert.equal(kaynakYanitiniCoz({ ...ornek, rates: { USD: 0.028, EUR: 0.025 } }), null);
  assert.equal(kaynakYanitiniCoz({ ...ornek, base: "EUR" }), null);
  assert.equal(kaynakYanitiniCoz({ ...ornek, rates: { USD: 0, EUR: 0.025, GBP: 0.021 } }), null);
  assert.equal(kaynakYanitiniCoz("<html>hata</html>"), null);
  assert.equal(yanitiCoz({ hata: "x" }), null);
});

test("döviz: Türkçe tutar yazımı", () => {
  assert.equal(tutarOku("1.250.000"), 1250000);
  assert.equal(tutarOku("₺ 2.500,50"), 2500.5);
  assert.equal(tutarOku(""), null);
  assert.equal(tutarOku("-5"), null);
  assert.equal(tutarOku("abc"), null);
});

test("döviz: çevrim ve biçim", () => {
  assert.ok(Math.abs(tlKarsiligi(0.028) - 35.714) < 0.001);
  assert.equal(formatDoviz(1234567, "USD").replace(/\s/g, " "), "$1.234.567");
});

test("döviz: kur ve tarih biçimi", () => {
  assert.equal(formatKur(35.7142).replace(/\s/g, " "), "₺35,71");
  assert.equal(formatGun("2026-12-23"), "23 Aralık 2026");
});
