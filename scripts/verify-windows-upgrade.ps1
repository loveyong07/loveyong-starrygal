# This check is intentionally destructive only to disposable *synthetic* fixtures.
# Never remove user profiles to make a test pass, or run on a self-hosted machine.
[CmdletBinding(DefaultParameterSetName = 'Upgrade')]
param(
    [Parameter(Mandatory, ParameterSetName = 'Upgrade')][string]$InstallerPath,
    [Parameter(Mandatory, ParameterSetName = 'Baseline')][switch]$BaselineOnly,
    [Parameter(Mandatory)][string]$InstallDirectory
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if (-not $IsWindows -or $env:GITHUB_ACTIONS -ne 'true' -or $env:STARRYGAL_RUNNER_ENVIRONMENT -ne 'github-hosted' -or
    $env:RUNNER_ARCH -ne 'X64' -or -not $env:RUNNER_TEMP) {
    throw 'Only a fresh GitHub-hosted Windows x64 runner is supported.'
}
if (-not $BaselineOnly -and $env:STARRYGAL_BINARY_SHA256 -notmatch '^[0-9a-f]{64}$') {
    throw 'The upgrade requires a build that was checked against the actual NSIS payload.'
}
$runnerRoot = [IO.Path]::GetFullPath($env:RUNNER_TEMP).TrimEnd('\')
$installRoot = [IO.Path]::GetFullPath($InstallDirectory).TrimEnd('\')
$registryPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\StarryGal'
if ([IO.Path]::GetDirectoryName($installRoot) -ne $runnerRoot -or (Test-Path -LiteralPath $installRoot) -or
    (Test-Path -LiteralPath $registryPath) -or (Test-Path -LiteralPath 'HKCU:\Software\loveyong07\StarryGal') -or
    (Test-Path -LiteralPath (Join-Path $env:APPDATA 'top.loveyong.opengal')) -or
    (Test-Path -LiteralPath (Join-Path $env:LOCALAPPDATA 'top.loveyong.opengal'))) {
    throw 'Expected unused installation and application-data paths and no existing installation.'
}
if (-not $BaselineOnly) {
    $installer = (Resolve-Path -LiteralPath $InstallerPath).Path
    $version = (Get-Content -LiteralPath (Join-Path $PSScriptRoot '..\package.json') -Raw | ConvertFrom-Json).version
    if ([version]$version -le [version]'0.5.0') { throw 'Expected a newer stable version.' }
}
$application = Join-Path $installRoot 'StarryGal.exe'
$fixture = Join-Path $PSScriptRoot 'windows-upgrade-fixture.mjs'
$work = Join-Path $runnerRoot ('StarryGal-fixture-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $work | Out-Null

function Invoke-Setup([string]$Path, [string]$Options) {
    $setup = Start-Process -FilePath $Path -ArgumentList $Options -PassThru -WindowStyle Hidden
    if (-not $setup.WaitForExit(180000)) {
        $setup.Kill()
        throw 'Installer did not finish without user input.'
    }
    if ($setup.ExitCode -ne 0) { throw "Installation failed: $($setup.ExitCode)" }
}

function Assert-Install([string]$ExpectedVersion, [string]$ExpectedHash) {
    $record = Get-ItemProperty -LiteralPath $registryPath
    if ($record.DisplayVersion -ne $ExpectedVersion -or $record.MainBinaryName -ne 'StarryGal.exe' -or
        $record.InstallLocation.Trim('"') -ne $installRoot -or -not (Test-Path -LiteralPath $application -PathType Leaf)) {
        throw "Incorrect registration, executable or directory for $ExpectedVersion."
    }
    $actual = (Get-FileHash -LiteralPath $application -Algorithm SHA256).Hash
    if ($actual -ne $ExpectedHash) { throw "Installed executable does not match the expected build: $actual" }
    Write-Host "Verified StarryGal $ExpectedVersion at the custom path. Installed EXE SHA-256: $actual"
}

function Invoke-Fixture([string]$Phase) {
    & node $fixture $Phase $application $work
    if ($LASTEXITCODE -ne 0) { throw "Windows upgrade check failed: $Phase." }
}

# The 0.5.0 release was built at 1882be43d3a71b998e1e7ca58eb761ef4955eff8.
# Pin the official NSIS digest and the SHA-256 of its embedded StarryGal.exe.
# The EXE inside the installer differs from the historical standalone download.
$baseline = Join-Path $work 'StarryGal_0.5.0_windows_x64_setup.exe'
$uri = 'https://github.com/loveyong07/loveyong-starrygal/releases/download/v0.5.0/StarryGal_0.5.0_windows_x64_setup.exe'
Invoke-WebRequest -Uri $uri -OutFile $baseline -MaximumRetryCount 3 -RetryIntervalSec 5 -TimeoutSec 240
$baselineHash = (Get-FileHash -LiteralPath $baseline -Algorithm SHA256).Hash
if ((Get-Item -LiteralPath $baseline).Length -ne 96531253 -or
    $baselineHash -ne 'ca43f4db3bd3d3b8cef1fa0ce6d797a8413980c69ffce944bfe9427943e01d4a') {
    throw 'Official v0.5.0 installer size or digest mismatch. Refusing to run it.'
}
Write-Host "0.5.0 installer SHA-256: $baselineHash"
if (-not $BaselineOnly) {
    Write-Host "$version installer SHA-256: $((Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash)"
}

# /D is intentionally last and unquoted, as required by NSIS for a path with spaces.
Invoke-Setup $baseline "/S /NS /D=$installRoot"
Assert-Install '0.5.0' '56032592cd989026d34a894b90216d08d6b2e4790975021cd6d1933c15ec0906'
Invoke-Fixture 'baseline'
if ($BaselineOnly) {
    Write-Host 'Baseline-only qualification passed. This did not install or certify a newer release.'
    return
}

# No uninstall, forced location, forced update mode, registry edits or substituted EXE.
Invoke-Setup $installer '/S /NS'
Assert-Install $version $env:STARRYGAL_BINARY_SHA256
Invoke-Fixture 'upgrade'
Write-Host "Actual v0.5.0 -> v$version installation, startup and preservation checks passed."

# Keep the older, synthetic renamed-binary cleanup test SEPARATE from the real upgrade.
$retired = Join-Path $installRoot 'StarryGal-retired.exe'
Copy-Item -LiteralPath $application -Destination $retired
Set-ItemProperty -LiteralPath $registryPath -Name DisplayVersion -Value '0.0.0'
Set-ItemProperty -LiteralPath $registryPath -Name MainBinaryName -Value 'StarryGal-retired.exe'
Set-Content -LiteralPath $application -Value 'synthetic retired-binary fixture' -Encoding utf8
Invoke-Setup $installer '/P /NS'
Assert-Install $version $env:STARRYGAL_BINARY_SHA256
if (Test-Path -LiteralPath $retired) { throw 'The retired managed executable was not removed.' }
Invoke-Fixture 'retired'
Write-Host 'Separate synthetic managed-binary replacement and cleanup passed.'
