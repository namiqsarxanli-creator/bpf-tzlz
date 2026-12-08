# Puts the Resend API key on the BPF & TZLZ server without showing it anywhere.
# Run it yourself: the key is typed hidden here and sent over SSH to /srv/bpf/set-resend-key.sh,
# which writes it only to /srv/bpf/.env.production (0600) and restarts the app.
$secure = Read-Host "Resend API key (re_...) - hidden" -AsSecureString
$key = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
if ($key -notmatch '^re_[A-Za-z0-9_]+$') { Write-Host "This does not look like a Resend key (re_...). Nothing changed." -ForegroundColor Red; exit 1 }
$key | ssh -i "$HOME\.ssh\aigency_deploy" -o BatchMode=yes root@104.248.168.250 "/srv/bpf/set-resend-key.sh"
$key = $null
