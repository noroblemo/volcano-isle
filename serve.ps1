param([int]$Port = 8123)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$errorFile = [System.IO.Path]::Combine($root, 'server-error.txt')
if ([System.IO.File]::Exists($errorFile)) { [System.IO.File]::Delete($errorFile) }
$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add("http://127.0.0.1:$Port/")
$listener.Prefixes.Add("http://localhost:$Port/")
try {
  $listener.Start()
} catch {
  $msg = "Could not start the local server on port $Port. $_`nTry a different port, or allow this user to bind the URL (netsh http add urlacl)."
  [System.IO.File]::WriteAllText($errorFile, $msg)
  Write-Error $msg
  exit 1
}
Write-Host "SERVING $root ON http://127.0.0.1:$Port/"
while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/'))
  if ([string]::IsNullOrWhiteSpace($rel)) { $rel = 'index.html' }
  $path = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($root, $rel))
  $rootPrefix = [System.IO.Path]::GetFullPath($root).TrimEnd('\','/') + [System.IO.Path]::DirectorySeparatorChar
  if (-not $path.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
    $ctx.Response.StatusCode = 403; $ctx.Response.Close(); continue
  }
  if (-not [System.IO.File]::Exists($path)) {
    $ctx.Response.StatusCode = 404; $ctx.Response.Close(); continue
  }
  $ext = [System.IO.Path]::GetExtension($path).ToLowerInvariant()
  $mime = switch ($ext) {
    '.html' { 'text/html; charset=utf-8' }
    '.js'   { 'text/javascript; charset=utf-8' }
    '.css'  { 'text/css; charset=utf-8' }
    '.woff2'{ 'font/woff2' }
    '.png'  { 'image/png' }
    default { 'application/octet-stream' }
  }
  $bytes = [System.IO.File]::ReadAllBytes($path)
  $ctx.Response.ContentType = $mime
  $ctx.Response.ContentLength64 = $bytes.Length
  $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
  $ctx.Response.Close()
}
