# Turns AniList's MyAnimeList-format exports into js/data/anilist.js, which fills
# the Anime and Manga floors of the "What's on my shelf" Anime Log.
#
# Export from AniList: Settings > Apps > "Export anime/manga list" (MAL XML),
# save the files over the ones in MISC/anilist exports/, then from the site folder run:
#   powershell -ExecutionPolicy Bypass -File tools/anilist-import.ps1
#
# PICTURES FOR ENTRIES
# Drop pictures in assets/shelf/source/ and run this script:
#   anime/   pictures for the anime list
#   manga/   pictures for the manga list
#   shared/  pictures for both lists (e.g. a series that's on both)
# The file name says which entries a picture is for (capitals, spaces and
# punctuation don't matter):
#   21.jpg               the entry with MyAnimeList ID 21 (anime/ and manga/ only)
#   Sousou no Frieren.png  the entry with exactly that title
#   Dragon Ball+.png     every entry whose title STARTS with "Dragon Ball"
#                        (Dragon Ball, Dragon Ball Z, Dragon Ball Super: Broly, ...)
#   Bleach & Burn the Witch.png   several names in one file, joined by " & "
# When several pictures fit an entry, the most specific wins: an ID beats an
# exact title, which beats a "+" name, and a longer "+" name beats a shorter one
# (so "Kidou Senshi Gundam SEED+" overrides "Kidou Senshi Gundam+"). A picture
# in the list's own folder beats one in shared/.
# Each picture becomes ONE PS1 texture (in assets/shelf/entries/) that
# all its entries share; textures nothing uses any more are deleted. Pictures keep
# their background; add ".cutout" before the extension ("Dragon Ball+.cutout.png")
# to remove a plain white background instead. Entries without a picture keep the
# 3D score.
#
# COVERS FROM ANILIST
# Entries without a picture of yours use their cover art from AniList (looked up
# by MyAnimeList ID). The site links to AniList's image server; nothing is
# downloaded into the project. Only the ID numbers are sent to AniList. Covers are
# remembered in MISC/anilist exports/covers.json, so after the first run only new
# entries are looked up. Use -NoCovers to skip this, -RefreshCovers to look
# everything up again.
param(
  [string]$Anime = "MISC/anilist exports/scrape_anilistanime.xml",
  [string]$Manga = "MISC/anilist exports/scrape_anilistmanga.xml",
  [string]$Out = "js/data/anilist.js",
  [string]$Images = "assets/shelf/source",  # holds the anime/, manga/ and shared/ picture folders
  [string]$CoverCache = "MISC/anilist exports/covers.json",
  [switch]$Rebuild,                          # re-make every texture, even unchanged ones
  [switch]$NoCovers,                         # don't use AniList covers
  [switch]$RefreshCovers                     # look every cover up again
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$PictureFolders = "anime", "manga", "shared"
$SharedFolder = "shared"
. (Join-Path $PSScriptRoot "shelf-common.ps1")

# Which statuses come first on the floor
$order = @{ "Watching" = 0; "Reading" = 0; "Completed" = 1; "On-Hold" = 2; "Plan to Watch" = 3; "Plan to Read" = 3; "Dropped" = 4 }

# ---------- Covers from AniList ----------
# "anime:21" -> cover URL ("" = AniList has no entry for that ID; not asked again)
$covers = @{}
function Get-Covers {
  if (-not $RefreshCovers) { (Read-Cache $CoverCache).GetEnumerator() | ForEach-Object { $covers[$_.Key] = $_.Value } }
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $query = 'query ($ids: [Int], $type: MediaType) { Page(perPage: 50) { media(idMal_in: $ids, type: $type) { idMal coverImage { medium } } } }'
  $asked = 0
  foreach ($kind in "anime", "manga") {
    $path = if ($kind -eq "anime") { $Anime } else { $Manga }
    $xml = [xml][IO.File]::ReadAllText((Resolve-SitePath $path), [Text.Encoding]::UTF8)
    $idField = if ($kind -eq "anime") { "series_animedb_id" } else { "manga_mangadb_id" }
    $missing = @($xml.myanimelist.$kind | ForEach-Object { [int]$_.$idField } | Where-Object { $_ -gt 0 -and -not $covers.ContainsKey("${kind}:$_") } | Sort-Object -Unique)
    if (-not $missing.Count) { continue }
    Write-Host "Looking up $($missing.Count) $kind covers on AniList..."
    for ($i = 0; $i -lt $missing.Count; $i += 50) {
      $batch = $missing[$i..([Math]::Min($i + 49, $missing.Count - 1))]
      $body = @{ query = $query; variables = @{ ids = @($batch); type = $kind.ToUpper() } } | ConvertTo-Json -Depth 5 -Compress
      for ($try = 1; ; $try++) {
        try {
          if ($asked++) { Start-Sleep -Milliseconds 2200 } # AniList allows ~30 requests a minute
          $res = Invoke-RestMethod -Uri "https://graphql.anilist.co" -Method Post -Body $body `
            -ContentType "application/json" -Headers @{ Accept = "application/json" } -UserAgent "shelf-importer/1.0"
          break
        } catch {
          if ($try -ge 4) { Write-Warning "AniList didn't answer ($($_.Exception.Message)); the rest of the covers will be tried next run"; return }
          $wait = 65 # rate limited or a hiccup: wait out the minute, then try again
          Write-Host "  AniList asked us to slow down; waiting $wait s..."
          Start-Sleep -Seconds $wait
        }
      }
      foreach ($id in $batch) { $covers["${kind}:$id"] = "" }
      foreach ($m in $res.data.Page.media) {
        if ($m.idMal -and $m.coverImage.medium) { $covers["${kind}:$($m.idMal)"] = $m.coverImage.medium }
      }
      Write-Host "  $([Math]::Min($i + 50, $missing.Count))/$($missing.Count)"
      # Save as we go, so an interrupted run doesn't have to start over
      Save-Cache $CoverCache $covers
    }
  }
}
if (-not $NoCovers) { Get-Covers }

function Read-List($path, $kind) {
  $xml = [xml][IO.File]::ReadAllText((Resolve-SitePath $path), [Text.Encoding]::UTF8)
  $unit = if ($kind -eq "anime") { "ep" } else { "ch" }
  foreach ($n in $xml.myanimelist.$kind) {
    if ($kind -eq "anime") {
      $id = [int]$n.series_animedb_id; $title = $n.series_title.'#cdata-section'
      $done = [int]$n.my_watched_episodes; $total = [int]$n.series_episodes
    } else {
      $id = [int]$n.manga_mangadb_id; $title = $n.manga_title.'#cdata-section'
      $done = [int]$n.my_read_chapters; $total = [int]$n.manga_chapters
    }
    $status = [string]$n.my_status
    $score = [int]$n.my_score
    $finished = [string]$n.my_finish_date
    $comment = ([string]$n.my_comments.'#cdata-section').Trim()

    # Note: status, progress, finish date, then any comment I left on AniList
    $bits = @($status)
    if ($done -gt 0) { $bits += if ($total -gt 0) { "$done/$total $unit" } else { "$done $unit" } }
    elseif ($total -gt 0 -and $status -eq "Completed") { $bits += "$total $unit" }
    if ($finished -and $finished -ne "0000-00-00") { $bits += "finished $finished" }
    $note = ($bits -join " $([char]0xB7) ")
    if ($comment) { $note += " $([char]0x2014) " + ($comment -replace "\s+", " ") }

    $e = [ordered]@{ title = $title }
    if (Set-Picture $e $kind $id $title) {} elseif (-not $NoCovers -and $covers["${kind}:$id"]) {
      $e.image = $covers["${kind}:$id"] # AniList cover (one of your pictures wins over it)
      $e.cover = $true
    }
    $e.note = $note
    $e.meta = if ($score -gt 0) { "$([char]0x2605) $score/10" } else { $status }
    if ($score -gt 0) { $e.score = $score }
    $e.status = $status
    if ($id -gt 0) { $e.url = "https://myanimelist.net/$kind/$id" }
    [pscustomobject]@{ Entry = $e; Rank = $order[$status]; Score = $score; Title = $title }
  }
}

function Get-Entries($path, $kind) {
  Read-List $path $kind |
    Sort-Object @{ e = { $_.Rank } }, @{ e = { $_.Score }; Descending = $true }, @{ e = { $_.Title } } |
    ForEach-Object { $_.Entry }
}

# Registered as SHELF_DATA.anime and .manga (js/content.js: source: "anime" / "manga")
Write-ShelfData $Out "tools/anilist-import.ps1 from my AniList exports" ([ordered]@{
  anime = @(Get-Entries $Anime "anime")
  manga = @(Get-Entries $Manga "manga")
})

Complete-Pictures
# Older versions of this script kept textures in assets/shelf/anime, manga and shared
foreach ($old in "anime", "manga", "shared") {
  $dir = Resolve-SitePath "assets/shelf/$old"
  if (Test-Path $dir) { Remove-Item -LiteralPath $dir -Recurse; Write-Host "  removed old texture folder: assets/shelf/$old" }
}

# The physical Manga Shelf borrows pictures and scores from the manga list just
# written, so refresh it too (only when it reads the default file written here)
if ($Out -eq "js/data/anilist.js" -and (Test-Path (Resolve-SitePath "MISC/manga-shelf.txt"))) {
  Write-Host ""
  & (Join-Path $PSScriptRoot "manga-shelf-import.ps1")
}
