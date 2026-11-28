param(
    [string]$SettingsDirectory = (Join-Path $env:LOCALAPPDATA 'KrasnodarRacion\home-cart')
)
$ErrorActionPreference = 'Stop'
$settings = Get-Content -LiteralPath (Join-Path $SettingsDirectory 'home.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$mutex = New-Object System.Threading.Mutex($false, 'Local\KrasnodarRacionHomeCart')
if (-not $mutex.WaitOne(0)) { return }
$server = Join-Path $PSScriptRoot 'server.cjs'
$site = Join-Path $SettingsDirectory 'site'
$node = (Get-Command node.exe).Source
$child = $null
$bound = ''
try {
    while ($true) {
        $profile = Get-NetConnectionProfile -InterfaceAlias $settings.wifiInterface -ErrorAction SilentlyContinue
        $address = ''
        if ($profile -and $profile.Name -eq $settings.networkName) {
            $wireless = Get-NetIPAddress -AddressFamily IPv4 -InterfaceAlias $settings.wifiInterface -ErrorAction SilentlyContinue |
                Where-Object { $_.AddressState -eq 'Preferred' -and $_.IPAddress -notlike '169.254.*' } |
                Select-Object -First 1
            if ($wireless) { $address = $wireless.IPAddress }
        }
        if ($child -and -not $child.HasExited -and $bound -ne $address) { $child.Kill(); $child.WaitForExit() }
        if ($address -and (-not $child -or $child.HasExited)) {
            $arguments = '"{0}" {1} "{2}" "{3}"' -f $server, $address, $site, $SettingsDirectory
            $child = Start-Process -FilePath $node -ArgumentList $arguments -WindowStyle Hidden -PassThru
            $bound = $address
        }
        Start-Sleep -Seconds 12
    }
} finally {
    if ($child -and -not $child.HasExited) { $child.Kill() }
    $mutex.ReleaseMutex()
    $mutex.Dispose()
}
