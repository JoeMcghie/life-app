# Life System backup setup (run once)
# Sets this PC up to receive backups from the Life System app over your home Wi-Fi:
#  - lets the receiver listen on port 8765 (home/private networks only)
#  - starts the receiver when you sign in, and checks for overdue backups
#  - shows the address to type into the app
param([int]$Port = 8765, [string]$User = "$env:USERDOMAIN\$env:USERNAME")
$ErrorActionPreference = 'Stop'

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  Write-Host 'Asking Windows for permission to finish setup...'
  Start-Process powershell.exe -Verb RunAs -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',"`"$PSCommandPath`"",'-Port',$Port,'-User',"`"$env:USERDOMAIN\$env:USERNAME`"")
  exit
}

$src = Split-Path -Parent $PSCommandPath
$dest = Join-Path $env:ProgramData 'LifeSystemBackup'
New-Item -ItemType Directory -Force -Path $dest | Out-Null
foreach ($f in 'LifeBackupReceiver.ps1','LifeBackupCheck.ps1','Uninstall-LifeBackup.ps1') {
  Copy-Item -Path (Join-Path $src $f) -Destination $dest -Force
  Unblock-File -Path (Join-Path $dest $f)
}

# Let the receiver use the port without admin rights, for this user only
try { & netsh http delete urlacl url=http://+:$Port/ | Out-Null } catch {}
$out = & netsh http add urlacl url=http://+:$Port/ user="$User"
if ($LASTEXITCODE -ne 0) { Write-Host "Could not reserve port ${Port}: $out" -ForegroundColor Yellow }

# Firewall: allow the port on private (home) networks only
Get-NetFirewallRule -DisplayName 'Life System backup receiver' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName 'Life System backup receiver' -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow -Profile Private | Out-Null

# Scheduled tasks for this user
$ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$principal = New-ScheduledTaskPrincipal -UserId $User -LogonType Interactive -RunLevel Limited
$recvAction = New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$dest\LifeBackupReceiver.ps1`" -Port $Port"
$recvSettings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'Life System backup receiver' -Action $recvAction -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $User) -Principal $principal -Settings $recvSettings -Force | Out-Null

$checkAction = New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$dest\LifeBackupCheck.ps1`" -Port $Port"
$logon = New-ScheduledTaskTrigger -AtLogOn -User $User; $logon.Delay = 'PT2M'
$evening = New-ScheduledTaskTrigger -Daily -At 7pm
$checkSettings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
Register-ScheduledTask -TaskName 'Life System backup check' -Action $checkAction -Trigger @($logon, $evening) -Principal $principal -Settings $checkSettings -Force | Out-Null

Start-ScheduledTask -TaskName 'Life System backup receiver'

# Network checks and the address to use
$public = Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object { $_.NetworkCategory -eq 'Public' }
$ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -match '^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)' -and $_.PrefixOrigin -ne 'WellKnown' } | Select-Object -ExpandProperty IPAddress

Write-Host ''
Write-Host 'Life System backup receiver is set up.' -ForegroundColor Green
Write-Host "Backups will be saved in: $([Environment]::GetFolderPath('MyDocuments'))\Life System Backups"
Write-Host ''
if ($ips) {
  Write-Host 'Type this address into the app (More > Send a backup to your PC):' -ForegroundColor Cyan
  foreach ($ip in $ips) { Write-Host "    $ip" -ForegroundColor Cyan }
  Write-Host "Or try: $($env:COMPUTERNAME.ToLower()).local"
} else { Write-Host 'No home network address found. Connect this PC to your home Wi-Fi or network and run Setup again.' -ForegroundColor Yellow }
if ($public) {
  Write-Host ''
  Write-Host "Your network '$($public[0].Name)' is set to Public, which blocks the phone. In Windows Settings > Network & internet, open it and choose Private network." -ForegroundColor Yellow
}
Write-Host ''
Read-Host 'Press Enter to close'
