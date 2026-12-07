# Builds the itch.io upload: index.html, js/ and img/ at the top of a zip, with forward-slash paths
# (Compress-Archive in Windows PowerShell 5.1 writes backslashes, which some unzippers mishandle).
# Output: F:\claude\media\ricesort\itch\ricesort-web.zip
$root = $PSScriptRoot
$outDir = 'F:\claude\media\ricesort\itch'
$out = Join-Path $outDir 'ricesort-web.zip'
New-Item -ItemType Directory -Force $outDir | Out-Null
if (Test-Path $out) { Remove-Item $out -Confirm:$false }
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$files = @(Get-Item (Join-Path $root 'index.html')) +
         @(Get-ChildItem (Join-Path $root 'js') -File -Recurse) +
         @(Get-ChildItem (Join-Path $root 'img') -File -Recurse)
$zip = [System.IO.Compression.ZipFile]::Open($out, 'Create')
try {
  foreach ($f in $files) {
    $name = $f.FullName.Substring($root.Length + 1).Replace('\', '/')
    [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, $name, 'Optimal')
    Write-Host $name
  }
} finally { $zip.Dispose() }
Write-Host "-> $out ($([math]::Round((Get-Item $out).Length / 1KB)) KB)"
