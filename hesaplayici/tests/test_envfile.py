from alpha_calc.envfile import load_dotenv


def test_env_dosyasi_okunur_ama_tanimli_degiskeni_ezmez(tmp_path, monkeypatch):
    f = tmp_path / ".env"
    f.write_text('﻿# yorum\nALPHA_T1="a b"  # not\nALPHA_T2=yeni\nBOS=\n', encoding="utf-8")
    monkeypatch.delenv("ALPHA_T1", raising=False)
    monkeypatch.setenv("ALPHA_T2", "eski")
    keys = load_dotenv(f)
    import os
    assert keys == ["ALPHA_T1"]
    assert os.environ["ALPHA_T1"] == "a b" and os.environ["ALPHA_T2"] == "eski" and "BOS" not in os.environ
    monkeypatch.delenv("ALPHA_T1")


def test_dosya_yoksa_bos(tmp_path):
    assert load_dotenv(tmp_path / "yok.env") == []
