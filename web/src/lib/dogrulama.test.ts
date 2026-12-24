import { test } from "node:test";
import assert from "node:assert/strict";
import { dbKisitHatasi, tasinmazDogrula } from "./tasinmaz-sema.ts";
import { kayitSema } from "./kayit-sema.ts";
import { guvenliYol } from "./guvenli-yonlendirme.ts";
import { yanitiCoz } from "./hesaplayici-yanit.ts";
import { formatYuzde, formatTLKisa } from "./format.ts";
import { amacEtiketi, amacOku, ayniTurMu, kiraMi, oneriAraligi } from "./kiralik.ts";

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

test("taşınmaz: alan hiç yoksa hata, mahalle zorunlu, amaç yalnızca satış/kira", () => {
  const r = tasinmazDogrula({ ...temel, amac: "takas", neighborhood_id: "" });
  assert.ok(!r.ok);
  assert.ok(r.hatalar.gross_area_m2 && r.hatalar.neighborhood_id && r.hatalar.amac);
  const k = tasinmazDogrula({ ...temel, amac: "rent", gross_area_m2: "90" });
  assert.ok(k.ok);
  assert.equal(k.veri.amac, "rent");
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
  // Kodsuz 404 (FastAPI "Not Found" ya da Render yönlendirme sayfası) = yanlış servis adresi, "taşınmaz yok" değil
  assert.deepEqual(await yanitiCoz(yanit(404, { detail: "Not Found" })), { durum: "hizmet_yok", kod: "hesaplayici_adresi" });
  assert.deepEqual(await yanitiCoz(new Response("Not Found", { status: 404 })), { durum: "hizmet_yok", kod: "hesaplayici_adresi" });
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
  assert.equal(formatTLKisa(7_980_405), "₺7,98 Mn");
  assert.equal(formatTLKisa(3_200_000), "₺3,2 Mn"); // sondaki sıfır yazılmaz (sunucu = tarayıcı)
  assert.equal(formatTLKisa(850_000), "₺850 B");
  assert.equal(formatTLKisa(1_250_000_000), "₺1,25 Mr");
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

import { kayittanTahmin, degisimYuzdesi } from "./tahmin-kaydi.ts";
import { tasinmazBasligi, ozellikOzeti } from "./tasinmaz-ozeti.ts";
import { baslikSema } from "./tasinmaz-sema.ts";

test("kayıtlı öneri ayrıntılı görünüme çevrilir (kullanıcı isteği 2026-12-14)", () => {
  const p = {
    id: "p1", property_id: "t1", model_version_id: "m1", predicted_price: "4821144", price_lower: "3014933",
    price_upper: "7709432", confidence_level: "0.800", baseline_price: "7435650",
    warnings: ["unseen_district"], missing_fields: [], imputed_fields: [], created_at: "2026-12-15T01:09:00Z",
  } as never;
  const k = [
    { feature_name: "floor", feature_value_text: "1-3", feature_value_num: 2, is_imputed: false, contribution: -0.001, contribution_try: -5297 },
    { feature_name: "gross_area", feature_value_text: null, feature_value_num: "100", is_imputed: false, contribution: -0.1908, contribution_try: -1151174 },
  ] as never;
  const t = kayittanTahmin(p, k, { name: "price_sale", version: "0.1.1", training_row_count: 5505, trained_at: null });
  assert.equal(t.price, 4821144);
  assert.equal(t.price_lower, 3014933);
  assert.equal(t.confidence_level, 0.8);
  assert.equal(t.tier, "regression");
  assert.equal(t.model.label, "price_sale 0.1.1");
  assert.deepEqual(t.contributions.map((c) => c.feature), ["gross_area", "floor"]); // büyük etki önce
  assert.equal(t.contributions[0].label_tr, "Brüt alan");
  assert.equal(Math.round(t.contributions[0].pct_effect * 10) / 10, -17.4); // ekrandaki −%17,4
  assert.equal(t.contributions[0].value_num, 100);
  assert.equal(kayittanTahmin(p, [], null).model.label, "önceki model sürümü");
  assert.equal(Math.round(degisimYuzdesi(100, 103)), 3);
});

test("başlık: kullanıcı adı öncelikli; yoksa mahalle · tür; özellik özeti ayırt edici", () => {
  assert.equal(tasinmazBasligi({ title: "  Annemin evi " }, "Bostanlı Mahallesi", "Daire"), "Annemin evi");
  assert.equal(tasinmazBasligi({ title: null }, "Alacamescit Mahallesi", "Daire"), "Alacamescit Mahallesi · Daire");
  const t = { title: null, gross_area_m2: 100, net_area_m2: 93, building_age: 30, floor: 2, building_total_floors: 6 };
  assert.equal(ozellikOzeti(t), "100 m² brüt · 93 m² net · 30 yaşında · 2. kat / 6 katlı");
  assert.equal(ozellikOzeti({ ...t, net_area_m2: null, floor: 0, building_age: 0 }), "100 m² brüt · yeni bina · zemin kat / 6 katlı");
  assert.equal(ozellikOzeti(t, false), "100 m² brüt · 93 m² net · 30 yaşında");
  assert.equal(baslikSema.parse("  Deniz   manzaralı  "), "Deniz manzaralı");
  assert.equal(baslikSema.parse("   "), undefined);
  assert.ok(!baslikSema.safeParse("x".repeat(81)).success);
});

import { yanitlariTopla, METIN_SINIRI } from "./geri-bildirim.ts";

test("geri bildirim: yalnızca bilinen sorular ve geçerli seçenekler saklanır", () => {
  const fd = new FormData();
  fd.set("genel", "5");
  fd.append("ozellikler", "kiralik");
  fd.append("ozellikler", "kiralik");
  fd.append("ozellikler", "uydurma");
  fd.set("hiz", "roket"); // geçersiz seçenek → atılır
  fd.set("hatalar", "  giriş   yaparken\nhata  ");
  fd.set("bilinmeyen_alan", "x");
  const r = yanitlariTopla(fd);
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.yanitlar, { genel: "5", hatalar: "giriş yaparken hata", ozellikler: ["kiralik"] });
});

test("geri bildirim: boş form ve çok uzun metin reddedilir", () => {
  assert.equal(yanitlariTopla(new FormData()).ok, false);
  const fd = new FormData();
  fd.set("diger", "a".repeat(METIN_SINIRI + 1));
  assert.equal(yanitlariTopla(fd).ok, false);
});

test("taşınmaz: gerçekçi alan alt sınırı (brüt 25, net 20)", () => {
  const r = tasinmazDogrula({ ...temel, gross_area_m2: "1", net_area_m2: "1" });
  assert.ok(!r.ok);
  assert.match(r.hatalar.gross_area_m2, /en az 25/);
  assert.match(r.hatalar.net_area_m2, /en az 20/);
  assert.ok(tasinmazDogrula({ ...temel, gross_area_m2: "25", net_area_m2: "20" }).ok);
});

test("taşınmaz: bina yaşı sınırı ile göre (100; tarihi illerde 150)", () => {
  const ankara = { ...temel, province_id: "6", gross_area_m2: "100" };
  assert.ok(tasinmazDogrula({ ...ankara, building_age: "100" }).ok);
  const r = tasinmazDogrula({ ...ankara, building_age: "120" });
  assert.ok(!r.ok);
  assert.match(r.hatalar.building_age, /en fazla 100/);
  const ist = { ...temel, province_id: "34", gross_area_m2: "100" };
  assert.ok(tasinmazDogrula({ ...ist, building_age: "140" }).ok);
  assert.ok(!tasinmazDogrula({ ...ist, building_age: "250" }).ok);
});

test("taşınmaz: sokak adı boşluklar temizlenir, boşsa yok sayılır, 100 karakter sınırı", () => {
  const r = tasinmazDogrula({ ...temel, gross_area_m2: "100", street_name: "  Kıbrıs   Şehitleri Cd. " });
  assert.ok(r.ok);
  assert.equal(r.veri.street_name, "Kıbrıs Şehitleri Cd.");
  const b = tasinmazDogrula({ ...temel, gross_area_m2: "100", street_name: "   " });
  assert.ok(b.ok);
  assert.equal(b.veri.street_name, undefined);
  assert.ok(!tasinmazDogrula({ ...temel, gross_area_m2: "100", street_name: "x".repeat(101) }).ok);
});

test("taşınmaz: DB sınır hataları alana eşlenir, konum kilidi açıklanır", () => {
  assert.deepEqual(dbKisitHatasi({ message: "Brüt alan en az 25 m² olmalı." }).hatalar, { gross_area_m2: "Brüt alan en az 25 m² olmalı." });
  assert.ok(dbKisitHatasi({ message: "Bu ilde bina yaşı en fazla 100 olabilir." }).hatalar?.building_age);
  assert.match(dbKisitHatasi({ message: "Taşınmazın konumu kayıttan sonra değiştirilemez; …" }).mesaj ?? "", /yeni taşınmaz/);
  assert.match(dbKisitHatasi({ message: "violates check constraint x" }).mesaj ?? "", /kabul edilmedi/);
});

test("arsa: alan ve imar durumu zorunlu, bina bilgisi atılır, arsa alanları dönüştürülür", async () => {
  const arsa = { ...temel, property_type_code: "land" };
  const r0 = tasinmazDogrula({ ...arsa });
  assert.ok(!r0.ok);
  assert.match(r0.hatalar.gross_area_m2, /Arsa alanını/);
  assert.match(r0.hatalar.arsa_imar, /İmar/);
  const r = tasinmazDogrula({ ...arsa, gross_area_m2: "5000", arsa_imar: "tarla", arsa_emsal: "0.3", arsa_yola_cephe: "evet",
    arsa_tapu: "hisseli", building_age: "300", net_area_m2: "10", floor: "2" });
  assert.ok(r.ok);
  assert.equal(r.veri.building_age, undefined);
  assert.equal(r.veri.net_area_m2, undefined);
  assert.equal(r.veri.floor, undefined);
  assert.equal(r.veri.arsa_yola_cephe, true);
  assert.equal(r.veri.arsa_emsal, 0.3);
  assert.ok(!tasinmazDogrula({ ...arsa, gross_area_m2: "500", arsa_imar: "kale" }).ok);
  assert.ok(!tasinmazDogrula({ ...arsa, gross_area_m2: "500", arsa_imar: "konut", arsa_emsal: "40" }).ok);
});

test("arsa: daire seçilince arsa alanları atılır; nitelik birleştirme eski arsa anahtarlarını siler", async () => {
  const r = tasinmazDogrula({ ...temel, gross_area_m2: "100", arsa_imar: "tarla" });
  assert.ok(r.ok);
  assert.equal(r.veri.arsa_imar, undefined);
  const { niteliklerBirlestir } = await import("./arsa.ts");
  const eski = { listing_intent: "sale", arsa_imar: "tarla", arsa_tapu: "hisseli", baska: 1 };
  assert.deepEqual(niteliklerBirlestir(eski, false, {}, "sale"), { listing_intent: "sale", baska: 1 });
  assert.deepEqual(niteliklerBirlestir(eski, true, { arsa_imar: "konut", arsa_emsal: undefined }, "sale"),
    { listing_intent: "sale", baska: 1, arsa_imar: "konut" });
});

test("arsa: özet satırı", async () => {
  const { ozellikOzeti } = await import("./tasinmaz-ozeti.ts");
  const t = { title: null, gross_area_m2: 5000, net_area_m2: null, building_age: null, floor: null, building_total_floors: null,
    property_type_code: "land", attributes: { arsa_imar: "bag_bahce", arsa_tapu: "mustakil" } };
  assert.equal(ozellikOzeti(t, false), "5.000 m² arsa · Bağ / bahçe · Müstakil tapu");
});

test("kiralık: amaç okuma, kira önerisini tanıma ve aralık metni", () => {
  assert.equal(amacOku({ listing_intent: "rent" }), "rent");
  assert.equal(amacOku({ listing_intent: "sale" }), "sale");
  assert.equal(amacOku(null), "sale");
  assert.equal(amacEtiketi("rent"), "Kiralık");
  const satis = { predicted_price: 7_980_405, price_lower: 6_300_000, price_upper: 22_520_000, warnings: ["unseen_district"] };
  const kira = { predicted_price: 19_941, price_lower: 12_036, price_upper: 33_039, warnings: ["rent_from_sale_ratio"] };
  assert.ok(kiraMi(kira) && !kiraMi(satis) && !kiraMi({ warnings: null }));
  assert.equal(oneriAraligi(satis), "₺6,3 Mn – ₺22,52 Mn");
  assert.match(oneriAraligi(kira), /^₺12\.036 – ₺33\.039 \/ ay$/);
  assert.ok(!ayniTurMu(satis, kira) && ayniTurMu(kira, kira));
});

test("captcha jetonu: yoksa ya da boşsa gönderilmez", async () => {
  const { captchaJetonu, CAPTCHA_ALANI } = await import("./captcha.ts");
  const fd = new FormData();
  assert.equal(captchaJetonu(fd), undefined);
  fd.set(CAPTCHA_ALANI, "   ");
  assert.equal(captchaJetonu(fd), undefined);
  fd.set(CAPTCHA_ALANI, " jeton-123 ");
  assert.equal(captchaJetonu(fd), "jeton-123");
});
