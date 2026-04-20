param(
  [int]$Port = 5173
)

$ErrorActionPreference = "Stop"

$root = (Resolve-Path ".").Path
$listener = [System.Net.HttpListener]::new()
$prefix = "http://localhost:$Port/"
$listener.Prefixes.Add($prefix)
$listener.Start()

Write-Host "Serving $root"
Write-Host "Open $prefix"
Write-Host "Press Ctrl+C to stop"

function Get-ContentType([string]$path) {
  switch -Regex ($path.ToLowerInvariant()) {
    "\.html$" { return "text/html; charset=utf-8" }
    "\.css$"  { return "text/css; charset=utf-8" }
    "\.js$"   { return "application/javascript; charset=utf-8" }
    "\.png$"  { return "image/png" }
    "\.jpg$"  { return "image/jpeg" }
    "\.jpeg$" { return "image/jpeg" }
    "\.svg$"  { return "image/svg+xml; charset=utf-8" }
    "\.ico$"  { return "image/x-icon" }
    default   { return "application/octet-stream" }
  }
}

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request
    $res = $ctx.Response

    $path = $req.Url.AbsolutePath.TrimStart("/")
    if ([string]::IsNullOrWhiteSpace($path)) { $path = "index.html" }

    $safePath = $path -replace "/", "\"
    $filePath = Join-Path $root $safePath

    if (!(Test-Path $filePath -PathType Leaf)) {
      $res.StatusCode = 404
      $bytes = [System.Text.Encoding]::UTF8.GetBytes("Not Found")
      $res.ContentType = "text/plain; charset=utf-8"
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
      $res.Close()
      continue
    }

    $res.StatusCode = 200
    $res.ContentType = Get-ContentType $filePath

    $fs = [System.IO.File]::OpenRead($filePath)
    try {
      $fs.CopyTo($res.OutputStream)
    } finally {
      $fs.Dispose()
      $res.Close()
    }
  }
} finally {
  if ($listener) { $listener.Stop(); $listener.Close() }
}

