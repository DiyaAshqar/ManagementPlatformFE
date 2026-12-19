# tickts command line helper. The token is read from .env next to this file, or from the TICKTS_TOKEN user variable.
param(
  [Parameter(Position=0)]
  [ValidateSet('projects','issues','show','create','update','comment')]
  [string]$Action = 'projects',
  [string]$Project,      # project key, e.g. ICON
  [string]$Issue,        # issue key (ICON-41) or id
  [string]$Title,
  [string]$Description,
  [ValidateSet('task','bug','story')][string]$Type,
  [ValidateSet('backlog','todo','in-progress','review','done')][string]$Status,
  [ValidateSet('urgent','high','medium','low')][string]$Priority,
  [string[]]$Labels,
  [string]$DueDate,      # YYYY-MM-DD
  [string]$Body          # comment text
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$cfg = @{}
foreach ($line in Get-Content (Join-Path $PSScriptRoot '.env') -Encoding UTF8) {
  if ($line -match '^\s*(TICKTS_\w+)\s*=\s*(.*?)\s*$') { $cfg[$Matches[1]] = $Matches[2].Trim('"', "'") }
}
$token = $cfg['TICKTS_TOKEN']
if (-not $token) { $token = [Environment]::GetEnvironmentVariable('TICKTS_TOKEN', 'User') }
$base = "$($cfg['TICKTS_BASE_URL'])".TrimEnd('/')
if (-not $token) { Write-Host 'No token yet: open .env and put it after TICKTS_TOKEN='; exit 1 }
if ($base -notmatch '^(https://|http://(localhost|127\.0\.0\.1)[:/])') { Write-Host 'TICKTS_BASE_URL must use https'; exit 1 }

function Invoke-Tickts($Method, $Path, $Data, $ETag) {
  $headers = @{ Authorization = "Bearer $token" }
  if ($ETag) { $headers['If-Match'] = $ETag }
  # No redirects, so the token only ever goes to the configured address.
  $req = @{ Uri = "$base$Path"; Method = $Method; Headers = $headers; UseBasicParsing = $true; MaximumRedirection = 0 }
  if ($null -ne $Data) {
    $req.ContentType = 'application/json; charset=utf-8'
    $req.Body = [Text.Encoding]::UTF8.GetBytes(($Data | ConvertTo-Json -Depth 10))
  }
  try { $res = Invoke-WebRequest @req }
  catch {
    $msg = $_.Exception.Message
    if ($_.ErrorDetails.Message) {
      $msg = $_.ErrorDetails.Message
      try { $p = $msg | ConvertFrom-Json; if ($p.detail) { $msg = "$($p.status): $($p.detail)" } } catch {}
    }
    Write-Host "tickts error - $msg"
    exit 1
  }
  $text = [Text.Encoding]::UTF8.GetString($res.RawContentStream.ToArray())
  [pscustomobject]@{ Data = ($text | ConvertFrom-Json); ETag = (@($res.Headers['ETag'])[0]) }
}
function Assert-Given($Value, $Name) { if (-not $Value) { Write-Host "Missing -$Name"; exit 1 } }
function Find-Issue($Workspace) {
  Assert-Given $Issue 'Issue'
  $hit = @($Workspace.issues | Where-Object { $_.key -eq $Issue -or $_.id -eq $Issue })
  if ($hit.Count -ne 1) { Write-Host "Issue not found: $Issue"; exit 1 }
  $hit[0]
}

$ws = (Invoke-Tickts GET '/workspace').Data
$proj = $null
if ($Project) {
  $proj = $ws.projects | Where-Object { $_.key -eq $Project } | Select-Object -First 1
  if (-not $proj) { Write-Host "Project not found: $Project"; exit 1 }
}

switch ($Action) {
  'projects' { $ws.projects | Select-Object key, name, id | Format-Table -AutoSize }
  'issues' {
    $list = $ws.issues
    if ($proj) { $list = $list | Where-Object { $_.projectId -eq $proj.id } }
    if ($Status) { $list = $list | Where-Object { $_.status -eq $Status } }
    $list | Select-Object key, type, status, priority, title | Format-Table -AutoSize
  }
  'show' { (Invoke-Tickts GET "/issues/$((Find-Issue $ws).id)").Data | ConvertTo-Json -Depth 10 }
  'create' {
    Assert-Given $Project 'Project'; Assert-Given $Title 'Title'
    $dup = $ws.issues | Where-Object { $_.projectId -eq $proj.id -and $_.title -eq $Title } | Select-Object -First 1
    if ($dup) { Write-Host "Already exists: $($dup.key)"; exit 1 }
    $new = @{ projectId = $proj.id; title = $Title }
    if ($Description) { $new.description = $Description }
    if ($Type) { $new.type = $Type }
    if ($Status) { $new.status = $Status }
    if ($Priority) { $new.priority = $Priority }
    if ($Labels) { $new.labels = @($Labels) }
    if ($DueDate) { $new.dueDate = $DueDate }
    $made = (Invoke-Tickts POST '/issues' $new).Data.entity
    Write-Host "Created $($made.key): $($made.title)"
  }
  'update' {
    $found = Find-Issue $ws
    $read = Invoke-Tickts GET "/issues/$($found.id)"
    $cur = $read.Data
    if ($cur.entity) { $cur = $cur.entity }
    if (-not $cur.projectId -or -not $cur.title) { Write-Host 'Unexpected issue format; nothing was changed.'; exit 1 }
    # PUT replaces every editable field, so start from the current values.
    $edit = @{}
    foreach ($f in 'projectId','title','description','type','status','priority','assigneeId','labels','dueDate','sprintId') {
      if ($cur.PSObject.Properties[$f]) { $edit[$f] = $cur.$f }
    }
    foreach ($f in 'Title','Description','Type','Status','Priority','Labels','DueDate') {
      if ($PSBoundParameters.ContainsKey($f)) { $edit[$f.Substring(0,1).ToLower() + $f.Substring(1)] = $PSBoundParameters[$f] }
    }
    $null = Invoke-Tickts PUT "/issues/$($found.id)" $edit $read.ETag
    Write-Host "Updated $($found.key)"
  }
  'comment' {
    Assert-Given $Body 'Body'
    $found = Find-Issue $ws
    $null = Invoke-Tickts POST "/issues/$($found.id)/comments" @{ body = $Body }
    Write-Host "Comment added to $($found.key)"
  }
}
