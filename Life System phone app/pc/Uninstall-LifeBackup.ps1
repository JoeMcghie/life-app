# Removes the Life System backup receiver from this PC. Your saved backups are kept.
param([int]$Port = 8765)
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { Start-Process powershell.exe -Verb RunAs -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',"`"$PSCommandPath`"",'-Port',$Port); exit }
Stop-ScheduledTask -TaskName 'Life System backup receiver' -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName 'Life System backup receiver' -Confirm:$false -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName 'Life System backup check' -Confirm:$false -ErrorAction SilentlyContinue
Get-NetFirewallRule -DisplayName 'Life System backup receiver' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
& netsh http delete urlacl url=http://+:$Port/ | Out-Null
Write-Host 'Removed. Your backups in Documents\Life System Backups were kept.'
Read-Host 'Press Enter to close'
