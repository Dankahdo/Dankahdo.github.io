# Turns a Letterboxd export into js/data/letterboxd.js, which fills the Movies floor
# of "What's on my shelf".
#
# Export from Letterboxd: Settings > Data > Export your data. Unzip it into
# MISC/letterbox exports/ (the newest export folder there is used), then from the
# site folder run:
#   powershell -ExecutionPolicy Bypass -File tools/letterboxd-import.ps1
#
# Every film you've watched or put on your watchlist becomes an entry:
#   status   Watched or Watchlist
#   score    your star rating, doubled to /10 (4.5 stars = 9/10) for the 3D score
#   note     year, when you watched it, rewatch, liked, and the start of your review
#   link     the film's Letterboxd page
#
# POSTERS
# Your own pictures go in assets/shelf/source/movies/, named after the film's
# title ("Perfect Blue.png", "Spider-Man+.png" for every title starting with
# it, ".cutout" to remove a white background; same rules as the anime pictures).
# Films without one use their poster from Wikipedia, looked up by title and year.
# The site links to Wikipedia's image server; nothing is downloaded into the
# project, and only the film titles are sent. Lookups are remembered in
# MISC/letterbox exports/posters.json, so later runs only look up new films.
# Use -NoPosters to skip this, -RefreshPosters to look everything up again.
param(
  [string]$Export = "",                       # export folder; default: the newest one in MISC/letterbox exports
  [string]$Out = "js/data/letterboxd.js",
  [string]$Images = "assets/shelf/source",
  [string]$PosterCache = "MISC/letterbox exports/posters.json",
  [int]$ReviewLength = 220,                   # how much of a review to show
  [switch]$Rebuild,                           # re-make every picture texture, even unchanged ones
  [switch]$NoPosters,                         # don't use Wikipedia posters
  [switch]$RefreshPosters                     # look every poster up again
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$PictureFolders = @("movies")
$SharedFolder = $null
. (Join-Path $PSScriptRoot "shelf-common.ps1")

$star = [char]0x2605; $half = [char]0xBD; $dot = [char]0xB7; $dash = [char]0x2014; $heart = [char]0x2665

# ---------- Read the export ----------
if (-not $Export) {
  $Export = Get-ChildItem (Resolve-SitePath "MISC/letterbox exports") -Directory |
    Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty FullName
  if (-not $Export) { throw "No Letterboxd export found in MISC/letterbox exports" }
}
$Export = Resolve-SitePath $Export
function Read-Export($name) {
  $p = Join-Path $Export $name
  if (Test-Path $p) { @(Import-Csv $p -Encoding UTF8) } else { @() }
}

# One record per film, keyed by title + year
$films = [ordered]@{}
function Get-Film($row) {
  $k = "$($row.Name)|$($row.Year)"
  if (-not $films.Contains($k)) {
    $films[$k] = [pscustomobject]@{
      Name = $row.Name; Year = $row.Year; Uri = ""; Status = ""; Date = ""
      Rating = 0.0; Watched = ""; Rewatch = $false; Liked = $false; Review = ""; ReviewDate = ""
    }
  }
  $films[$k]
}

foreach ($r in Read-Export "watched.csv") { $f = Get-Film $r; $f.Status = "Watched"; $f.Uri = $r."Letterboxd URI"; $f.Date = $r.Date }
foreach ($r in Read-Export "watchlist.csv") {
  $f = Get-Film $r
  if (-not $f.Status) { $f.Status = "Watchlist"; $f.Uri = $r."Letterboxd URI"; $f.Date = $r.Date }
}
foreach ($r in Read-Export "ratings.csv") { $f = Get-Film $r; if ($r.Rating) { $f.Rating = [double]$r.Rating } }
foreach ($r in Read-Export "likes/films.csv") { (Get-Film $r).Liked = $true }
# Diary: the latest watch date, and whether any watch was a rewatch
foreach ($r in Read-Export "diary.csv") {
  $f = Get-Film $r
  if (-not $f.Status -or $f.Status -eq "Watchlist") { $f.Status = "Watched" }
  if ($r."Watched Date" -gt $f.Watched) { $f.Watched = $r."Watched Date" }
  if ($r.Rewatch -eq "Yes") { $f.Rewatch = $true }
  if (-not $f.Rating -and $r.Rating) { $f.Rating = [double]$r.Rating }
}
# Reviews: keep the newest one, as plain text
foreach ($r in Read-Export "reviews.csv") {
  $f = Get-Film $r
  if ($r.Date -lt $f.ReviewDate) { continue }
  $text = [Net.WebUtility]::HtmlDecode(($r.Review -replace "<[^>]+>", " "))
  $f.Review = ($text -replace "\s+", " ").Trim()
  $f.ReviewDate = $r.Date
}
$films = @($films.Values | Where-Object { $_.Status })
Write-Host "Letterboxd export: $(Split-Path $Export -Leaf)"

# ---------- Posters from Wikipedia (Find-WikiImages in shelf-common.ps1) ----------
foreach ($f in $films) { $f | Add-Member -NotePropertyName Key -NotePropertyValue "$($f.Name) ($($f.Year))" }
$posters = @{}
if (-not $NoPosters) {
  $posters = Find-WikiImages $films $PosterCache `
    "film|series|television|anime|documentary|short|special|OVA|miniseries|movie|sitcom|episode|cartoon|animated" `
    { param($f) $n = $f.Name; $y = $f.Year; "$n ($y film)", "$n (film)", "$n ($y TV series)", "$n (TV series)", "$n (miniseries)", "$n ($y anime)", $n } `
    { param($f, $clean) "$($f.Name) $($f.Year) film", "$clean $($f.Year)" } `
    -Refresh:$RefreshPosters
  Write-WikiMatches $films $posters (Join-Path (Split-Path $PosterCache) "poster-matches.txt") "tools/letterboxd-import.ps1" "poster" "$Images/movies (named after the film)"
}

# ---------- Build the entries ----------
$order = @{ "Watched" = 1; "Watchlist" = 3 }
$rows = foreach ($f in $films) {
  $score = [int][Math]::Round($f.Rating * 2)
  $bits = @($f.Status)
  if ($f.Year) { $bits += $f.Year }
  $when = if ($f.Watched) { $f.Watched } elseif ($f.Status -eq "Watched") { $f.Date } else { "" }
  if ($when) { $bits += "watched $when" }
  if ($f.Rewatch) { $bits += "rewatched" }
  if ($f.Liked) { $bits += "$heart liked" }
  $note = $bits -join " $dot "
  if ($f.Review) {
    $r = $f.Review
    if ($r.Length -gt $ReviewLength) { $r = $r.Substring(0, $ReviewLength).TrimEnd() + [char]0x2026 }
    $note += " $dash $r"
  }

  $e = [ordered]@{ title = $f.Name }
  if (-not (Set-Picture $e "movies" $null $f.Name)) {
    $p = $posters["$($f.Name) ($($f.Year))"]
    if (-not $NoPosters -and $p -and $p.img -ne "-") { $e.image = $p.img; $e.cover = $true }
  }
  $e.note = $note
  $e.meta = if ($score) { ("$star" * [Math]::Floor($f.Rating)) + $(if ($f.Rating % 1) { $half } else { "" }) } else { $f.Status }
  if ($score) { $e.score = $score }
  $e.status = $f.Status
  if ($f.Uri) { $e.url = $f.Uri }
  [pscustomobject]@{ Entry = $e; Rank = $order[$f.Status]; Score = $score; When = if ($when) { $when } else { $f.Date } }
}
# Watched first (best rated first, then most recent), then the watchlist (newest first)
$rows = $rows | Sort-Object @{ e = { $_.Rank } }, @{ e = { $_.Score }; Descending = $true }, @{ e = { $_.When }; Descending = $true }

# Registered as SHELF_DATA.movies (js/content.js: source: "movies")
Write-ShelfData $Out "tools/letterboxd-import.ps1 from my Letterboxd export" ([ordered]@{ movies = @($rows | ForEach-Object { $_.Entry }) })
$withPoster = @($rows | Where-Object { $_.Entry.image }).Count
Write-Host "  ($(@($rows | Where-Object { $_.Entry.status -eq 'Watched' }).Count) watched, $(@($rows | Where-Object { $_.Entry.status -eq 'Watchlist' }).Count) on the watchlist, $withPoster with a picture)"

Complete-Pictures
