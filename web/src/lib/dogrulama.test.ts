import { test } from "node:test";
import assert from "node:assert/strict";
import { tasinmazDogrula } from "./tasinmaz-sema.ts";
import { kayitSema } from "./kayit-sema.ts";
import { guvenliYol } from "./guvenli-yonlendirme.ts";
import { yanitiCoz } from "./hesaplayici-yanit.ts";
import { formatYuzde, formatTLKisa } from "./format.ts";

const temel = { amac: "sale", property_type_code: "apartment", province_id: "35", district_id: "470", neighborhood_id: "12345" };

test("taşınmaz: boş alanlar bilinmiyor (undefined) olarak geçer", () => {
  const r = tasinmazDogrula({ ...temel, gross_area_m2: "120", net_area_m2: "", building_age: "" });
  assert.ok(r.ok);
  assert.equal(r.veri.gross_area_m2, 120);
  assert.equal(r.veri.net_area_m2, undefined);
  assert.equal(r.veri.building_age, undefined);
});

test("taşınmaz: net > brüt reddedilir", () => {
  const r = tasinmazDogrula({ ...temel, gross_area_m2: "100", net_area_m2: "110" });
  assert.ok(!r.ok);
  assert.match(r.hatalar.net_area_m2, /büyük olamaz/);
});

test("taşınmaz: alan hiç yoksa hata, mahalle zorunlu, kira reddedilir", () => {
  const r = tasinmazDogrula({ ...temel, amac: "rent", neighborhood_id: "" });
  assert.ok(!r.ok);
  assert.ok(r.hatalar.gross_area_m2 && r.hatalar.neighborhood_id && r.hatalar.amac);
});

test("taşınmaz: sınır dışı değerler (yaş, kat, tam sayı)", () => {
  const r = tasinmazDogrula({ ...temel, gross_area_m2: "90", building_age: "300", floor: "2.5" });
  assert.ok(!r.ok);
  assert.ok(r.hatalar.building_age && r.hatalar.floor);
});

test("taşınmaz: villa için kat yok sayılır; kat > kat sayısı reddedilir", () => {
  const v = tasinmazDogrula({ ...temel, property_type_code: "villa", gross_area_m2: "250", floor: "3" });
  assert.ok(v.ok);
  assert.equal(v.veri.floor, undefined);
  const d = tasinmazDogrula({ ...temel, gross_area_m2: "90", floor: "8", building_total_floors: "5" });
  assert.ok(!d.ok);
});

test("kayıt: telefon biçimi DB kuralıyla aynı, KVKK onayı zorunlu", () => {
  const ok = kayitSema.safeParse({ full_name: "Ada Y", email: "A@Ornek.com", phone: "0532 123 45 67", password: "12345678", kvkk: "on" });
  assert.ok(ok.success);
  assert.equal(ok.data.email, "a@ornek.com");
  const kotu = kayitSema.safeParse({ full_name: "Ada", email: "a@b.co", phone: "abc", password: "123", });
  assert.ok(!kotu.success);
  const alanlar = new Set(kotu.error.issues.map((i) => i.path[0]));
  for (const a of ["phone", "password", "kvkk"]) assert.ok(alanlar.has(a), a);
});

test("güvenli yönlendirme: yalnızca site içi yollar", () => {
  assert.equal(guvenliYol("/tasinmaz/abc"), "/tasinmaz/abc");
  for (const k of ["//kotu.com", "https://kotu.com", "/\\kotu.com", null, "/a\r\nb"]) assert.equal(guvenliYol(k), "/panel");
});

const yanit = (status: number, govde: unknown) =>
  new Response(JSON.stringify(govde), { status, headers: { "Content-Type": "application/json" } });

test("hesaplayıcı yanıtı → ekran durumu", async () => {
  assert.equal((await yanitiCoz(yanit(401, { detail: "x" }))).durum, "oturum");
  assert.equal((await yanitiCoz(yanit(404, { detail: { code: "property_not_found" } }))).durum, "bulunamadi");
  assert.equal((await yanitiCoz(yanit(503, { detail: { code: "no_model" } }))).durum, "veri_toplaniyor");
  assert.deepEqual(await yanitiCoz(yanit(503, { detail: { code: "db_unavailable" } })), { durum: "hizmet_yok", kod: "db_unavailable" });
  assert.equal((await yanitiCoz(new Response("<html>", { status: 502 }))).durum, "uyaniyor");
  const g = await yanitiCoz(yanit(422, { detail: { errors: ["gross_area_m2: çok büyük"] } }));
  assert.deepEqual(g, { durum: "gecersiz", hatalar: ["gross_area_m2: çok büyük"] });
  const t = await yanitiCoz(yanit(200, { price: 1, price_lower: 1, price_upper: 2 }));
  assert.equal(t.durum, "tamam");
});

test("biçimler: Türkçe yüzde ve kısa TL", () => {
  assert.equal(formatYuzde(16.3), "+%16,3");
  assert.equal(formatYuzde(-4), "−%4");
  assert.match(formatTLKisa(7_980_405), /7,98/);
});

import { gorunenDeger } from "./katki-metni.ts";
import type { Katki } from "./hesaplayici-types.ts";

test("katkı değerleri ham kod yerine okunur metin (kullanıcı ekranı 2026-12-13)", () => {
  const k = (feature: Katki["feature"], value_num: number | null, value_text: string | null) =>
    ({ feature, label_tr: "", pct_effect: 0, try_effect: 0, is_imputed: false, value_num, value_text }) as Katki;
  const adlar = { mahalle: "Bostanlı Mahallesi", ilce: "Karşıyaka", tur: "Daire" };
  assert.equal(gorunenDeger(k("location", 1, "neighborhood_id"), ["unseen_neighborhood"], adlar), "Karşıyaka geneli");
  assert.equal(gorunenDeger(k("location", 1, "neighborhood_id"), [], adlar), "Bostanlı Mahallesi");
  assert.equal(gorunenDeger(k("location", 470, "district_id"), [], adlar), "Karşıyaka geneli");
  assert.equal(gorunenDeger(k("property_type", null, "apartment"), [], adlar), "Daire");
  assert.equal(gorunenDeger(k("net_gross_ratio", 0.85, null), [], adlar), "%85");
  assert.equal(gorunenDeger(k("gross_area", 120, null), [], adlar), "120 m²");
  assert.equal(gorunenDeger(k("building_age", 10, null), [], adlar), "10 yıl");
  assert.equal(gorunenDeger(k("floor", null, "bilinmiyor"), [], adlar), "bilinmiyor");
  assert.equal(gorunenDeger(k("floor", 0, "zemin"), [], adlar), "Zemin kat");
  assert.equal(gorunenDeger(k("floor", -1, "bodrum"), [], adlar), "Bodrum (−1)".replace("−", "-"));
  assert.equal(gorunenDeger(k("floor", 3, "1-3"), [], adlar), "3. kat");
});

import { sifreYenileSema } from "./kayit-sema.ts";

test("şifre yenileme: iki şifre aynı olmalı; model izni isteğe bağlı", () => {
  assert.ok(sifreYenileSema.safeParse({ password: "12345678", password2: "12345678" }).success);
  const r = sifreYenileSema.safeParse({ password: "12345678", password2: "12345679" });
  assert.ok(!r.success && r.error.issues[0].path[0] === "password2");
  const temel = { full_name: "Ada Y", email: "a@b.co", phone: "0532 123 45 67", password: "12345678", kvkk: "on" };
  assert.equal(kayitSema.parse(temel).model_izni, undefined);
  assert.equal(kayitSema.parse({ ...temel, model_izni: "on" }).model_izni, "on");
});

import { yenilemedeIzinli } from "./sifre-yenileme.ts";

test("şifre yenileme oturumunda yalnızca yenileme sayfası ve yardımcı yollar açık", () => {
  for (const y of ["/sifre-yenile", "/auth/confirm", "/kvkk"]) assert.ok(yenilemedeIzinli(y), y);
  for (const y of ["/", "/panel", "/tasinmaz/yeni", "/tasinmaz/abc", "/api/isit", "/sifre-yenile-x"]) assert.ok(!yenilemedeIzinli(y), y);
});
