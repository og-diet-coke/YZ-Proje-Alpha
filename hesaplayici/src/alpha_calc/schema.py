"""DB sözleşmesi: Hesaplayıcı'nın bağımlı olduğu sütun adları TEK yerde.

Tüm adlar 2026-11-18'de canlı şemadan (public.v_training_dataset) TEYİT EDİLDİ.
DB tarafında ad/anlam değişirse yalnızca burası güncellenir ve YENİ MODEL SÜRÜMÜ gerekir.
"""
from __future__ import annotations
from dataclasses import dataclass


@dataclass(frozen=True)
class Cols:
    # v_training_dataset sütunları (✅ canlı şemada doğrulandı)
    gross: str = "gross_area_m2"
    net: str = "net_area_m2"
    age: str = "building_age"
    floor: str = "floor"
    neighborhood: str = "neighborhood_id"
    street: str = "street_id"          # v1 modelde kullanılmıyor (çok seyrek)
    target: str = "target_price"
    target_kind: str = "target_kind"   # 'final' | 'asking'
    district: str = "district_id"
    prop_type: str = "property_type_code"
    listed_at: str = "listed_at"       # zaman etkisi (enflasyon) için ŞART
    listing_type: str = "listing_type" # 'sale' | 'rent' — AYRI modeller (fiyat ölçekleri farklı)
    listing_id: str = "listing_id"
    property_id: str = "property_id"   # sızıntısız (property bazlı) bölme için


COLS = Cols()

# property_types.floor_applicable = false olan kodlar (canlı şema: villa, detached_house).
# Görünümde floor_applicable sütunu YOK; db.read_training_dataset property_types'tan birleştirir.
FLOOR_NOT_APPLICABLE_TYPES = frozenset({"villa", "detached_house"})


@dataclass(frozen=True)
class Config:
    # Başlangıç eşikleri — gerçek veriyle ayarlanacak, keyfi kabul edilmeli
    min_rows_baseline: int = 30
    min_rows_regression: int = 200
    confidence_level: float = 0.80
    # Uç değer işaretleme (grup içi IQR çarpanları)
    k_suspect: float = 1.5
    k_extreme: float = 3.0
    min_group: int = 15
    # Ridge "gözlem-eşdeğeri" ceza değerleri (büyük = konum etkisi daha çok çekilir)
    pen_district: float = 2.0
    pen_neighborhood: float = 8.0
    pen_other_cat: float = 2.0
    pen_numeric: float = 1.0
    huber_c: float = 1.345
    # Eğitim verisinde net alan HİÇ yoksa (ör. Kaggle İzmir) kullanılan net/brüt oranı. Türkiye'de konutlarda
    # tipik aralık 0,80–0,90; değer keyfidir ve 'tahmin edildi' olarak işaretlenir.
    default_net_gross_ratio: float = 0.85


CONFIG = Config()
