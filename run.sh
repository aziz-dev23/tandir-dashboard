#!/usr/bin/env bash
# .venv ni faollashtiradi, .env ni yuklaydi va backend (FastAPI) serverni ishga tushiradi
set -e
cd "$(dirname "$0")"
[ -d .venv ] || python3 -m venv .venv
source .venv/bin/activate
if [ -f .env ]; then set -a; source .env; set +a; fi
python -c "import fastapi, uvicorn" 2>/dev/null || pip install -q -r requirements.txt
HOST="${HOST:-127.0.0.1}"
PORT="${PORT:-8000}"
RELOAD_FLAG=""
[ "${RELOAD:-0}" = "1" ] && RELOAD_FLAG="--reload --reload-dir backend"
echo "Tandir: http://$HOST:$PORT   API hujjati: http://$HOST:$PORT/docs"
exec uvicorn backend.main:app --host "$HOST" --port "$PORT" $RELOAD_FLAG
