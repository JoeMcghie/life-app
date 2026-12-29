# Life System backup check
# Runs when you sign in to Windows and each evening. If no backup has arrived from
# your phone for a while, it shows a reminder.
param(
  [int]$Days = 7,
  [string]$Folder = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Life System Backups'),
  [int]$Port = 8765
)
$latest = Get-ChildItem -Path $Folder -Filter 'life-backup-*.json' -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
$receiverUp = $false
try { $c = [System.Net.Sockets.TcpClient]::new(); $c.Connect('127.0.0.1', $Port); $receiverUp = $c.Connected; $c.Close() } catch {}

$lines = @()
if (-not $latest) { $lines += 'No Life System backup has reached this PC yet.' }
else {
  $age = [math]::Floor(((Get-Date) - $latest.LastWriteTime).TotalDays)
  if ($age -ge $Days) { $lines += "The last Life System backup from your phone arrived $age days ago ($($latest.LastWriteTime.ToString('ddd d MMM'))." }
}
if (-not $receiverUp) { $lines += 'The backup receiver is not running, so your phone cannot send backups. Run Setup.cmd again, or restart the PC.' }

if ($lines.Count -gt 0) {
  $text = ($lines -join "`n`n") + "`n`nTo send one: on your phone, open Life System > More > Save backup > Save to Files, then open the PC backup page and send the file."
  $shell = New-Object -ComObject WScript.Shell
  [void]$shell.Popup($text, 0, 'Life System backup', 0x30)
}
