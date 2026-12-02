<#
  Turns a normal image into a PS1-style texture for the "What's on my shelf" screen.

    1. Removes a plain white background (flood fill from the edges).
    2. Crops to the subject and shrinks it to a small texture (default 96px on the long side).
    3. Adds flat-shaded low-poly facets (a jittered triangle mesh, each triangle lit a bit differently).
    4. Reduces to 15-bit colour (5 bits per channel, like the PS1) with ordered Bayer dithering.
    5. Hard 1-bit transparency.

  Usage (from the project folder):
    powershell -ExecutionPolicy Bypass -File tools/ps1-texture.ps1 -In assets/shelf/source/models.png -Out assets/shelf/models.png
  Optional: -Size 96  -Cell 12  -Facet 0.35  -WhiteThreshold 244  -Seed 7
#>
param(
  [Parameter(Mandatory = $true)][string]$In,
  [Parameter(Mandatory = $true)][string]$Out,
  [int]$Size = 96,            # long side of the texture, in pixels
  [int]$Cell = 12,            # low-poly triangle size, in texture pixels
  [double]$Facet = 0.35,      # 0 = keep detail, 1 = solid flat-coloured triangles
  [int]$WhiteThreshold = 244, # how white a pixel must be to count as background
  [int]$Seed = 7
)

Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class Ps1Texture {
  static int[] Bayer = { 0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5 };

  public static void Run(string inPath, string outPath, int size, int cell, double facet, int thr, int seed) {
    int w, h; byte[] px;
    using (var src = new Bitmap(inPath)) {
      w = src.Width; h = src.Height;
      using (var argb = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
        using (var g = Graphics.FromImage(argb)) g.DrawImage(src, 0, 0, w, h);
        var d = argb.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
        px = new byte[w * h * 4];
        Marshal.Copy(d.Scan0, px, 0, px.Length);
        argb.UnlockBits(d);
      }
    }

    // 1. Flood-fill the background from every edge pixel (BGRA order).
    Func<int, bool> isBg = i => {
      int b = px[i * 4], gg = px[i * 4 + 1], r = px[i * 4 + 2], a = px[i * 4 + 3];
      if (a < 24) return true;
      int mx = Math.Max(r, Math.Max(gg, b)), mn = Math.Min(r, Math.Min(gg, b));
      return mn >= thr && mx - mn < 16;
    };
    var bg = new bool[w * h];
    var stack = new Stack<int>();
    for (int x = 0; x < w; x++) { stack.Push(x); stack.Push((h - 1) * w + x); }
    for (int y = 0; y < h; y++) { stack.Push(y * w); stack.Push(y * w + w - 1); }
    while (stack.Count > 0) {
      int i = stack.Pop();
      if (bg[i] || !isBg(i)) continue;
      bg[i] = true;
      int x = i % w, y = i / w;
      if (x > 0) stack.Push(i - 1);
      if (x < w - 1) stack.Push(i + 1);
      if (y > 0) stack.Push(i - w);
      if (y < h - 1) stack.Push(i + w);
    }

    // Crop to the subject.
    int x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
      if (bg[y * w + x]) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) throw new Exception("Image is entirely background.");
    int cw = x1 - x0 + 1, ch = y1 - y0 + 1;

    // 2. Area-average downscale, weighting colour by coverage so edges don't pick up a white halo.
    double scale = (double)size / Math.Max(cw, ch);
    int tw = Math.Max(1, (int)Math.Round(cw * scale)), th = Math.Max(1, (int)Math.Round(ch * scale));
    var R = new double[tw * th]; var G = new double[tw * th]; var B = new double[tw * th]; var A = new double[tw * th];
    for (int ty = 0; ty < th; ty++) for (int tx = 0; tx < tw; tx++) {
      int sx0 = x0 + (int)(tx * cw / (double)tw), sx1 = x0 + (int)((tx + 1) * cw / (double)tw);
      int sy0 = y0 + (int)(ty * ch / (double)th), sy1 = y0 + (int)((ty + 1) * ch / (double)th);
      if (sx1 <= sx0) sx1 = sx0 + 1; if (sy1 <= sy0) sy1 = sy0 + 1;
      double r = 0, g = 0, b = 0, cov = 0; int n = 0;
      for (int sy = sy0; sy < sy1 && sy < h; sy++) for (int sx = sx0; sx < sx1 && sx < w; sx++) {
        int i = sy * w + sx; n++;
        if (bg[i]) continue;
        double a = px[i * 4 + 3] / 255.0;
        r += px[i * 4 + 2] * a; g += px[i * 4 + 1] * a; b += px[i * 4] * a; cov += a;
      }
      int k = ty * tw + tx;
      A[k] = n > 0 ? cov / n : 0;
      if (cov > 0) { R[k] = r / cov; G[k] = g / cov; B[k] = b / cov; }
    }

    // 3. Low-poly facets: jittered triangle mesh, each triangle gets its mean colour mixed in
    //    and a flat "lighting" brightness, like untextured-shaded PS1 polygons.
    var rnd = new Random(seed);
    int gx = tw / cell + 2, gy = th / cell + 2;
    var vx = new double[gx * gy]; var vy = new double[gx * gy];
    for (int j = 0; j < gy; j++) for (int i = 0; i < gx; i++) {
      double jit = cell * 0.35;
      vx[j * gx + i] = i * cell + ((i == 0 || i == gx - 1) ? 0 : (rnd.NextDouble() * 2 - 1) * jit);
      vy[j * gx + i] = j * cell + ((j == 0 || j == gy - 1) ? 0 : (rnd.NextDouble() * 2 - 1) * jit);
    }
    var tri = new int[tw * th];
    int triCount = (gx - 1) * (gy - 1) * 2;
    for (int y = 0; y < th; y++) for (int x = 0; x < tw; x++) {
      double px_ = x + 0.5, py_ = y + 0.5; int found = -1;
      int ci = Math.Min(gx - 2, (int)(px_ / cell)), cj = Math.Min(gy - 2, (int)(py_ / cell));
      for (int dj = -1; dj <= 1 && found < 0; dj++) for (int di = -1; di <= 1 && found < 0; di++) {
        int i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i > gx - 2 || j > gy - 2) continue;
        int a = j * gx + i, b = a + 1, c = a + gx, d = c + 1;
        if (In(px_, py_, vx[a], vy[a], vx[b], vy[b], vx[d], vy[d])) found = (j * (gx - 1) + i) * 2;
        else if (In(px_, py_, vx[a], vy[a], vx[d], vy[d], vx[c], vy[c])) found = (j * (gx - 1) + i) * 2 + 1;
      }
      tri[y * tw + x] = found < 0 ? 0 : found;
    }
    var tr = new double[triCount]; var tg = new double[triCount]; var tb = new double[triCount]; var tn = new double[triCount];
    for (int k = 0; k < tw * th; k++) {
      if (A[k] < 0.5) continue;
      int t = tri[k]; tr[t] += R[k]; tg[t] += G[k]; tb[t] += B[k]; tn[t] += 1;
    }
    var light = new double[triCount];
    for (int t = 0; t < triCount; t++) light[t] = 0.84 + rnd.NextDouble() * 0.28;
    for (int k = 0; k < tw * th; k++) {
      int t = tri[k]; if (tn[t] == 0) continue;
      double l = light[t];
      R[k] = (R[k] * (1 - facet) + tr[t] / tn[t] * facet) * l;
      G[k] = (G[k] * (1 - facet) + tg[t] / tn[t] * facet) * l;
      B[k] = (B[k] * (1 - facet) + tb[t] / tn[t] * facet) * l;
    }

    // 4 + 5. 15-bit colour with ordered dither, 1-bit alpha.
    using (var outBmp = new Bitmap(tw, th, PixelFormat.Format32bppArgb)) {
      var o = new byte[tw * th * 4];
      for (int y = 0; y < th; y++) for (int x = 0; x < tw; x++) {
        int k = y * tw + x;
        if (A[k] < 0.5) continue;
        double dth = (Bayer[(y & 3) * 4 + (x & 3)] / 16.0 - 0.5) * 8.0; // one 5-bit step
        o[k * 4 + 2] = Q(R[k] + dth); o[k * 4 + 1] = Q(G[k] + dth); o[k * 4] = Q(B[k] + dth); o[k * 4 + 3] = 255;
      }
      var od = outBmp.LockBits(new Rectangle(0, 0, tw, th), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
      Marshal.Copy(o, 0, od.Scan0, o.Length);
      outBmp.UnlockBits(od);
      outBmp.Save(outPath, ImageFormat.Png);
    }
  }

  static byte Q(double v) {
    int q = (int)Math.Round(Math.Max(0, Math.Min(255, v)) / 255.0 * 31);
    return (byte)(q * 255 / 31);
  }

  static bool In(double px, double py, double ax, double ay, double bx, double by, double cx, double cy) {
    double d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
    double d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
    double d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
    bool neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
    return !(neg && pos);
  }
}
"@

$inFull = (Resolve-Path -LiteralPath $In).Path
$outFull = if ([System.IO.Path]::IsPathRooted($Out)) { $Out } else { [System.IO.Path]::GetFullPath((Join-Path (Get-Location) $Out)) }

# System.Drawing can't read WebP (and some sites hand out WebP named .png/.jpg).
# If it can't open the file, decode it with Windows' own image codecs (WIC, which
# reads WebP, HEIC, etc. when installed) into a temporary PNG first.
$tmp = $null
try { [System.Drawing.Image]::FromFile($inFull).Dispose() }
catch {
  Add-Type -AssemblyName PresentationCore
  $fs = [System.IO.File]::OpenRead($inFull)
  try {
    $dec = [System.Windows.Media.Imaging.BitmapDecoder]::Create($fs, "PreservePixelFormat", "OnLoad")
    $enc = New-Object System.Windows.Media.Imaging.PngBitmapEncoder
    $enc.Frames.Add($dec.Frames[0])
    $tmp = [System.IO.Path]::Combine([System.IO.Path]::GetTempPath(), [System.IO.Path]::GetRandomFileName() + ".png")
    $os = [System.IO.File]::Create($tmp)
    try { $enc.Save($os) } finally { $os.Close() }
  } catch {
    throw "Can't read '$In' as an image. Windows has no decoder for its format; re-save it as a real PNG or JPG."
  } finally { $fs.Close() }
  $inFull = $tmp
}
try { [Ps1Texture]::Run($inFull, $outFull, $Size, $Cell, $Facet, $WhiteThreshold, $Seed) }
finally { if ($tmp) { Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue } }
Write-Host "Wrote $Out"
