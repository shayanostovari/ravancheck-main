[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$ArchivePath,
  [Parameter(Mandatory = $true)][string]$IdentityPath,
  [string]$AgeExe = "$PSScriptRoot/../.local-private-backups/phase5c/age-win/age/age.exe",
  [string]$PostgresImage = "public.ecr.aws/docker/library/postgres:16.16-bookworm"
)

$ErrorActionPreference = "Stop"
$agePath = (Resolve-Path -LiteralPath $AgeExe).Path
$archive = (Resolve-Path -LiteralPath $ArchivePath).Path
$identity = (Resolve-Path -LiteralPath $IdentityPath).Path
$suffix = [guid]::NewGuid().ToString("N").Substring(0, 12)
$container = "ravancheck-restore-$suffix"
$volume = "ravancheck-restore-db-$suffix"
$work = Join-Path ([System.IO.Path]::GetTempPath()) "ravancheck-restore-$suffix"
New-Item -ItemType Directory -Path $work | Out-Null
$workAcl = Get-Acl -LiteralPath $work
$workAcl.SetAccessRuleProtection($true, $false)
foreach ($entry in @($workAcl.Access)) { $workAcl.RemoveAccessRuleSpecific($entry) }
foreach ($principal in @([System.Security.Principal.WindowsIdentity]::GetCurrent().Name, "NT AUTHORITY\SYSTEM", "BUILTIN\Administrators")) {
  $rule = [System.Security.AccessControl.FileSystemAccessRule]::new(
    $principal, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow'
  )
  $workAcl.AddAccessRule($rule)
}
Set-Acl -LiteralPath $work -AclObject $workAcl
if (!(Get-Acl -LiteralPath $work).AreAccessRulesProtected) { throw "Restore workspace ACL is not protected." }

try {
  $tarball = Join-Path $work "database.tar.gz"
  $dump = Join-Path $work "database.dump"
  & $agePath -d -i $identity -o $tarball $archive
  if ($LASTEXITCODE -ne 0) { throw "age decryption failed." }

  $members = @(& tar -tzf $tarball)
  if ($LASTEXITCODE -ne 0 -or $members.Count -ne 1 -or $members[0] -ne "database.dump") {
    throw "Encrypted archive contents do not match the database-only backup format."
  }
  & tar -xzf $tarball -C $work
  if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $dump)) { throw "Backup archive extraction failed." }

  & docker volume create $volume | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not create isolated restore volume." }
  & docker run -d --name $container -e POSTGRES_PASSWORD=restore-only -e POSTGRES_USER=restore -e POSTGRES_DB=restore -v "${volume}:/var/lib/postgresql/data" $PostgresImage | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not start disposable PostgreSQL container." }

  $ready = $false
  $consecutiveReady = 0
  for ($i = 0; $i -lt 60; $i++) {
    & docker exec $container pg_isready -U restore -d restore *> $null
    if ($LASTEXITCODE -eq 0) {
      $consecutiveReady++
      if ($consecutiveReady -ge 5) { $ready = $true; break }
    } else {
      $consecutiveReady = 0
    }
    Start-Sleep -Seconds 2
  }
  if (!$ready) { throw "Disposable PostgreSQL did not become ready." }
  & docker cp $dump "${container}:/tmp/database.dump" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not copy dump into isolated container." }
  & docker exec $container pg_restore -U restore -d restore --no-owner --no-acl /tmp/database.dump
  if ($LASTEXITCODE -ne 0) { throw "pg_restore failed." }
  $migrationCount = (& docker exec $container psql -U restore -d restore -Atc "SELECT count(*) FROM django_migrations;").Trim()
  if ($LASTEXITCODE -ne 0 -or $migrationCount -notmatch '^\d+$' -or [int]$migrationCount -lt 1) {
    throw "Restored database integrity check failed."
  }
  Write-Output "PASS: encrypted archive decrypted; database restored in disposable PostgreSQL; django_migrations=$migrationCount."
  Write-Output "The live staging database and media volumes were not changed."
}
catch {
  Write-Output "Isolated restore failed; disposable PostgreSQL diagnostics follow."
  & docker logs --tail 80 $container 2>&1 | Select-Object -Last 50
  throw
}
finally {
  & docker rm -f $container *> $null
  & docker volume rm $volume *> $null
  Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
}
