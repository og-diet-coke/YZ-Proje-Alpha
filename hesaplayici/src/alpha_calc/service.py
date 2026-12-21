"""Tahmin orkestrasyonu: doğrula → doldur/bayrakla → tahmin → katkılar → aralık. Web/DB'den bağımsız."""
from __future__ import annotations
import time
import numpy as np
import pandas as pd
from .features import floor_category, prepare
from .schema import COLS, CONFIG
from .training import Bundle, InsufficientData
from .uncertainty import q_for

LABELS_TR = {"gross_area": "Brüt alan", "net_gross_ratio": "Net/brüt oranı", "building_age": "Bina yaşı",
             "floor": "Kat", "location": "Konum", "property_type": "Taşınmaz türü"}


class ModelOutputError(RuntimeError):
    """Model sonlu/anlamlı bir fiyat üretemedi — kayda yazılmaz, 503 model_output_invalid döner."""


MIN_GROSS_M2, MIN_NET_M2, MAX_BUILDING_AGE = 25, 20, 150
MAX_ABS_LOG_EFFECT = float(np.log(1000))  # tek özellik fiyatı 1000 kattan fazla değiştiremez


class ValidationError(ValueError):
    def __init__(self, errors: list[str]):
        super().__init__("; ".join(errors)); self.errors = errors


class Predictor:
    def __init__(self, bundle: Bundle, c=COLS, cfg=CONFIG):
        self.b, self.c, self.cfg = bundle, c, cfg
        if bundle.ridge is None and bundle.baseline is None:
            raise InsufficientData("Aktif model yok.")

    # -- girdi doğrulama (DB'deki sert CHECK'leri yansıtır; yumuşak olanlar uyarı) --
    def _frame(self, inp: dict):
        c, errs, warns = self.c, [], []
        row = {k: inp.get(k) for k in (c.gross, c.net, c.age, c.floor, c.district, c.neighborhood, c.prop_type)}
        df = pd.DataFrame([row])
        for k in (c.gross, c.net, c.age, c.floor, c.district, c.neighborhood):
            df[k] = pd.to_numeric(df[k], errors="coerce")
        g, n, a = df[c.gross].iloc[0], df[c.net].iloc[0], df[c.age].iloc[0]
        if str(inp.get(c.prop_type) or "") == "land":
            # Arsa (2026-12-16): model konut ilanlarıyla eğitildi; arsa için anlamlı fiyat üretemez.
            raise ValidationError(["Arsa için fiyat önerisi henüz verilemiyor"])
        if pd.isna(df[c.district].iloc[0]): errs.append("district_id gerekli")
        if pd.isna(g) and pd.isna(n): errs.append("gross_area_m2 veya net_area_m2 gerekli")
        if not pd.isna(g) and g <= 0: errs.append("gross_area_m2 > 0 olmalı")
        if not pd.isna(n) and n <= 0: errs.append("net_area_m2 > 0 olmalı")
        if not pd.isna(g) and not pd.isna(n) and n > g: errs.append("net_area_m2, gross_area_m2'den büyük olamaz")
        if not pd.isna(a) and a < 0: errs.append("building_age >= 0 olmalı")
        # Gerçekçi sınırlar (DB trg_25_properties_guard ve web tasinmaz-sema.ts ile aynı; ile göre yaş sınırı
        # DB/web'de — burada il bilinmediği için yalnızca en geniş sınır). Mesajlar web'de kullanıcıya gösterilir.
        if not pd.isna(g) and 0 < g < MIN_GROSS_M2: errs.append(f"Brüt alan en az {MIN_GROSS_M2} m² olmalı")
        if not pd.isna(n) and 0 < n < MIN_NET_M2: errs.append(f"Net alan en az {MIN_NET_M2} m² olmalı")
        if not pd.isna(a) and a > MAX_BUILDING_AGE: errs.append(f"Bina yaşı en fazla {MAX_BUILDING_AGE} olabilir")
        if errs: raise ValidationError(errs)
        if not pd.isna(g) and not pd.isna(n) and n / g < 0.5: warns.append("net_gross_ratio_low")
        if (not pd.isna(g) and g > 500) or (not pd.isna(n) and n > 500): warns.append("area_unusually_large")
        return df, warns

    def predict(self, inp: dict, target_kind: str = "asking") -> dict:
        t0 = time.perf_counter()
        c, b = self.c, self.b
        df, warns = self._frame(inp)
        d = b.imputer.transform(df)
        if d[c.gross].isna().iloc[0]:
            raise ValidationError(["alan bilgisi doldurulamadı"])
        imputed, missing = d["imputed_fields"].iloc[0], d["missing_fields"].iloc[0]
        k_imp = len(imputed)
        if k_imp: warns.append("imputed_values_widen_interval")
        gross, dist, nb = float(d[c.gross].iloc[0]), d[c.district].iloc[0], d[c.neighborhood].iloc[0]

        if b.ridge is not None:
            tier, m = "regression", b.ridge
            P = prepare(d, m.t_ref, target_kind == "final", c)
            base_log, groups = m.explain(P, target_kind == "final")
            log_pred = float(m.predict_log(P)[0])
            q = q_for(b.q_table, k_imp)
            if not m.known("district", dist): warns.append("unseen_district")
            elif not pd.isna(nb) and not m.known("neighborhood", nb): warns.append("unseen_neighborhood")
            if target_kind == "final" and not b.meta.get("kind_counts", {}).get("final"):
                warns.append("no_final_price_training_data")
        else:
            tier, m = "baseline", b.baseline
            base_log, groups = m.explain(gross, dist, nb)
            log_pred = base_log + sum(groups.values())
            q = m.q * (1 + 0.15 * min(k_imp, 2))
            warns.append("baseline_estimate_low_data")
            if int(dist) not in m.dist: warns.append("unseen_district")
            elif not pd.isna(nb) and int(nb) not in m.nb: warns.append("unseen_neighborhood")

        # Bölgesel fiyat düzeyi (calibration.py): model ilçeyi tanımıyorsa (İzmir dışı) konum etkisi ≈ İzmir ortalaması
        # olur; TCMB il/bölge birim fiyatının İzmir'e oranı kadar kaydırılır, il içi belirsizlik kadar aralık genişler.
        cal = b.calibration
        if cal is not None and "unseen_district" in warns:
            adj, info = cal.adjust(dist)
            if info is not None:
                groups["location"] = groups.get("location", 0.0) + adj
                log_pred += adj
                q = cal.widen(q, float(b.meta["confidence_level"]))
                warns.append("regional_price_level")

        # Kira modeli (kira.py): satış tahmini × il kira/fiyat oranı. Etkiler log uzayında aynı kalır; başlangıç noktası
        # (tipik evin değeri) ve tahmin aylık kiraya çevrilir, oranın konut bazındaki belirsizliği kadar aralık genişler.
        if b.rent is not None:
            r = b.rent.for_district(dist)
            if r is None:
                raise ValidationError(["Bu ilçe için kira oranı bulunamadı"])
            ln_r = float(np.log(r[0]))
            log_pred += ln_r
            base_log += ln_r
            q = b.rent.widen(q, float(b.meta["confidence_level"]))
            warns.append("rent_from_sale_ratio")

        # Güvenlik ağı: sayısal bozulma (NaN/sonsuz/0 TL ya da akıl dışı katkı) kayda ve ekrana gitmesin.
        effects = list(groups.values())
        if not (np.isfinite(log_pred) and np.isfinite(base_log) and all(np.isfinite(effects))
                and all(abs(v) <= MAX_ABS_LOG_EFFECT for v in effects)
                and 1e3 <= float(np.exp(log_pred)) < 1e10):
            raise ModelOutputError(f"geçersiz model çıktısı: log_pred={log_pred!r}")
        price, base_price = float(np.exp(log_pred)), float(np.exp(base_log))
        S = sum(groups.values())
        scale = float(np.expm1(S) / S) if abs(S) > 1e-9 else 1.0  # orantılı TL dağıtımı: Σ = tahmin − baz
        flag = {"gross_area": c.gross in imputed, "net_gross_ratio": bool({c.gross, c.net} & set(imputed)),
                "building_age": c.age in imputed, "floor": c.floor in missing,
                "location": c.neighborhood in missing, "property_type": c.prop_type in missing}
        net_v = float(d[c.net].iloc[0])
        fcat = floor_category(d, c).iloc[0]
        ptype = d[c.prop_type].iloc[0] if c.prop_type in d.columns else None
        vals = {  # (value_num, value_text) → prediction_contributions.feature_value_num / feature_value_text
            "gross_area": (gross, None), "net_gross_ratio": (net_v / gross, None),
            "building_age": (float(d[c.age].iloc[0]), None),
            "floor": (None if pd.isna(d[c.floor].iloc[0]) else float(d[c.floor].iloc[0]), fcat),
            "location": ((float(nb) if not pd.isna(nb) else float(dist)), "neighborhood_id" if not pd.isna(nb) else "district_id"),
            "property_type": (None, None if pd.isna(ptype) else str(ptype)),
        }
        contribs = [{"feature": g, "label_tr": LABELS_TR[g], "log_effect": v, "pct_effect": float(np.expm1(v) * 100),
                     "try_effect": base_price * scale * v, "is_imputed": bool(flag.get(g, False)),
                     "value_num": vals[g][0], "value_text": vals[g][1]}
                    for g, v in sorted(groups.items(), key=lambda kv: -abs(kv[1]))]
        return {"price": round(price), "price_lower": round(price * float(np.exp(-q))),
                "price_upper": round(price * float(np.exp(q))), "confidence_level": b.meta["confidence_level"],
                "currency": "TRY", "tier": tier, "target_kind": target_kind, "base_price": round(base_price),
                "listing_type": "rent" if b.rent is not None else "sale", "period": "month" if b.rent is not None else None,
                "model": {"label": b.meta["label"], "trained_at": b.meta["trained_at"], "n_train": b.meta["n_train_total"]},
                "contributions": contribs, "missing_fields": missing, "imputed_fields": imputed,
                "input_snapshot": {k: (None if pd.isna(v) else v) for k, v in inp.items()}, "warnings": warns,
                "latency_ms": int((time.perf_counter() - t0) * 1000)}
