"""veritabani/veri/konum/mahalleler.csv → public.districts + public.neighborhoods  (TEKRAR ÇALIŞTIRILABİLİR).

* İller migration'da zaten var (81); eşleme plaka koduyla (`provinces.plate_code`).
* İlçe ve mahalle eşlemesi `tr_normalize(ad)` ile; var olan kayıt değiştirilmez (`on conflict do nothing`).
  Bu yüzden betik birden çok kez çalıştırılabilir; yeni PTT listesindeki YENİ adlar eklenir, eskiler silinmez
  (taşınmazlar eski mahalleye bağlı olabilir — kaldırma ayrı ve bilinçli bir iştir).
* Posta kodu şemada sütun olmadığı için yüklenmez (CSV'de durur).

Kullanım:
  python veritabani/betikler/konum_yukle.py                             # hesaplayici/.env içindeki ALPHA_DATABASE_URL ile yükle
  python veritabani/betikler/konum_yukle.py --db "$DATABASE_URL"        # bağlantı dizesini açıkça ver
  python veritabani/betikler/konum_yukle.py --sql-dir cikti/            # yalnızca SQL dosyaları üret
"""
from __future__ import annotations
import argparse
import csv
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CSV = ROOT / "veritabani" / "veri" / "konum" / "mahalleler.csv"
ENV_FILE = ROOT / "hesaplayici" / ".env"


def dsn_from_env() -> str | None:
    """Önce ortam değişkeni, yoksa hesaplayici/.env (değer ekrana yazılmaz)."""
    if os.getenv("ALPHA_DATABASE_URL"):
        return os.environ["ALPHA_DATABASE_URL"]
    if ENV_FILE.exists():
        for line in ENV_FILE.read_text(encoding="utf-8-sig").splitlines():
            k, _, v = line.strip().partition("=")
            if k.strip() == "ALPHA_DATABASE_URL" and v.strip():
                return v.split(" #")[0].strip().strip('"').strip("'")
    return None


CHUNK = 6000


def q(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"


def district_sql(rows: list[dict]) -> str:
    vals = sorted({(int(r["plaka"]), r["ilce"]) for r in rows})
    body = ",\n".join(f"({p},{q(n)})" for p, n in vals)
    return f"""insert into public.districts (province_id, name)
select p.id, v.ilce
  from (values
{body}
) as v(plaka, ilce)
  join public.provinces p on p.plate_code = v.plaka
on conflict (province_id, name_normalized) do nothing;"""


def neighborhood_sql(rows: list[dict]) -> str:
    body = ",\n".join(f"({int(r['plaka'])},{q(r['ilce'])},{q(r['mahalle'])})" for r in rows)
    return f"""insert into public.neighborhoods (district_id, name)
select d.id, v.mahalle
  from (values
{body}
) as v(plaka, ilce, mahalle)
  join public.provinces p on p.plate_code = v.plaka
  join public.districts d on d.province_id = p.id and d.name_normalized = public.tr_normalize(v.ilce)
on conflict (district_id, name_normalized) do nothing;"""


def statements(csv_path: Path = CSV) -> list[str]:
    with csv_path.open(encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    return [district_sql(rows)] + [neighborhood_sql(rows[i:i + CHUNK]) for i in range(0, len(rows), CHUNK)]


VERIFY_SQL = """select (select count(*) from public.provinces) as il,
       (select count(*) from public.districts) as ilce,
       (select count(*) from public.neighborhoods) as mahalle"""


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", help="PostgreSQL bağlantı dizesi (verilmezse hesaplayici/.env); depoya/sohbete yazma")
    ap.add_argument("--sql-dir", type=Path, help="yüklemek yerine SQL dosyaları üret")
    ap.add_argument("--csv", type=Path, default=CSV)
    a = ap.parse_args()
    stmts = statements(a.csv)
    if a.sql_dir:
        a.sql_dir.mkdir(parents=True, exist_ok=True)
        for i, s in enumerate(stmts):
            (a.sql_dir / f"{i:02d}.sql").write_text(s, encoding="utf-8")
        print(f"{len(stmts)} SQL dosyası → {a.sql_dir}")
        return 0
    dsn = a.db or dsn_from_env()
    if not dsn:
        print("Bağlantı dizesi yok: hesaplayici/.env içine ALPHA_DATABASE_URL yaz ya da --db ver.", file=sys.stderr)
        return 2
    import psycopg
    print(f"{len(stmts)} adım yükleniyor (tek işlem; hata olursa hiçbir şey yazılmaz)...")
    with psycopg.connect(dsn) as conn:
        with conn.transaction(), conn.cursor() as cur:  # tümü ya da hiçbiri
            for s in stmts:
                cur.execute(s)
        with conn.cursor() as cur:
            cur.execute(VERIFY_SQL)
            il, ilce, mah = cur.fetchone()
    print(f"il={il} ilçe={ilce} mahalle={mah}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
