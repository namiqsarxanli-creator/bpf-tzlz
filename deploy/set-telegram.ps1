# Connects the BPF & TZLZ server monitor to your Telegram bot (the same bot AI Summit used is fine).
# The token is typed hidden and goes over SSH straight into /etc/bpf-alert.env (0600); a test message follows.
$secure = Read-Host "Telegram bot token (123456:ABC...) - hidden" -AsSecureString
$token = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
$chat = Read-Host "Telegram chat id (a number, may start with -)"
if ($token -notmatch '^\d+:[A-Za-z0-9_-]+$') { Write-Host "This does not look like a bot token. Nothing changed." -ForegroundColor Red; exit 1 }
if ($chat -notmatch '^-?\d+$') { Write-Host "The chat id must be a number. Nothing changed." -ForegroundColor Red; exit 1 }
"$token`n$chat" | ssh -i "$HOME\.ssh\aigency_deploy" -o BatchMode=yes root@104.248.168.250 "/srv/bpf/set-telegram.sh"
$token = $null
