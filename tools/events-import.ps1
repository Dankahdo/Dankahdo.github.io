# Turns MISC/events.txt (my hand-written list of events and places) into
# js/data/events.js, which fills the Events floor of "What's on my shelf".
#
# Each line of the list is:  [date] [name] [where] [thoughts]
# (see the top of MISC/events.txt). Then from the site folder run:
#   powershell -ExecutionPolicy Bypass -File tools/events-import.ps1
#
# On the site:
#   - newest first, then events without a (readable) date in the order listed
#   - the year is the big 3D block on events without a photo, and the status
#     filter picks by year
#   - the info bar shows where, when and your thoughts
#
# PHOTOS
# One photo: put it in assets/shelf/source/events/, named after the event
# ("Gundam Base Tokyo.jpg"; same rules as the anime pictures).
# Several photos: make a FOLDER named after the event instead:
#   assets/shelf/source/events/Gundam Base Tokyo/01 Entrance.jpg, 02 Unicorn statue.jpg, ...
# The site shows them in a full-screen gallery (GALLERY button on the info bar),
# in file-name order; the words after the number are the caption.
param(
  [string]$List = "MISC/events.txt",
  [string]$Out = "js/data/events.js",
  [string]$Images = "assets/shelf/source",
  [switch]$Rebuild # re-make every picture texture, even unchanged ones
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$PictureFolders = @("events")
$SharedFolder = $null
. (Join-Path $PSScriptRoot "shelf-common.ps1")

$dot = [char]0xB7; $dash = [char]0x2014

$path = Resolve-SitePath $List
if (-not (Test-Path $path)) { throw "Can't find $List" }
$lineNo = 0
$events = foreach ($line in [IO.File]::ReadAllLines($path, [Text.Encoding]::UTF8)) {
  $lineNo++
  $t = $line.Trim()
  if (-not $t -or $t.StartsWith("#")) { continue }
  # [date] [name] [where] [thoughts]; where may be empty, thoughts may contain brackets or be left off
  $m = [regex]::Match($t, "^\[([^\]]*)\]\s*\[([^\]]*)\]\s*\[([^\]]*)\]\s*(?:\[(.*)\])?\s*$")
  if (-not $m.Success) {
    Write-Warning "line ${lineNo}: expected [date] [name] [where] [thoughts], got: $t"
    continue
  }
  $date = $m.Groups[1].Value.Trim()
  $name = ($m.Groups[2].Value -replace "\s+", " ").Trim()
  $where = ($m.Groups[3].Value -replace "\s+", " ").Trim()
  $thoughts = ($m.Groups[4].Value -replace "\s+", " ").Trim()
  if (-not $name) {
    Write-Warning "line ${lineNo}: the name can't be empty: $t"
    continue
  }
  # "2025-07-04", "2025-07" or just "2025"; anything else is shown as written but sorted last
  $year = if ($date -match "^((?:19|20)\d\d)") { $Matches[1] } else { "" }
  $sortKey = if ($date -match "^((?:19|20)\d\d)(?:-(\d{1,2}))?(?:-(\d{1,2}))?$") {
    "{0}-{1:D2}-{2:D2}" -f $Matches[1], [int]("0" + $Matches[2]), [int]("0" + $Matches[3])
  } else { "" }
  if ($date -and -not $sortKey) { Write-Warning "line ${lineNo}: couldn't read the date '$date' (it's shown as written, but sorted last)" }

  $e = [ordered]@{ title = $name }
  [void](Set-Picture $e "events" $null $name)
  [void](Set-Gallery $e "events" $name)
  $bits = @()
  if ($where) { $bits += $where }
  if ($date) { $bits += $date }
  $e.note = $bits -join " $dot "
  if ($thoughts) { $e.note = (@($e.note, $thoughts) | Where-Object { $_ }) -join " $dash " }
  if ($date) { $e.meta = $date }
  if ($year) { $e.badge = $year; $e.status = $year } # the 3D block and the status filter go by year
  [pscustomobject]@{ Entry = $e; Sort = $sortKey; Line = $lineNo }
}
$events = @($events)

# Newest first, then events without a readable date in the order they're listed
$events = $events | Sort-Object @{ e = { [bool]$_.Sort }; Descending = $true }, @{ e = { $_.Sort }; Descending = $true }, @{ e = { $_.Line } }

# Registered as SHELF_DATA.events (js/content.js: source: "events")
Write-ShelfData $Out "tools/events-import.ps1 from MISC/events.txt" ([ordered]@{ events = @($events | ForEach-Object { $_.Entry }) })

Complete-Pictures
