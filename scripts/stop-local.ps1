[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$statePath = Join-Path $env:TEMP 'RavanCheck\local-dev\processes.json'
if (-not (Test-Path $statePath)) {
    Write-Output 'No RavanCheck process record exists; no process was stopped.'
    exit 0
}

$rawRecord = Get-Content -LiteralPath $statePath -Raw
$parsedRecord = ConvertFrom-Json -InputObject $rawRecord -ErrorAction Stop
$entries = @($parsedRecord)
$remaining = [System.Collections.Generic.List[object]]::new()
foreach ($entry in $entries) {
    $processId = 0
    $startTicks = 0L
    if (-not [int]::TryParse([string]$entry.Id, [ref]$processId) -or $processId -le 0 -or
        -not [long]::TryParse([string]$entry.StartTicks, [ref]$startTicks) -or $startTicks -le 0 -or
        [string]::IsNullOrWhiteSpace([string]$entry.ProcessName)) {
        Write-Warning 'The process record contains invalid identity fields; retaining it for safe manual review.'
        $remaining.Add($entry)
        continue
    }
    try {
        $proc = Get-Process -Id $processId -ErrorAction Stop
    } catch {
        if ($_.CategoryInfo.Category -eq [System.Management.Automation.ErrorCategory]::ObjectNotFound) {
            Write-Warning "Recorded RavanCheck process PID $processId is no longer running; removing its stale record."
            continue
        }
        Write-Warning "Could not inspect recorded process PID $processId; retaining its record: $($_.Exception.Message)"
        $remaining.Add($entry)
        continue
    }
    try {
        if ($proc.ProcessName -ne [string]$entry.ProcessName -or $proc.StartTime.ToUniversalTime().Ticks -ne $startTicks) {
            Write-Warning "PID $($entry.Id) no longer matches the recorded RavanCheck process; leaving it untouched."
            $remaining.Add($entry)
            continue
        }
        Stop-Process -Id $processId -Force -ErrorAction Stop
        $stopDeadline = [DateTime]::UtcNow.AddSeconds(10)
        $stillRunning = Get-Process -Id $processId -ErrorAction SilentlyContinue
        while ($stillRunning -and [DateTime]::UtcNow -lt $stopDeadline) {
            Start-Sleep -Milliseconds 100
            $stillRunning = Get-Process -Id $processId -ErrorAction SilentlyContinue
        }
        if ($stillRunning) { throw 'The process did not exit within 10 seconds.' }
        Write-Output "Stopped $($entry.Name) (PID $($entry.Id))."
    } catch {
        Write-Warning "Could not stop recorded $($entry.Name) process: $($_.Exception.Message)"
        $remaining.Add($entry)
    }
}
if ($remaining.Count -gt 0) {
    $temporaryStatePath = "$statePath.$PID.tmp"
    try {
        $remainingJson = ConvertTo-Json -InputObject @($remaining.ToArray()) -Depth 4
        Set-Content -LiteralPath $temporaryStatePath -Value $remainingJson -Encoding utf8
        Move-Item -LiteralPath $temporaryStatePath -Destination $statePath -Force
    } catch {
        Remove-Item -LiteralPath $temporaryStatePath -Force -ErrorAction SilentlyContinue
        Write-Warning "Could not preserve the remaining process records: $($_.Exception.Message)"
    }
    Write-Warning "Some recorded processes were not stopped. Review $statePath before starting services again."
    exit 1
}
Remove-Item -LiteralPath $statePath -Force
