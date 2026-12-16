# GitHub-hosted validation only. Run the installed desktop app as a normal user.
# WebView2 150+ ignores developer flags in elevated processes. Never relax the
# runtime policy, alter the application, or install an older runtime to test it.
# https://github.com/MicrosoftEdge/WebView2Feedback/issues/5645
# https://github.com/tauri-apps/wry/issues/1782
param(
    [Parameter(Mandatory)][ValidateSet('baseline', 'upgrade', 'clean')][string]$Scenario,
    [string]$CallerSid
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if (-not $IsWindows -or $env:GITHUB_ACTIONS -ne 'true' -or $env:STARRYGAL_RUNNER_ENVIRONMENT -ne 'github-hosted' -or
    $env:RUNNER_ARCH -ne 'X64' -or -not $env:RUNNER_TEMP -or -not $env:GITHUB_WORKSPACE -or
    (Resolve-Path -LiteralPath $env:GITHUB_WORKSPACE).Path -ne (Split-Path -Parent $PSScriptRoot)) {
    throw 'Run only in the checked-out project on an isolated GitHub-hosted Windows x64 runner.'
}
Set-Location -LiteralPath $env:GITHUB_WORKSPACE
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$groups = & "$env:SystemRoot\System32\whoami.exe" /groups /fo csv /nh
if ($LASTEXITCODE -ne 0 -or ($groups -join ' ') -notmatch '\bS-1-16-(\d+)\b') { throw 'Could not verify process integrity' }
$rid = $Matches[1]
Write-Host "Windows acceptance: scenario=$Scenario, integrity RID=$rid"
if ($CallerSid -and $CallerSid -ne $sid) { throw 'Acceptance must use the same Windows user.' }

if ($rid -ne '8192') {
    if ($CallerSid -or $rid -ne '12288') { throw 'A standard Medium-integrity session is required.' }
    # Extract only the hash-pinned, signed x64 helper to this disposable VM.
    # No system-wide installation, UAC changes, service or credential cache.
    $work = Join-Path $env:RUNNER_TEMP ('StarryGal-acceptance-' + [guid]::NewGuid())
    New-Item -ItemType Directory -Path $work | Out-Null
    $archive = Join-Path $work 'gsudo.zip'
    $tool = Join-Path $work 'gsudo.exe'
    Invoke-WebRequest -Uri 'https://github.com/gerardog/gsudo/releases/download/v2.6.1/gsudo.portable.zip' -OutFile $archive -MaximumRetryCount 3 -TimeoutSec 90
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne '21130bf178d7b9891207f00bff56f05b6b363ce9cec7b2d084e45fb12ee51f44') {
        throw 'Unexpected CI helper archive.'
    }
    $zip = [IO.Compression.ZipFile]::OpenRead($archive)
    try {
        [IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry('x64/gsudo.exe'), $tool)
    } finally {
        $zip.Dispose()
    }
    if ((Get-FileHash -LiteralPath $tool -Algorithm SHA256).Hash -ne '80429dbaf959263030c87fc610c2f1052b08c63575e1dad56cac5e502eecb414' -or
        (Get-AuthenticodeSignature -LiteralPath $tool).Status -ne 'Valid') {
        throw 'CI helper hash or signature mismatch.'
    }
    # Only lower privileges. The child verifies its own user and integrity.
    & $tool --integrity Medium --direct --wait pwsh.exe -NoLogo -NoProfile -NonInteractive -File scripts/windows-upgrade-runner.ps1 -Scenario $Scenario -CallerSid $sid
    if ($LASTEXITCODE -ne 0) { throw "Standard-user $Scenario validation failed: $LASTEXITCODE." }
    return
}

$runtime = Get-ChildItem -Path "${env:ProgramFiles(x86)}\Microsoft\EdgeWebView\Application\*\msedgewebview2.exe" -ErrorAction SilentlyContinue
$versions = @($runtime | Where-Object { $_ } | ForEach-Object { $_.VersionInfo.ProductVersion })
Write-Host "Standard session. WebView2 runtime(s) detected: $($versions -join ', ')"
$directory = Join-Path $env:RUNNER_TEMP 'StarryGal custom install'
if ($Scenario -eq 'baseline') {
    ./scripts/verify-windows-upgrade.ps1 -BaselineOnly -InstallDirectory $directory
    return
}
$version = (Get-Content -LiteralPath package.json -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$' -or $env:STARRYGAL_BINARY_SHA256 -notmatch '^[a-f0-9]{64}$') {
    throw 'Missing stable version or expected NSIS payload digest.'
}
$name = "StarryGal_${version}_windows_x64_setup.exe"
$installer = (Resolve-Path -LiteralPath "release-assets/$name").Path
$hash = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash.ToLowerInvariant()
if ((Get-Content -LiteralPath release-assets/SHA256SUMS.txt -Raw).Trim() -cne "$hash  $name") { throw 'Installer checksum mismatch' }
if ($Scenario -eq 'upgrade') {
    if ($hash -cne $env:EXPECTED_SHA256) { throw 'Staged installer digest mismatch' }
    ./scripts/verify-windows-upgrade.ps1 -InstallerPath $installer -InstallDirectory $directory
} else {
    $setup = Start-Process -FilePath $installer -ArgumentList "/S /NS /D=$directory" -PassThru -Wait -WindowStyle Hidden
    if ($setup.ExitCode -ne 0) { throw "Installer failed: $($setup.ExitCode)" }
    $application = Join-Path $directory 'StarryGal.exe'
    if ((Get-FileHash -LiteralPath $application -Algorithm SHA256).Hash -ne $env:STARRYGAL_BINARY_SHA256) { throw 'Unexpected installed binary' }
    node ./scripts/windows-upgrade-fixture.mjs clean "$application"
    if ($LASTEXITCODE -ne 0) { throw 'New-profile startup verification failed' }
}
Write-Host "Verified $Scenario with $hash"
