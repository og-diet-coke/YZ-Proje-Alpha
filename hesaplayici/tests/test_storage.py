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


def test_ayar_bicimi_denetimi_anahtari_mesaja_yazmaz():
    from alpha_calc.storage import config_problems
    ok_url = "https://abcdefghijklmnop.supabase.co"
    gizli = "sb_secret_" + "x" * 30
    assert config_problems(ok_url, gizli) == []
    assert config_problems(ok_url, "eyJ" + "a" * 100) == []
    # kullanıcı hatası (2026-12-13): belgedeki '…' yer tutucusu anahtara karıştı → latin-1 hatası yerine açık mesaj
    p = config_problems(ok_url, "…" + gizli)
    assert any("özel karakter" in m for m in p) and all(gizli not in m for m in p)
    assert any("publishable" in m for m in config_problems(ok_url, "sb_publishable_" + "y" * 30))
    assert any("kısa" in m for m in config_problems(ok_url, "sb_secret_abc"))
    assert any("URL" in m for m in config_problems("https://….supabase.co", gizli))
    assert any("URL" in m for m in config_problems(ok_url + "/rest/v1", gizli))
    assert len(config_problems("", "")) == 2


def test_upload_gecersiz_anahtarla_istek_gondermez(monkeypatch):
    import pytest
    from alpha_calc import storage
    monkeypatch.setenv("ALPHA_SUPABASE_URL", "https://abcdefghijklmnop.supabase.co")
    monkeypatch.setenv("ALPHA_SUPABASE_SERVICE_KEY", "…")
    monkeypatch.setattr(storage.urllib.request, "urlopen", lambda *a, **k: (_ for _ in ()).throw(AssertionError("istek gitmemeli")))
    with pytest.raises(storage.StorageError):
        storage.upload_text("models/x/0.1.0.json", "{}")
