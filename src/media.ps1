# Skriver en JSON-rad om vad som spelas, var tredje sekund (Windows mediakontroller).
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, $type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($op))
  $task.Wait(2000) | Out-Null
  $task.Result
}
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$parent = (Get-CimInstance Win32_Process -Filter "ProcessId=$PID").ParentProcessId
while (Get-Process -Id $parent -ErrorAction SilentlyContinue) {
  $o = @{ title = ''; artist = ''; playing = $false }
  try {
    $s = $mgr.GetCurrentSession()
    if ($s) {
      $p = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      $o.title = [string]$p.Title
      $o.artist = [string]$p.Artist
      $o.playing = ($s.GetPlaybackInfo().PlaybackStatus.ToString() -eq 'Playing')
    }
  } catch {}
  [Console]::WriteLine(($o | ConvertTo-Json -Compress))
  Start-Sleep -Seconds 3
}
