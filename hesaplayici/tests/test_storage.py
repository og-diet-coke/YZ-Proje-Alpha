"""Storage istemcisi: yol doğrulama ve anahtar başlıkları (ağ yok)."""
import pytest
from alpha_calc import storage


def test_object_url_and_path_validation():
    assert storage._object_url("https://x.supabase.co", "models/price_sale/0.1.0.json") == \
        "https://x.supabase.co/storage/v1/object/models/price_sale/0.1.0.json"
    for bad in ("models", "/x.json", "models/../secret.json"):
        with pytest.raises(storage.StorageError):
            storage._object_url("https://x.supabase.co", bad)


def test_headers_for_legacy_and_new_keys():
    assert storage._headers("eyJabc")["Authorization"] == "Bearer eyJabc"
    assert "Authorization" not in storage._headers("sb_secret_abc")


def test_missing_config_raises(monkeypatch):
    monkeypatch.delenv("ALPHA_SUPABASE_URL", raising=False); monkeypatch.delenv("ALPHA_SUPABASE_SERVICE_KEY", raising=False)
    with pytest.raises(storage.StorageError):
        storage.download_text("models/a/b.json")
