#!/usr/bin/env bash
# Health check for the BPF & TZLZ server, run by cron every 5 minutes (/etc/cron.d/bpf).
# Exit code = the worst result: 0 ok | 1 warning | 2 critical. One line per check.
#
# Messages are in Azerbaijani (the reader is AIWorks on a phone).
# Alerts go out when the result CHANGES (new problem, different problem, recovery) and again
# every hour while it is not OK, through whatever /etc/bpf-alert.env (0600) sets up:
#   ALERT_TELEGRAM_BOT_TOKEN + ALERT_TELEGRAM_CHAT_ID  -> Telegram
#   ALERT_EMAIL_TO                                     -> e-mail through the app's own Resend key
# Tokens and keys are given to curl on stdin, never on its command line.
# Same approach as the AI Summit monitor; this file is BPF's own.
set -u
cd /srv/bpf || exit 2
DC="docker compose -f docker-compose.prod.yml"
SITE="https://bpf-tzlz.aiworks.az"

worst=0
problems=""
note() { # level name detail
  local label=OK
  [ "$1" -eq 1 ] && label="DİQQƏT"
  [ "$1" -ge 2 ] && label="KRİTİK"
  printf '%s %s: %s\n' "$label" "$2" "$3"
  [ "$1" -gt "$worst" ] && worst="$1"
  [ "$1" -gt 0 ] && problems="${problems}${label} $2: $3"$'\n'
  return 0
}

# 1. containers
# every container of a service (the app runs as several replicas)
for service in db app caddy; do
  ids="$($DC ps -q "$service" 2>/dev/null)"
  if [ -z "$ids" ]; then note 2 "konteyner:$service" "işləmir"; continue; fi
  n=0
  for id in $ids; do
  n=$((n + 1))
  # shellcheck disable=SC2086
  if [ "$(echo $ids | wc -w)" -gt 1 ]; then name="$service#$n"; else name="$service"; fi
  state="$(docker inspect -f '{{.State.Status}}' "$id" 2>/dev/null)"
  health="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$id" 2>/dev/null)"
  restarts="$(docker inspect -f '{{.RestartCount}}' "$id" 2>/dev/null)"
  if [ "$state" != "running" ]; then note 2 "konteyner:$name" "vəziyyəti: $state"
  elif [ "$health" = "unhealthy" ]; then note 2 "konteyner:$name" "sağlam deyil (healthcheck keçmir)"
  elif [ "$health" = "starting" ]; then note 1 "konteyner:$name" "hələ başlayır"
  elif [ "${restarts:-0}" -ge 3 ]; then note 1 "konteyner:$name" "$restarts dəfə yenidən başlayıb"
  else note 0 "konteyner:$name" "$state, sağlamlıq: $health"; fi
  done
done

# 2. the public site through Caddy; /program reads the database, so it proves the DB answers too
for path in / /program; do
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$SITE$path" 2>/dev/null)"
  if [ "$code" = "200" ]; then note 0 "sayt:$path" "HTTP 200"
  else note 2 "sayt:$path" "HTTP ${code:-cavab yoxdur}"; fi
done

# 3. HTTPS certificate (Caddy renews it itself; this catches a renewal that keeps failing)
end="$(echo | openssl s_client -connect bpf-tzlz.aiworks.az:443 -servername bpf-tzlz.aiworks.az 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)"
if [ -z "$end" ]; then note 1 "HTTPS sertifikatı" "oxumaq olmadı"
else
  days=$(( ($(date -d "$end" +%s) - $(date +%s)) / 86400 ))
  if [ "$days" -lt 7 ]; then note 2 "HTTPS sertifikatı" "$days gün sonra bitir"
  elif [ "$days" -lt 20 ]; then note 1 "HTTPS sertifikatı" "$days gün sonra bitir"
  else note 0 "HTTPS sertifikatı" "$days gün qalıb"; fi
fi

# 4. disk and memory
disk="$(df --output=pcent / | tail -1 | tr -dc '0-9')"
if [ "$disk" -ge 90 ]; then note 2 "disk" "${disk}% doludur"
elif [ "$disk" -ge 80 ]; then note 1 "disk" "${disk}% doludur"
else note 0 "disk" "${disk}% doludur"; fi
avail="$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)"
if [ "$avail" -lt 100 ]; then note 2 "yaddaş (RAM)" "${avail} MB boşdur"
elif [ "$avail" -lt 250 ]; then note 1 "yaddaş (RAM)" "${avail} MB boşdur"
else note 0 "yaddaş (RAM)" "${avail} MB boşdur"; fi

# 5. last night's backup
latest="$(ls -1t /srv/bpf-backups/bpf-*.sql.gz 2>/dev/null | head -n1)"
if [ -z "$latest" ]; then note 2 "ehtiyat nüsxə" "heç biri tapılmadı"
else
  age_h=$(( ($(date +%s) - $(stat -c %Y "$latest")) / 3600 ))
  if [ "$age_h" -ge 48 ]; then note 2 "ehtiyat nüsxə" "ən yenisi ${age_h} saat əvvəldir"
  elif [ "$age_h" -ge 26 ]; then note 1 "ehtiyat nüsxə" "ən yenisi ${age_h} saat əvvəldir"
  else note 0 "ehtiyat nüsxə" "ən yenisi ${age_h} saat əvvəldir"; fi
fi

# 6. server errors the app logged ("bpf-error" lines) in the last 10 minutes
errors="$($DC logs --no-log-prefix --since 10m app 2>/dev/null | grep -c '"tag":"bpf-error"')"
errors="${errors:-0}"
if [ "$errors" -ge 20 ]; then note 2 "tətbiq xətaları" "son 10 dəqiqədə $errors"
elif [ "$errors" -ge 1 ]; then
  last_where="$($DC logs --no-log-prefix --since 10m app 2>/dev/null | grep '"tag":"bpf-error"' | tail -n1 | sed -n 's/.*"where":"\([^"]*\)".*/\1/p')"
  note 1 "tətbiq xətaları" "son 10 dəqiqədə $errors, sonuncu: ${last_where:-?}"
else note 0 "tətbiq xətaları" "son 10 dəqiqədə yoxdur"; fi

case "$worst" in 0) echo "ÜMUMİ: OK" ;; 1) echo "ÜMUMİ: DİQQƏT" ;; *) echo "ÜMUMİ: KRİTİK" ;; esac

# 7. alerts: on a change of result, and repeated hourly while not OK
alert_env="${ALERT_ENV_FILE:-/etc/bpf-alert.env}"
if [ -r "$alert_env" ]; then
  # shellcheck disable=SC1090
  . "$alert_env"
fi
tg=0; mail=0
[ -n "${ALERT_TELEGRAM_BOT_TOKEN:-}" ] && [ -n "${ALERT_TELEGRAM_CHAT_ID:-}" ] && tg=1
[ -n "${ALERT_EMAIL_TO:-}" ] && mail=1
if [ "$tg" -eq 1 ] || [ "$mail" -eq 1 ]; then
  state_file="/var/lib/bpf/monitor-alert.state"
  now="$(date +%s)"
  signature="$worst|$(printf '%s' "$problems" | sed 's/: .*//' | sort | tr '\n' ',')"
  last_signature="" last_sent=0
  if [ -r "$state_file" ]; then
    last_signature="$(sed -n 1p "$state_file")"
    last_sent="$(sed -n 2p "$state_file")"
  fi
  send=0
  if [ "$signature" != "$last_signature" ]; then
    if [ -n "$last_signature" ] || [ "$worst" -gt 0 ]; then send=1; fi
  elif [ "$worst" -gt 0 ] && [ $((now - ${last_sent:-0})) -ge 3600 ]; then
    send=1
  fi
  if [ "${FORCE_TEST_ALERT:-0}" = "1" ]; then
    send=1
    problems="(test mesajı: monitorinq qoşuludur)"$'\n'"$problems"
  fi
  if [ "$send" -eq 1 ]; then
    case "$worst" in
      0) subject="BPF & TZLZ: hər şey qaydasındadır" ;;
      1) subject="BPF & TZLZ: DİQQƏT" ;;
      *) subject="BPF & TZLZ: KRİTİK PROBLEM" ;;
    esac
    text="$subject ($SITE)"$'\n'"$problems"
    delivered=0
    if [ "$tg" -eq 1 ]; then
      if printf 'url = "https://api.telegram.org/bot%s/sendMessage"\n' "$ALERT_TELEGRAM_BOT_TOKEN" |
        curl -fsS -m 10 -K - --data-urlencode "chat_id=$ALERT_TELEGRAM_CHAT_ID" \
          --data-urlencode "text=$text" >/dev/null 2>&1; then
        delivered=1; echo "xəbərdarlıq: telegram göndərildi"
      else
        echo "DİQQƏT xəbərdarlıq: Telegram-a çatmaq olmadı" >&2
      fi
    fi
    if [ "$mail" -eq 1 ]; then
      # the app's own Resend key and sender; jq builds the JSON
      key="$(sed -n 's/^RESEND_API_KEY=//p' .env.production | tr -dc 'A-Za-z0-9_-')"
      from="$(sed -n 's/^MAIL_FROM=//p' .env.production | head -n1)"
      body="$(jq -n --arg from "$from" --arg to "$ALERT_EMAIL_TO" --arg subject "$subject" --arg text "$text" \
        '{from: $from, to: [$to], subject: $subject, text: $text}')"
      if [ -n "$key" ] && printf 'header = "Authorization: Bearer %s"\n' "$key" |
        curl -fsS -m 15 -K - -H 'Content-Type: application/json' --data-binary "$body" \
          https://api.resend.com/emails >/dev/null 2>&1; then
        delivered=1; echo "xəbərdarlıq: e-poçt göndərildi"
      else
        echo "DİQQƏT xəbərdarlıq: e-poçt göndərilmədi" >&2
      fi
    fi
    if [ "$delivered" -eq 1 ]; then
      mkdir -p "$(dirname "$state_file")"
      printf '%s\n%s\n' "$signature" "$now" > "$state_file"
    fi
  elif [ "$signature" != "$last_signature" ]; then
    mkdir -p "$(dirname "$state_file")"
    printf '%s\n%s\n' "$signature" "$now" > "$state_file"
  fi
fi
exit "$worst"
