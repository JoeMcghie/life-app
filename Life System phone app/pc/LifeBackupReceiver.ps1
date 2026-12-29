# Life System backup receiver
# Runs quietly on this PC and accepts backups sent from the Life System app on your
# phone over your home Wi-Fi. Backups are saved in Documents\Life System Backups.
# It only answers devices on your local network.
param(
  [int]$Port = 8765,
  [string]$Folder = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Life System Backups'),
  [int]$Keep = 60
)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path $Folder | Out-Null
$log = Join-Path $Folder 'receiver-log.txt'
function Write-Log($m) { try { Add-Content -Path $log -Value ("{0:yyyy-MM-dd HH:mm:ss}  {1}" -f (Get-Date), $m) } catch {} }

function Test-LocalAddress([System.Net.IPAddress]$ip) {
  if ($ip.IsIPv4MappedToIPv6) { $ip = $ip.MapToIPv4() }
  if ([System.Net.IPAddress]::IsLoopback($ip)) { return $true }
  if ($ip.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork) {
    $b = $ip.GetAddressBytes()
    return ($b[0] -eq 10) -or ($b[0] -eq 172 -and $b[1] -ge 16 -and $b[1] -le 31) -or ($b[0] -eq 192 -and $b[1] -eq 168) -or ($b[0] -eq 169 -and $b[1] -eq 254)
  }
  if ($ip.IsIPv6LinkLocal -or $ip.IsIPv6SiteLocal) { return $true }
  $b = $ip.GetAddressBytes(); return (($b[0] -band 0xFE) -eq 0xFC)  # fc00::/7 private range
}

function Send-Text($res, [int]$code, [string]$type, [string]$text) {
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($text)
  $res.StatusCode = $code
  $res.ContentType = $type
  $res.Headers['Cache-Control'] = 'no-store'
  $res.ContentLength64 = $bytes.Length
  $res.OutputStream.Write($bytes, 0, $bytes.Length)
}
function Send-Json($res, [int]$code, $obj) { Send-Text $res $code 'application/json; charset=utf-8' ($obj | ConvertTo-Json -Compress) }

function Get-Latest { Get-ChildItem -Path $Folder -Filter 'life-backup-*.json' -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1 }

$page = @'
<!DOCTYPE html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Life System backup to PC</title>
<style>
:root{color-scheme:dark}*{box-sizing:border-box}
body{margin:0;background:#0D1015;color:#F2F4F7;font:16px/1.5 -apple-system,system-ui,'Segoe UI',Roboto,sans-serif}
main{max-width:560px;margin:0 auto;padding:24px 16px}
h1{font-size:28px;margin:0 0 4px}.mute{color:#9AA3B2}.card{background:#161A21;border-radius:20px;padding:16px;margin:14px 0}
button,.pick{font:inherit;min-height:48px;border-radius:14px;border:0;padding:0 18px;font-weight:700;cursor:pointer}
button{background:#C8F25A;color:#0D1015}.pick{display:inline-flex;align-items:center;background:transparent;color:#F2F4F7;border:1px solid #2E3542}
textarea{width:100%;min-height:90px;font:14px/1.4 ui-monospace,monospace;background:#1D222B;color:#F2F4F7;border:1px solid #2E3542;border-radius:12px;padding:10px}
#msg{margin-top:12px;font-weight:600}.ok{color:#6FE3B4}.bad{color:#FF8A80}
</style></head><body><main>
<h1>Send a backup to this PC</h1>
<div class="mute" id="last">Checking the last backup received…</div>
<div class="card">
<p style="margin-top:0">1. In the Life System app, open More, tap <b>Save backup</b> and choose <b>Save to Files</b>.</p>
<p>2. Choose that file here, then tap Send.</p>
<label class="pick">Choose backup file<input type="file" id="file" accept=".json,application/json,text/plain" hidden></label>
<div class="mute" id="fname" style="margin:8px 0"></div>
<button id="send" disabled>Send to PC</button>
<details style="margin-top:14px"><summary class="mute">Or paste a copied backup</summary><textarea id="paste" placeholder="Paste here after tapping Copy backup in the app"></textarea><button id="sendPaste" style="margin-top:8px">Send pasted backup</button></details>
<div id="msg" role="status"></div>
</div>
<p class="mute" style="font-size:13px">This page comes from the Life System receiver running on this PC. It only works on your home network.</p>
</main>
<script>
{
const $=s=>document.querySelector(s);let text='';
function show(m,ok){const e=$('#msg');e.textContent=m;e.className=ok?'ok':'bad'}
async function status(){try{const r=await fetch('/status',{cache:'no-store'});const s=await r.json();$('#last').textContent=s.at?('Last backup received: '+new Date(s.at).toLocaleString('en-AU',{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})):'No backup received yet.'}catch(e){$('#last').textContent=''}}
$('#file').onchange=async e=>{const f=e.target.files[0];if(!f)return;$('#fname').textContent=f.name;text=await f.text();$('#send').disabled=false};
async function send(body){if(!/^\s*\{"app":"Life System"/.test(body)){show('That is not a Life System backup.',false);return}
  show('Sending…',true);try{const r=await fetch('/upload',{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body});const j=await r.json().catch(()=>({}));
    if(r.ok&&j.ok){show('Saved on the PC as '+j.name+'.',true);status()}else show(j.error||'The PC did not accept it.',false)}catch(e){show('Could not reach the PC. Check that both are on the home Wi-Fi.',false)}}
$('#send').onclick=()=>send(text);$('#sendPaste').onclick=()=>send($('#paste').value);status();
}
</script></body></html>

'@

$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add("http://+:$Port/")
try { $listener.Start() } catch {
  Write-Log "Could not start on port ${Port}: $($_.Exception.Message). Run Setup.cmd again."
  throw
}
Write-Log "Receiver started on port $Port, saving to $Folder"

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $req = $ctx.Request; $res = $ctx.Response
  try {
    if (-not (Test-LocalAddress $req.RemoteEndPoint.Address)) { Send-Json $res 403 @{ ok = $false; error = 'Only devices on your home network can send backups.' }; continue }
    $path = $req.Url.AbsolutePath
    if ($req.HttpMethod -eq 'GET' -and ($path -eq '/' -or $path -eq '/index.html')) {
      Send-Text $res 200 'text/html; charset=utf-8' $page
    }
    elseif ($req.HttpMethod -eq 'GET' -and $path -eq '/status') {
      $l = Get-Latest
      if ($l) { Send-Json $res 200 @{ at = $l.LastWriteTime.ToUniversalTime().ToString('o'); name = $l.Name } } else { Send-Json $res 200 @{ at = $null } }
    }
    elseif ($req.HttpMethod -eq 'POST' -and $path -eq '/upload') {
      if ($req.ContentLength64 -gt 200MB) { Send-Json $res 413 @{ ok = $false; error = 'That file is too big.' }; continue }
      $reader = [System.IO.StreamReader]::new($req.InputStream, [System.Text.Encoding]::UTF8)
      $body = $reader.ReadToEnd(); $reader.Dispose()
      if ($body -notmatch '^\s*\{"app":"Life System"' -or $body.TrimEnd() -notmatch '\}$') { Send-Json $res 400 @{ ok = $false; error = 'That is not a Life System backup.' }; continue }
      $name = 'life-backup-{0:yyyy-MM-dd-HHmmss}.json' -f (Get-Date)
      [System.IO.File]::WriteAllText((Join-Path $Folder $name), $body, [System.Text.UTF8Encoding]::new($false))
      Get-ChildItem -Path $Folder -Filter 'life-backup-*.json' -File | Sort-Object LastWriteTime -Descending | Select-Object -Skip $Keep | Remove-Item -Force -ErrorAction SilentlyContinue
      Write-Log "Saved $name ($([math]::Round($body.Length/1KB)) KB) from $($req.RemoteEndPoint.Address)"
      Send-Json $res 200 @{ ok = $true; name = $name }
    }
    else { Send-Json $res 404 @{ ok = $false; error = 'Not found' } }
  }
  catch { Write-Log "Error: $($_.Exception.Message)"; try { Send-Json $res 500 @{ ok = $false; error = 'The PC hit a problem saving it.' } } catch {} }
  finally { try { $res.Close() } catch {} }
}
