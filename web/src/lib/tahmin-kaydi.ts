import type { Katki, Tahmin } from "./hesaplayici-types.ts";

/** Veri tabanındaki tahmin kaydını (predictions + prediction_contributions) ekrandaki ayrıntılı görünüme çevirir.
 *  Böylece kullanıcı eski bir öneriye döndüğünde ilk gördüğü ayrıntıların aynısını görür. */

export type TahminKaydi = {
  id: string;
  property_id: string | null;
  model_version_id: string;
  predicted_price: number;
  price_lower: number | null;
  price_upper: number | null;
  confidence_level: number | null;
  baseline_price: number | null;
  warnings: string[];
  missing_fields: string[];
  imputed_fields: string[];
  created_at: string;
};

export type KatkiKaydi = {
  feature_name: string;
  feature_value_text: string | null;
  feature_value_num: number | null;
  is_imputed: boolean;
  contribution: number; // log uzayı etkisi
  contribution_try: number | null;
};

export type ModelBilgisi = { name: string; version: string; training_row_count: number | null; trained_at: string | null };

/** Hesaplayıcı'daki LABELS_TR ile aynı (hesaplayici/src/alpha_calc/service.py). */
export const KATKI_ETIKETI: Record<string, string> = {
  gross_area: "Brüt alan", net_gross_ratio: "Net/brüt oranı", building_age: "Bina yaşı",
  floor: "Kat", location: "Konum", property_type: "Taşınmaz türü",
};

export function kayittanTahmin(p: TahminKaydi, katkilar: KatkiKaydi[], model: ModelBilgisi | null): Tahmin {
  const contributions: Katki[] = [...katkilar]
    .sort((a, b) => Math.abs(Number(b.contribution)) - Math.abs(Number(a.contribution))) // API sırası: etkisi büyük önce
    .map((k) => ({
      feature: k.feature_name as Katki["feature"],
      label_tr: KATKI_ETIKETI[k.feature_name] ?? k.feature_name,
      pct_effect: Math.expm1(Number(k.contribution)) * 100, // API ile aynı: expm1(log etkisi) × 100
      try_effect: Number(k.contribution_try ?? 0),
      is_imputed: k.is_imputed,
      value_num: k.feature_value_num === null ? null : Number(k.feature_value_num),
      value_text: k.feature_value_text,
    }));
  const fiyat = Number(p.predicted_price);
  return {
    price: fiyat,
    price_lower: p.price_lower === null ? fiyat : Number(p.price_lower),
    price_upper: p.price_upper === null ? fiyat : Number(p.price_upper),
    confidence_level: p.confidence_level === null ? 0.8 : Number(p.confidence_level),
    currency: "TRY",
    tier: p.warnings.includes("baseline_estimate_low_data") ? "baseline" : "regression",
    base_price: p.baseline_price === null ? fiyat : Number(p.baseline_price),
    // Model sürümleri tablosunu kullanıcı yalnızca AKTİF model için okuyabilir (RLS); eski sürümde ad bilinmez.
    model: {
      label: model ? `${model.name} ${model.version}` : "önceki model sürümü",
      trained_at: model?.trained_at ?? "",
      n_train: model?.training_row_count ?? 0,
    },
    contributions,
    missing_fields: p.missing_fields,
    imputed_fields: p.imputed_fields,
    warnings: p.warnings,
    saved: true,
    reused: false,
    prediction_id: p.id,
    property_id: p.property_id,
  };
}

/** İki önerinin orta değerleri arasındaki yüzde değişim (önceki → sonraki). */
export function degisimYuzdesi(onceki: number, sonraki: number): number {
  return onceki > 0 ? ((sonraki - onceki) / onceki) * 100 : 0;
}
