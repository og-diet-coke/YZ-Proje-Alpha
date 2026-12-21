/** Hesaplayıcı API sözleşmesi (docs/hesaplayici/roller-arasi-talimatlar.md bölüm 2). Tarayıcıda da kullanılabilir. */

export type Katki = {
  feature: "gross_area" | "net_gross_ratio" | "building_age" | "floor" | "location" | "property_type";
  label_tr: string;
  pct_effect: number;
  try_effect: number;
  is_imputed: boolean;
  value_num: number | null;
  value_text: string | null;
};

export type Tahmin = {
  price: number;
  price_lower: number;
  price_upper: number;
  confidence_level: number;
  currency: "TRY";
  tier: "regression" | "baseline";
  base_price: number;
  model: { label: string; trained_at: string; n_train: number };
  contributions: Katki[];
  missing_fields: string[];
  imputed_fields: string[];
  warnings: string[];
  saved: boolean;
  /** Bilgiler ve model son öneriden beri değişmediği için yeni kayıt açılmadı; prediction_id son öneridir. */
  reused?: boolean;
  prediction_id: string | null;
  property_id: string | null;
};

/** Ekran durumları — her biri ayrı bir görünüm. */
export type TahminSonucu =
  | { durum: "tamam"; tahmin: Tahmin }
  | { durum: "veri_toplaniyor" }              // 503 no_model
  | { durum: "uyaniyor" }                     // zaman aşımı / bağlantı: Render ücretsiz katman uykudan uyanıyor
  | { durum: "oturum" }                       // 401
  | { durum: "bulunamadi" }                   // 404
  | { durum: "gecersiz"; hatalar: string[] }  // 422
  | { durum: "hizmet_yok"; kod?: string };    // diğer 5xx / yapılandırma

export const UYARI_METNI: Record<string, string> = {
  imputed_values_widen_interval: "Bazı bilgiler eksik olduğu için tahmin edildi; aralık bu yüzden genişledi.",
  baseline_estimate_low_data: "Bu bölge için veri az; yaklaşık bir istatistiksel tahmin gösteriliyor.",
  unseen_district: "Bu ilçe için henüz yeterli ilan verisi yok; tahminin güveni düşük.",
  unseen_neighborhood: "Bu mahalle için ayrı veri yok; tahmin ilçe geneline göre yapıldı.",
  net_gross_ratio_low: "Net alan, brüt alana göre alışılmadık derecede küçük. Değerleri kontrol edin.",
  area_unusually_large: "Alan alışılmadık derecede büyük. Değeri kontrol edin.",
  regional_price_level:
    "Fiyat düzeyi, TCMB'nin bu il (ya da bölge) için yayımladığı ortalama konut m² fiyatına göre ayarlandı. İlçe ve mahalle farkları henüz modelde yok; aralık bu yüzden geniş.",
  rent_from_sale_ratio:
    "Kiralık ilan verimiz henüz yok. Bu öneri, evin tahmini satış değerinin TCMB'nin bu il için yayımladığı ortalama kira/fiyat oranıyla aylık kiraya çevrilmesiyle hesaplandı; aralık bu yüzden geniş.",
  no_final_price_training_data: "Gerçekleşen satış fiyatı verisi yok; tahmin ilan fiyatlarına dayanıyor.",
};

/** Düşük güven gösterilecek mi? (docs: tier=baseline veya belirli uyarılar) */
export function dusukGuven(t: Pick<Tahmin, "tier" | "warnings">): boolean {
  return t.tier === "baseline" || t.warnings.some((w) => ["baseline_estimate_low_data", "unseen_district"].includes(w));
}
