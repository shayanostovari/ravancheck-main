[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$backendRoot = Join-Path $projectRoot 'backend'
$frontendRoot = Join-Path $projectRoot 'frontend'
$pythonPath = Join-Path $backendRoot '.venv\Scripts\python.exe'
$bunCommand = Get-Command bun -CommandType Application -ErrorAction Stop
$bunPath = $bunCommand.Source
$runtimeRoot = Join-Path $env:TEMP 'RavanCheck\local-dev'
$statePath = Join-Path $runtimeRoot 'processes.json'
$backendLog = Join-Path $runtimeRoot 'django.log'
$backendErrorLog = Join-Path $runtimeRoot 'django-error.log'
$frontendLog = Join-Path $runtimeRoot 'vite.log'
$frontendErrorLog = Join-Path $runtimeRoot 'vite-error.log'

if (-not (Test-Path $pythonPath)) { throw "Project Python environment not found: $pythonPath" }
if (-not (Test-Path (Join-Path $frontendRoot 'node_modules\vite'))) {
    throw 'Frontend dependencies are missing. Run bun install --frozen-lockfile from frontend first.'
}
if (Test-Path $statePath) {
    throw "A RavanCheck process record already exists at $statePath. Run scripts\stop-local.ps1 before starting again."
}

New-Item -ItemType Directory -Force -Path $runtimeRoot | Out-Null

function Assert-PortAvailable([int]$Port) {
    $tcpCommand = Get-Command Get-NetTCPConnection -ErrorAction SilentlyContinue
    if ($tcpCommand) {
        # Some managed Windows sessions cannot read the CIM networking provider.
        # Fall back to netstat so a collision still names the owning process.
        try { $listeners = @(Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction Stop) }
        catch { $listeners = @() }
        if ($listeners.Count -gt 0) {
            $owners = foreach ($listener in $listeners) {
                try {
                    $process = Get-Process -Id $listener.OwningProcess -ErrorAction Stop
                    "$($process.ProcessName) (PID $($process.Id))"
                } catch { "PID $($listener.OwningProcess)" }
            }
            $ownerText = ($owners | Sort-Object -Unique) -join ', '
            throw "127.0.0.1:$Port is already listening on $ownerText. Stop only the service you intend to replace, then retry."
        }
    }
    $netstat = Get-Command netstat.exe -CommandType Application -ErrorAction SilentlyContinue
    if ($netstat) {
        $portPattern = ":$Port\s+.*\sLISTENING\s+(\d+)\s*$"
        $owners = @(& $netstat.Source -ano -p tcp 2>$null | ForEach-Object {
            if ($_ -match $portPattern) {
                $processId = [int]$Matches[1]
                try {
                    $process = Get-Process -Id $processId -ErrorAction Stop
                    "$($process.ProcessName) (PID $processId)"
                } catch { "PID $processId" }
            }
        }) | Where-Object { $_ }
        if ($owners.Count -gt 0) {
            $ownerText = ($owners | Sort-Object -Unique) -join ', '
            throw "127.0.0.1:$Port is already listening on $ownerText. Stop only the service you intend to replace, then retry."
        }
    }
    $probe = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
    try { $probe.Start() }
    catch { throw "127.0.0.1:$Port cannot be reserved; the listener owner was not visible through this Windows session's network providers. Check the port owner or Windows socket policy. Details: $($_.Exception.Message)" }
    finally { $probe.Stop() }
}

function Wait-ForHttp([string]$Url, [int]$TimeoutSeconds) {
    $deadline = [DateTime]::UtcNow.AddSeconds($TimeoutSeconds)
    while ([DateTime]::UtcNow -lt $deadline) {
        try {
            $response = Invoke-WebRequest -Uri $Url -TimeoutSec 2 -UseBasicParsing
            if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 400) { return $response }
        } catch { }
        Start-Sleep -Seconds 1
    }
    throw "No successful HTTP response from $Url within $TimeoutSeconds seconds. See logs under $runtimeRoot."
}

Assert-PortAvailable 8000
Assert-PortAvailable 8080

$started = [System.Collections.Generic.List[object]]::new()
try {
    $savedSettings = $env:DJANGO_SETTINGS_MODULE
    $env:DJANGO_SETTINGS_MODULE = 'config.settings.development'
    try {
        $django = Start-Process -FilePath $pythonPath `
            -ArgumentList @('manage.py', 'runserver', '127.0.0.1:8000', '--noreload') `
            -WorkingDirectory $backendRoot -WindowStyle Hidden -PassThru `
            -RedirectStandardOutput $backendLog -RedirectStandardError $backendErrorLog
    } finally { $env:DJANGO_SETTINGS_MODULE = $savedSettings }
    $started.Add([pscustomobject]@{ Name = 'django'; Id = $django.Id; ProcessName = $django.ProcessName; StartTicks = $django.StartTime.ToUniversalTime().Ticks })

    $null = Wait-ForHttp 'http://127.0.0.1:8000/api/v1/health/' 60

    $savedOrigin = $env:DJANGO_ORIGIN
    $env:DJANGO_ORIGIN = 'http://127.0.0.1:8000'
    try {
        $vite = Start-Process -FilePath $bunPath `
            -ArgumentList @('run', 'dev', '--', '--host', '127.0.0.1', '--port', '8080', '--strictPort') `
            -WorkingDirectory $frontendRoot -WindowStyle Hidden -PassThru `
            -RedirectStandardOutput $frontendLog -RedirectStandardError $frontendErrorLog
    } finally { $env:DJANGO_ORIGIN = $savedOrigin }
    $started.Add([pscustomobject]@{ Name = 'frontend'; Id = $vite.Id; ProcessName = $vite.ProcessName; StartTicks = $vite.StartTime.ToUniversalTime().Ticks })

    $null = Wait-ForHttp 'http://127.0.0.1:8080/' 90
    $null = Wait-ForHttp 'http://127.0.0.1:8080/api/v1/health/' 20
    $null = Wait-ForHttp 'http://127.0.0.1:8080/admin/login/' 20
    $adminSession = [Microsoft.PowerShell.Commands.WebRequestSession]::new()
    $adminResponse = Wait-ForHttp 'http://127.0.0.1:8000/admin/login/' 15
    if ($adminResponse.StatusCode -ne 200) { throw "Django Admin login returned HTTP $($adminResponse.StatusCode)." }
    $loginPage = Invoke-WebRequest -Uri 'http://127.0.0.1:8000/admin/login/' -WebSession $adminSession -TimeoutSec 5 -UseBasicParsing
    $csrfCookie = $adminSession.Cookies.GetCookies([uri]'http://127.0.0.1:8000/admin/login/')['csrftoken']
    if ($loginPage.StatusCode -ne 200 -or -not $csrfCookie) { throw 'Admin login did not provide its expected CSRF cookie.' }
    $csrfPostRejected = $false
    try {
        $null = Invoke-WebRequest -Uri 'http://127.0.0.1:8000/admin/login/' -Method Post `
            -Body @{ username = ''; password = '' } -ContentType 'application/x-www-form-urlencoded' `
            -WebSession $adminSession -TimeoutSec 5 -UseBasicParsing
    } catch {
        if ($_.Exception.Response.StatusCode.value__ -eq 403) { $csrfPostRejected = $true }
        else { throw }
    }
    if (-not $csrfPostRejected) { throw 'Admin accepted a POST without a CSRF form token; inspect Django middleware.' }

    ConvertTo-Json -InputObject @($started.ToArray()) -Depth 4 |
        Set-Content -LiteralPath $statePath -Encoding utf8
    Write-Output 'RavanCheck local services are responding to HTTP.'
    Write-Output 'Homepage:         http://127.0.0.1:8080/'
    Write-Output 'Django Admin:     http://127.0.0.1:8000/admin/'
    Write-Output 'Psychologist:     http://127.0.0.1:8080/dashboard'
    Write-Output 'Clinic manager:   http://127.0.0.1:8080/clinic'
    Write-Output 'Backend health:   http://127.0.0.1:8000/api/v1/health/'
    Write-Output 'CSRF check:       Admin GET set csrftoken; tokenless POST returned HTTP 403.'
    Write-Output "Service PID record: $statePath"
    Write-Output "Logs: $runtimeRoot"
    Write-Warning 'If a role dashboard redirects to login, that is expected until you sign in with an authorized development account.'
} catch {
    foreach ($entry in $started) {
        try {
            $proc = Get-Process -Id $entry.Id -ErrorAction Stop
            if ($proc.ProcessName -eq $entry.ProcessName -and $proc.StartTime.ToUniversalTime().Ticks -eq $entry.StartTicks) {
                Stop-Process -Id $entry.Id -Force -ErrorAction SilentlyContinue
            }
        } catch { }
    }
    Write-Warning $_
    Write-Output "Inspect startup logs under: $runtimeRoot"
    exit 1
}
