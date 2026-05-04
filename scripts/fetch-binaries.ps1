# Download yt-dlp + ffmpeg sidecars for Windows and place them under
# src-tauri\binaries\ with the Tauri externalBin naming convention.

$ErrorActionPreference = "Stop"

Set-Location (Join-Path $PSScriptRoot "..")
$binariesDir = "src-tauri\binaries"
New-Item -ItemType Directory -Force -Path $binariesDir | Out-Null

$tmp = New-Item -ItemType Directory -Path ([System.IO.Path]::GetTempFileName() + ".d") -Force

try {
    Write-Host "▸ Platform: Windows"

    Write-Host "  → yt-dlp"
    $ytTarget = Join-Path $binariesDir "yt-dlp-x86_64-pc-windows-msvc.exe"
    Invoke-WebRequest -Uri "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe" `
                       -OutFile $ytTarget

    Write-Host "  → ffmpeg"
    $ffmpegZip = Join-Path $tmp.FullName "ffmpeg.zip"
    Invoke-WebRequest -Uri "https://github.com/BtbN/FFmpeg-Builds/releases/latest/download/ffmpeg-master-latest-win64-gpl.zip" `
                       -OutFile $ffmpegZip
    Expand-Archive -Path $ffmpegZip -DestinationPath $tmp.FullName -Force
    $ffmpegExe = Get-ChildItem -Path $tmp.FullName -Recurse -Filter ffmpeg.exe | Select-Object -First 1
    if (-not $ffmpegExe) {
        throw "ffmpeg.exe not found in archive"
    }
    Copy-Item $ffmpegExe.FullName (Join-Path $binariesDir "ffmpeg-x86_64-pc-windows-msvc.exe")

    Write-Host "✓ Sidecars ready under $binariesDir\"
    Get-ChildItem $binariesDir | Where-Object { $_.Name -notlike "*gitignore" } | Format-Table Name, Length
}
finally {
    Remove-Item -Recurse -Force $tmp
}
