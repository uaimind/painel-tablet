# Uma linha JSON a cada 10 s: uso de vídeo e o programa que mais pesa em cada recurso.
# Fica aberto porque abrir um PowerShell por leitura custaria mais que a própria medição.
param([int]$Pai)
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
$nucleos = [Environment]::ProcessorCount
$gpu = New-Object Diagnostics.PerformanceCounterCategory 'GPU Engine'
$cpuAntes = @{}; $gpuAntes = $null; $relogio = [Diagnostics.Stopwatch]::StartNew()
while (Get-Process -Id $Pai) {
  $dt = $relogio.Elapsed.TotalSeconds; $relogio.Restart()
  $cpuAgora = @{}; $nomes = @{}; $cpu = @{}; $mem = @{}
  foreach ($p in Get-Process) {
    if ($p.Id -eq 0) { continue }
    $nomes[$p.Id] = $p.Name; $mem[$p.Name] += $p.WorkingSet64
    $t = $p.TotalProcessorTime; if ($null -eq $t) { continue }
    $cpuAgora[$p.Id] = $t.TotalSeconds
    if ($cpuAntes.ContainsKey($p.Id)) { $cpu[$p.Name] += [math]::Max(0, $t.TotalSeconds - $cpuAntes[$p.Id]) * 100 / $dt / $nucleos }
  }
  $video = $null; $porMotor = @{}; $porNome = @{}
  $leitura = $gpu.ReadCategory()['Utilization Percentage']
  if ($leitura -and $gpuAntes) {
    $video = 0
    foreach ($k in $leitura.Keys) {
      $antes = $gpuAntes[$k]; if (-not $antes) { continue }
      $v = [Diagnostics.CounterSample]::Calculate($antes.Sample, $leitura[$k].Sample)
      if ($v -le 0 -or $k -notmatch '^pid_(\d+)_.*?(luid_.*)$') { continue }
      $porMotor[$Matches[2]] += $v; $porNome[$nomes[[int]$Matches[1]]] += $v
    }
    if ($porMotor.Count) { $video = [math]::Min(100, ($porMotor.Values | Measure-Object -Maximum).Maximum) }
  }
  $gpuAntes = $leitura; $primeira = $cpuAntes.Count -eq 0; $cpuAntes = $cpuAgora
  if (-not $primeira) {
    $c = $cpu.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 1
    $m = $mem.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 1
    $g = $porNome.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 1
    try { [Console]::Out.WriteLine((@{video = $video; cpu = @($c.Key, $c.Value); mem = @($m.Key, ($m.Value / 1GB)); placa = @($g.Key, $g.Value)} | ConvertTo-Json -Compress)); [Console]::Out.Flush() } catch { exit }
  }
  [GC]::Collect() # sem isto a memória cresce a cada leitura
  Start-Sleep -Seconds $(if ($primeira) {2} else {10})
}
