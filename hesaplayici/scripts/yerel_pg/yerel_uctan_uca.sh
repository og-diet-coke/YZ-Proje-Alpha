#!/usr/bin/env bash
# Hesaplayıcı API'sini GERÇEK şemaya (veritabani/supabase/migrations) karşı yerelde uçtan uca dener:
# yerel PostgreSQL → migration'lar → deneme verisi → sentetik demo modeli kaydı (psycopg) → uvicorn →
# JWT'li HTTP istekleri → tahmin kaydı + RLS denetimi. Uzak veri tabanına HİÇBİR ŞEY yazmaz.
# Gereken: PostgreSQL 15+ sunucu ikilileri (initdb, pg_ctl), psql, pip install -e ".[dev,db]"
# Kullanım:  PGBIN=/usr/lib/postgresql/16/bin bash scripts/yerel_pg/yerel_uctan_uca.sh
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../../.." && pwd)"
PGBIN="${PGBIN:-$(dirname "$(command -v initdb || echo /usr/lib/postgresql/16/bin/initdb)")}"
WORK="${WORK:-$(mktemp -d)}"; PORT="${PORT:-54329}"; API_PORT="${API_PORT:-8765}"
RUN=(); [ "$(id -u)" = 0 ] && { chown -R postgres "$WORK"; RUN=(su postgres -c); }
pg() { if [ ${#RUN[@]} -gt 0 ]; then "${RUN[@]}" "$*"; else bash -c "$*"; fi; }
pg "$PGBIN/initdb -D $WORK/data -A trust -U postgres >/dev/null"
pg "$PGBIN/pg_ctl -D $WORK/data -o '-p $PORT -k $WORK' -l $WORK/pg.log start >/dev/null"
trap 'pkill -f "uvicorn alpha_calc.api:app --port $API_PORT" || true; pg "$PGBIN/pg_ctl -D $WORK/data stop -m fast >/dev/null"' EXIT
PSQL=(psql -h "$WORK" -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q -t -A)
"${PSQL[@]}" -c "create database alpha"
"${PSQL[@]}" -d alpha -f "$HERE/supabase_taklit.sql"
for f in "$ROOT"/veritabani/supabase/migrations/*.sql; do "${PSQL[@]}" -d alpha -f "$f" >/dev/null; done
"${PSQL[@]}" -d alpha -f "$HERE/deneme_verisi.sql" >/dev/null
echo "[OK] migration'lar + deneme verisi"

export ALPHA_DATABASE_URL="postgresql://postgres@/alpha?host=$WORK&port=$PORT"
export ALPHA_SUPABASE_URL=https://ornek.supabase.co ALPHA_MODEL_CACHE="$WORK/cache"
export ALPHA_JWT_SECRET="yerel-deneme-$(od -An -tx1 -N16 /dev/urandom | tr -d ' \n')"
cd "$ROOT/hesaplayici"
python3 - <<'PY'
import os
from pathlib import Path
from alpha_calc import db
from alpha_calc.synthetic import make_synthetic
from alpha_calc.training import train
b = train(make_synthetic(), label="demo_synthetic_sale-0.0.1 (SENTETİK DEMO)")
with db.connect() as conn:
    mv = db.register_model(conn, b, "demo_synthetic_sale", "0.0.1",
                           artifact_path="models/demo_synthetic_sale/0.0.1.json", notes="SENTETİK DEMO")
    db.activate_model(conn, mv)
c = Path(os.environ["ALPHA_MODEL_CACHE"]); c.mkdir(parents=True, exist_ok=True)
(c / f"{mv}.json").write_text(b.to_json(), encoding="utf-8")   # Storage yerine yerel önbellek
print("[OK] model kaydedildi ve aktifleştirildi:", mv)
PY
uvicorn alpha_calc.api:app --port "$API_PORT" > "$WORK/api.log" 2>&1 &
for _ in $(seq 30); do curl -sf "localhost:$API_PORT/health" >/dev/null && break; sleep 0.3; done

tok() { python3 -c "import jwt,time,os;n=int(time.time());print(jwt.encode({'sub':'$1','role':'authenticated','aud':'authenticated','iss':'https://ornek.supabase.co/auth/v1','iat':n,'exp':n+600},os.environ['ALPHA_JWT_SECRET'],'HS256'))"; }
call() { curl -s -o "$WORK/r.json" -w "%{http_code}" -X POST "localhost:$API_PORT/v1/predict" -H 'content-type: application/json' "$@" -d '{"property_id":"cccccccc-cccc-4ccc-8ccc-cccccccccccc"}'; }
OWNER=$(tok aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa); OTHER=$(tok bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb)
[ "$(call)" = 401 ] && echo "[OK] anahtarsız istek → 401"
[ "$(call -H "authorization: Bearer $OTHER")" = 404 ] && echo "[OK] başkasının taşınmazı → 404"
[ "$(call -H "authorization: Bearer $OWNER")" = 200 ] && python3 -c "import json;j=json.load(open('$WORK/r.json'));assert j['saved'];print('[OK] sahibi → 200, kaydedildi:', f\"{j['price']:,} TRY [{j['price_lower']:,}–{j['price_upper']:,}]\")"
"${PSQL[@]}" -d alpha <<'SQL'
select '[OK] DB: tahmin=' || (select count(*) from predictions) || ' katkı=' || (select count(*) from prediction_contributions);
begin; set local role authenticated; set local request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select '[OK] RLS: sahibi kendi tahminini görüyor = ' || count(*) from predictions; commit;
begin; set local role authenticated; set local request.jwt.claim.sub = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
select '[OK] RLS: başkası görüyor = ' || count(*) from predictions; commit;
SQL
