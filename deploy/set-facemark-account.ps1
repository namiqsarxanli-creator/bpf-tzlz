# Creates (or changes the password of) a FACEMARK panel account on the live server.
# The password is typed hidden here and goes over SSH straight to the server, where only its
# scrypt hash is stored. Give FACEMARK the username and the password yourself.
# The panel: https://bpf-tzlz.aiworks.az/facemark/login
$login = (Read-Host "Username (e.g. facemark)").Trim().ToLower()
$name = (Read-Host "Display name (e.g. FACEMARK)").Trim()
$p1 = Read-Host "Password (min. 10 characters) - hidden" -AsSecureString
$p2 = Read-Host "Repeat the password - hidden" -AsSecureString
$plain = { param($s) [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)) }
$pw = & $plain $p1
if ($pw -ne (& $plain $p2)) { Write-Host "The passwords are not the same. Nothing changed." -ForegroundColor Red; exit 1 }
if ($pw.Length -lt 10) { Write-Host "The password must be at least 10 characters. Nothing changed." -ForegroundColor Red; exit 1 }
if ($login -notmatch '^[a-z0-9._@-]{3,120}$') { Write-Host "Username: 3-120 letters, digits, . _ @ -. Nothing changed." -ForegroundColor Red; exit 1 }
$json = @{ login = $login; name = $name; role = "organiser"; password = $pw } | ConvertTo-Json -Compress
$json | ssh -i "$HOME\.ssh\aigency_deploy" -o BatchMode=yes root@104.248.168.250 "/srv/bpf/staff.sh set"
$pw = $null; $json = $null
