#!/bin/bash
# Postgres local do projeto (sem sudo). Uso: scripts/pg.sh start|stop|init
set -e
DIR="$(cd "$(dirname "$0")/.." && pwd)"
DATA="$DIR/.pg/data"
PORT="${PGPORT_HDTI:-54329}"
case "$1" in
  init)
    [ -d "$DATA" ] || { mkdir -p "$DIR/.pg"; initdb -D "$DATA" -U hdti --auth=trust -E UTF8 --locale=C.UTF-8 >/dev/null; }
    ;;
  start)
    "$0" init
    pg_ctl -D "$DATA" status >/dev/null 2>&1 || pg_ctl -D "$DATA" -o "-p $PORT -k $DIR/.pg -c listen_addresses=127.0.0.1" -l "$DIR/.pg/log" -w start >/dev/null
    for db in hdti hdti_test; do
      psql -h 127.0.0.1 -p "$PORT" -U hdti -d postgres -tAc "select 1 from pg_database where datname='$db'" | grep -q 1 || createdb -h 127.0.0.1 -p "$PORT" -U hdti "$db"
    done
    ;;
  stop) pg_ctl -D "$DATA" stop -m fast ;;
esac
