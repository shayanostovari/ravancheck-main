param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^SHA256:[A-Za-z0-9+/=]+$')]
    [string]$ExpectedFingerprint,

    [Parameter(Mandatory = $true)]
    [switch]$LiaraConsoleIndependentlyVerified
)

$ErrorActionPreference = 'Stop'
if (-not $LiaraConsoleIndependentlyVerified) {
    throw 'Only run after independently matching this fingerprint in the trusted Liara console.'
}

$server = '62.60.191.124'
$port = 38222
$hostIdentity = "[$server]:$port"
$sshKeyscan = Get-Command ssh-keyscan -ErrorAction Stop
$sshKeygen = Get-Command ssh-keygen -ErrorAction Stop
$lines = & $sshKeyscan.Source -T 5 -p $port -t ed25519 $server 2>$null |
    Where-Object { $_ -and -not $_.StartsWith('#') }
if (-not $lines) { throw 'ssh-keyscan returned no ED25519 host key.' }

$tempPath = Join-Path ([System.IO.Path]::GetTempPath()) ("ravancheck-hostkey-{0}.txt" -f [guid]::NewGuid())
try {
    Set-Content -LiteralPath $tempPath -Value $lines -Encoding ascii
    $fingerprints = & $sshKeygen.Source -lf $tempPath -E sha256 2>$null |
        ForEach-Object { if ($_ -match '\s(SHA256:[^\s]+)\s') { $Matches[1] } }
    if ($fingerprints.Count -ne 1 -or $fingerprints[0] -cne $ExpectedFingerprint.Trim()) {
        throw 'The live ED25519 fingerprint does not match the independently verified Liara fingerprint.'
    }

    $sshDir = Join-Path $env:USERPROFILE '.ssh'
    $knownHosts = Join-Path $sshDir 'known_hosts'
    if (-not (Test-Path -LiteralPath $knownHosts)) {
        New-Item -ItemType Directory -Path $sshDir -Force | Out-Null
        New-Item -ItemType File -Path $knownHosts | Out-Null
    }
    $existingLines = & $sshKeygen.Source -F $hostIdentity -f $knownHosts 2>$null |
        Where-Object { $_ -and -not $_.StartsWith('#') }
    if ($existingLines) {
        Set-Content -LiteralPath $tempPath -Value $existingLines -Encoding ascii
        $existingFingerprints = & $sshKeygen.Source -lf $tempPath -E sha256 2>$null |
            ForEach-Object { if ($_ -match '\s(SHA256:[^\s]+)\s') { $Matches[1] } }
        if ($existingFingerprints -notcontains $ExpectedFingerprint.Trim()) {
            throw 'An existing known_hosts entry conflicts with the Liara-verified host key; no entry was changed.'
        }
        Write-Output 'The existing known_hosts entry matches the independently verified Liara fingerprint.'
    } else {
        Add-Content -LiteralPath $knownHosts -Value $lines -Encoding ascii
        Write-Output 'Added the independently verified ED25519 host key to known_hosts.'
    }
} finally {
    Remove-Item -LiteralPath $tempPath -Force -ErrorAction SilentlyContinue
}
