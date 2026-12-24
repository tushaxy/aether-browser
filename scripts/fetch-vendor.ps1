# Downloads the bundled Tor + sing-box binaries (kept out of Git due to size).
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$tmp = Join-Path $env:TEMP "aether-vendor"
New-Item -ItemType Directory -Force $tmp | Out-Null

# Tor Expert Bundle (official Tor Project build)
$torVersion = "16.0.4"
$torUrl = "https://archive.torproject.org/tor-package-archive/torbrowser/$torVersion/tor-expert-bundle-windows-x86_64-$torVersion.tar.gz"
Invoke-WebRequest $torUrl -OutFile "$tmp\tor.tar.gz"
New-Item -ItemType Directory -Force "$root\vendor\tor-win32-x64" | Out-Null
tar -xzf "$tmp\tor.tar.gz" -C "$root\vendor\tor-win32-x64"

# sing-box (free WARP VPN engine)
$sbVersion = "1.12.12"
$sbUrl = "https://github.com/SagerNet/sing-box/releases/download/v$sbVersion/sing-box-$sbVersion-windows-amd64.zip"
Invoke-WebRequest $sbUrl -OutFile "$tmp\singbox.zip"
Expand-Archive -Force "$tmp\singbox.zip" "$tmp\singbox"
New-Item -ItemType Directory -Force "$root\vendor\singbox-win32-x64" | Out-Null
Copy-Item "$tmp\singbox\sing-box-$sbVersion-windows-amd64\sing-box.exe" "$root\vendor\singbox-win32-x64\"
Write-Host "Vendor binaries ready: Tor $torVersion + sing-box $sbVersion"
