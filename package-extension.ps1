$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$dist = Join-Path $root "dist"
$zip = Join-Path $dist "meet-captions-saver.zip"

New-Item -ItemType Directory -Force -Path $dist | Out-Null

if (Test-Path $zip) {
  Remove-Item -LiteralPath $zip -Force
}

$staging = Join-Path $dist "staging"
if (Test-Path $staging) {
  Remove-Item -LiteralPath $staging -Recurse -Force
}

New-Item -ItemType Directory -Force -Path $staging | Out-Null

$include = @(
  "manifest.json",
  "background.js",
  "content.js",
  "popup.html",
  "popup.css",
  "popup.js",
  "icons",
  "README.md",
  "STORE_SUBMISSION.md",
  "PRIVACY.md"
)

foreach ($item in $include) {
  Copy-Item -LiteralPath (Join-Path $root $item) -Destination $staging -Recurse -Force
}

Compress-Archive -Path (Join-Path $staging "*") -DestinationPath $zip -Force
Remove-Item -LiteralPath $staging -Recurse -Force

Write-Output "Created package: $zip"
