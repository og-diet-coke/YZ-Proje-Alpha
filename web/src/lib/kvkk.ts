/** Aydınlatma metninin sürümü. Metin değişince güncellenir; kayıtta kullanıcının onayladığı sürüm saklanır. */
export const KVKK_SURUM = "2026-12-24";

/** Veri sorumlusu bilgileri depoda DEĞİL, ortam değişkeninde (depo herkese açık; kişisel bilgi konmaz). */
export function veriSorumlusu() {
  return {
    ad: process.env.VERI_SORUMLUSU_ADI?.trim() || null,
    eposta: process.env.VERI_SORUMLUSU_EPOSTA?.trim() || null,
  };
}
