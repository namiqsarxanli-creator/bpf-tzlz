#!/bin/sh
# Reads the Telegram bot token (line 1) and chat id (line 2) on stdin,
# writes them into /etc/bpf-alert.env (0600; other settings such as ALERT_EMAIL_TO are kept)
# and sends a test message.
set -e
read -r T
read -r C
T=$(printf %s "$T" | tr -cd 'A-Za-z0-9:_-')
C=$(printf %s "$C" | tr -cd '0-9-')
case "$T" in *:*) ;; *) echo "not a bot token, nothing changed" >&2; exit 1 ;; esac
[ -n "$C" ] || { echo "no chat id, nothing changed" >&2; exit 1; }
umask 077
F=/etc/bpf-alert.env
{ [ -r "$F" ] && grep -v '^ALERT_TELEGRAM_' "$F" || true; printf 'ALERT_TELEGRAM_BOT_TOKEN=%s\nALERT_TELEGRAM_CHAT_ID=%s\n' "$T" "$C"; } > "$F.new"
mv "$F.new" "$F"
chmod 600 "$F"
FORCE_TEST_ALERT=1 /srv/bpf/monitor.sh | tail -3
