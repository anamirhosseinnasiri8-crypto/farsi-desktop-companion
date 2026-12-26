# Modified in the Farsi Desktop Companion derivative (2026). See README and LICENSE.
# The eyes and fingers of the multi-step helper (local change). Reads windows through
# Windows UI Automation, the interface screen readers use: names of buttons, fields and
# texts, never a picture. Presses a control through its own pattern where it has one, so
# the mouse stays where it is. One JSON line in, one JSON line out.
# Password fields are never read, listed or filled.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$reader = New-Object System.IO.StreamReader ([Console]::OpenStandardInput()), (New-Object System.Text.UTF8Encoding $false)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
Add-Type @"
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class StepWin {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern void mouse_event(uint f, int x, int y, uint d, UIntPtr e);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  public static string Title(IntPtr h) { var s = new StringBuilder(400); GetWindowText(h, s, 400); return s.ToString(); }
  public static uint Pid(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return p; }
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr h, EnumProc p, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint t, out IntPtr r);
  public static string Class(IntPtr h) { var s = new StringBuilder(200); GetClassName(h, s, 200); return s.ToString(); }
  // Chrome and Electron build the page's part of the tree only once a screen reader asks for it.
  public static int WakePage(IntPtr h) { int n = 0; EnumChildWindows(h, (c, x) => { if (Class(c) == "Chrome_RenderWidgetHostHWND") { IntPtr r; SendMessageTimeout(c, 0x3D, IntPtr.Zero, new IntPtr(1), 2, 500, out r); SendMessageTimeout(c, 0x3D, IntPtr.Zero, new IntPtr(-4), 2, 500, out r); n++; } return true; }, IntPtr.Zero); return n; }
  [StructLayout(LayoutKind.Sequential)] public struct RC { public int l, t, r, b; }
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RC r);
  public static int[] Rect(IntPtr h) { RC r; GetWindowRect(h, out r); return new int[] { r.l, r.t, r.r - r.l, r.b - r.t }; }
  // The named parts inside a window ("Mixer", "Playlist"): "x|y|w|h|name".
  public static string[] Parts(IntPtr h) { var o = new List<string>(); EnumChildWindows(h, (c, x) => { var n = Title(c); if (n.Length > 1 && IsWindowVisible(c)) { var r = Rect(c); if (r[2] > 60 && r[3] > 20) o.Add(r[0] + "|" + r[1] + "|" + r[2] + "|" + r[3] + "|" + n); } return o.Count < 60; }, IntPtr.Zero); return o.ToArray(); }
  public static long[] All() { var l = new List<long>(); EnumWindows((h, x) => { int c = 0; DwmGetWindowAttribute(h, 14, out c, 4); if (IsWindowVisible(h) && c == 0 && Title(h).Length > 0) l.Add(h.ToInt64()); return true; }, IntPtr.Zero); return l.ToArray(); }
  public static bool Front(IntPtr h) {
    if (IsIconic(h)) ShowWindow(h, 9);
    if (GetForegroundWindow() == h) return true;
    uint p; uint me = GetCurrentThreadId(); uint other = GetWindowThreadProcessId(GetForegroundWindow(), out p);
    AttachThreadInput(me, other, true); BringWindowToTop(h); SetForegroundWindow(h); AttachThreadInput(me, other, false);
    for (int i = 0; i < 20 && GetForegroundWindow() != h; i++) System.Threading.Thread.Sleep(20);
    return GetForegroundWindow() == h;
  }
  [DllImport("user32.dll")] static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int k);
  public static void Chord(int[] ks) {
    Console.WriteLine("{\"audit\":true,\"chord\":[" + String.Join(",", ks) + "]}");
    bool[] was = new bool[ks.Length]; for (int i = 0; i < ks.Length; i++) was[i] = (GetAsyncKeyState(ks[i]) & 0x8000) != 0;
    foreach (var k in ks) { keybd_event((byte)k, 0, Ext(k), UIntPtr.Zero); System.Threading.Thread.Sleep(8); } for (int i = ks.Length - 1; i >= 0; i--) { keybd_event((byte)ks[i], 0, Ext(ks[i]) | 2, UIntPtr.Zero); System.Threading.Thread.Sleep(4); }
    // Windows sometimes drops a key coming up (24 Dec 2026: Ctrl and Alt stayed down for two minutes).
    // What this pressed itself is let go again until it really is up; what the person held is left alone.
    for (int t = 0; t < 20; t++) { bool stuck = false; for (int i = 0; i < ks.Length; i++) if (!was[i] && (GetAsyncKeyState(ks[i]) & 0x8000) != 0) { stuck = true; keybd_event((byte)ks[i], 0, 2, UIntPtr.Zero); } if (!stuck) break; System.Threading.Thread.Sleep(20); }
  }
  static uint Ext(int k) { return (k >= 0x21 && k <= 0x28) || k == 0x2D || k == 0x2E ? 1u : 0u; }
  // Pressed by the person since the last look: Esc stops the whole task.
  public static bool EscHit() { return (GetAsyncKeyState(0x1B) & 0x8001) != 0; }
  public static void Click(int x, int y) { SetCursorPos(x, y); System.Threading.Thread.Sleep(30); mouse_event(2, 0, 0, 0, UIntPtr.Zero); mouse_event(4, 0, 0, 0, UIntPtr.Zero); }
}
"@
[void][StepWin]::SetProcessDPIAware()
$AE = [System.Windows.Automation.AutomationElement]
$CT = [System.Windows.Automation.ControlType]
$TS = [System.Windows.Automation.TreeScope]
$cache = New-Object System.Windows.Automation.CacheRequest
foreach ($p in $AE::NameProperty, $AE::ControlTypeProperty, $AE::IsPasswordProperty, $AE::IsOffscreenProperty, $AE::IsEnabledProperty, $AE::BoundingRectangleProperty, $AE::HelpTextProperty, $AE::AutomationIdProperty, $AE::HasKeyboardFocusProperty) { $cache.Add($p) }
$cache.AutomationElementMode = [System.Windows.Automation.AutomationElementMode]::Full
$types = @($CT::Button, $CT::Hyperlink, $CT::Edit, $CT::Document, $CT::ComboBox, $CT::CheckBox, $CT::RadioButton, $CT::MenuItem, $CT::TabItem, $CT::ListItem, $CT::TreeItem, $CT::SplitButton, $CT::Slider, $CT::Text, $CT::Group, $CT::DataItem)
$conds = [System.Windows.Automation.Condition[]]@($types | ForEach-Object { New-Object System.Windows.Automation.PropertyCondition ($AE::ControlTypeProperty, $_) })
$any = New-Object System.Windows.Automation.OrCondition (, $conds)
$onScreen = New-Object System.Windows.Automation.AndCondition ([System.Windows.Automation.Condition[]]@($any, (New-Object System.Windows.Automation.PropertyCondition ($AE::IsOffscreenProperty, $false))))
$script:seen = @{}; $script:n = 0

function Pat($el, $p) { $o = $null; try { if ($el.TryGetCurrentPattern($p, [ref]$o)) { return $o } } catch {}; return $null }
function Kind($el) { return ($el.Cached.ControlType.ProgrammaticName -replace '^ControlType\.', '') }
$VP = [System.Windows.Automation.ValuePattern]::Pattern
$TP = [System.Windows.Automation.TextPattern]::Pattern

$isDoc = New-Object System.Windows.Automation.PropertyCondition ($AE::ControlTypeProperty, $CT::Document)
$script:awake = @{}
# Waits, once per window title, until a browser page shows its insides.
function Wake-Page($h) {
  $p = [IntPtr]$h
  if ([StepWin]::Class($p) -notlike 'Chrome_WidgetWin*') { return $false }
  $key = [string]$h + '|' + [StepWin]::Title($p)
  if ($script:awake[$key]) { return $false }
  # A page that did not answer once is asked again later: it may only have been slow to load.
  if (-not $script:slept) { $script:slept = @{} }
  $before = $script:slept[$key]; $budget = 6000
  if ($before) { if (([DateTime]::UtcNow - $before).TotalMilliseconds -lt 1500) { return $false }; $budget = 1500 }
  $root = $AE::FromHandle($p); $sw = [Diagnostics.Stopwatch]::StartNew()
  while ($sw.ElapsedMilliseconds -lt $budget) {
    foreach ($d in $root.FindAll($TS::Descendants, $isDoc)) { try { if ($d.FindFirst($TS::Descendants, [System.Windows.Automation.Condition]::TrueCondition)) { $script:awake[$key] = $true; return $true } } catch {} }
    [void][StepWin]::WakePage($p); Start-Sleep -Milliseconds 120
  }
  $script:slept[$key] = [DateTime]::UtcNow; return $false
}

# An app that draws its own screen names nothing to Windows. For such a window only, the words
# on it are read by the text reader built into Windows. The picture lives in this process's
# memory for that moment: it is never written to disk and never sent anywhere.
$script:ocr = $null
function Wait-Op($op, [Type]$type) { $t = $script:asTask.MakeGenericMethod($type).Invoke($null, @($op)); [void]$t.Wait(8000); return $t.Result }
function Read-Drawn($h, $part) {
  if (-not $script:ocr) {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
    $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
    $script:asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
    $script:ocr = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
    if (-not $script:ocr) { return @() }
  }
  if (-not [StepWin]::Front([IntPtr]$h)) { return @() }   # what lies in front of it is not its own
  Start-Sleep -Milliseconds 60
  $r = [StepWin]::Rect([IntPtr]$h); if ($part) { $r = $part }; if ($r[2] -lt 20 -or $r[3] -lt 20) { return @() }
  $scale = [Math]::Min(1.0, [double][Windows.Media.Ocr.OcrEngine]::MaxImageDimension / [Math]::Max($r[2], $r[3]))
  $bmp = New-Object System.Drawing.Bitmap $r[2], $r[3]; $g = [System.Drawing.Graphics]::FromImage($bmp); $ms = New-Object System.IO.MemoryStream
  try {
    $g.CopyFromScreen($r[0], $r[1], 0, 0, $bmp.Size)
    if ($scale -lt 1) { $small = New-Object System.Drawing.Bitmap $bmp, ([int]($r[2] * $scale)), ([int]($r[3] * $scale)); $small.Save($ms, [System.Drawing.Imaging.ImageFormat]::Bmp); $small.Dispose() } else { $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Bmp) }
    $ms.Position = 0
    $dec = Wait-Op ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync([System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($ms))) ([Windows.Graphics.Imaging.BitmapDecoder])
    $soft = Wait-Op ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $res = Wait-Op ($script:ocr.RecognizeAsync($soft)) ([Windows.Media.Ocr.OcrResult])
  } finally { $g.Dispose(); $bmp.Dispose(); $ms.Dispose() }
  $out = New-Object System.Collections.ArrayList
  foreach ($l in $res.Lines) {
    $cur = $null
    foreach ($w in $l.Words) {
      $b = $w.BoundingRect; $x = $b.X / $scale + $r[0]; $y = $b.Y / $scale + $r[1]; $ww = $b.Width / $scale; $hh = $b.Height / $scale
      # Words that stand apart on one line are different buttons.
      if ($cur -and ($x - ($cur.x + $cur.w)) -lt ($hh * 0.9)) { $cur.name += ' ' + $w.Text; $cur.w = $x + $ww - $cur.x; $cur.h = [Math]::Max($cur.h, $hh); [void]$cur.words.Add(@([string]$w.Text, $x, $y, $ww, $hh)) }
      else { $cur = @{ name=[string]$w.Text; x=$x; y=$y; w=$ww; h=$hh; words=(New-Object System.Collections.ArrayList) }; [void]$cur.words.Add(@([string]$w.Text, $x, $y, $ww, $hh)); [void]$out.Add($cur) }
    }
  }
  return $out.ToArray()
}
function Look-Drawn($h) {
  $sw = [Diagnostics.Stopwatch]::StartNew(); $out = New-Object System.Collections.ArrayList
  foreach ($p in [StepWin]::Parts([IntPtr]$h)) { $a = $p.Split([char[]]'|', 5); $script:n++; $rc = @([int]$a[0], [int]$a[1], [int]$a[2], [int]$a[3]); $script:seen[$script:n] = @{ at=$rc }; [void]$out.Add(@{ id=$script:n; type='Part'; name=$a[4]; rect=$rc }) }
  foreach ($w in @(Read-Drawn $h)) { if (([string]$w.name).Trim().Length -lt 2) { continue }; $script:n++; $rc = @([int]$w.x, [int]$w.y, [int]$w.w, [int]$w.h); $script:seen[$script:n] = @{ at=$rc; words=$w.words }; [void]$out.Add(@{ id=$script:n; type='Word'; name=[string]$w.name; rect=$rc }) }
  return @{ ok=$true; drawn=$true; hwnd=[int64]$h; title=[StepWin]::Title([IntPtr]$h); controls=@($out.ToArray()); texts=1; ms=[int]$sw.ElapsedMilliseconds }
}

# For a thing without any name only, and only when the helper asks for it: a small picture of this one window. It goes back
# as text and is never written to disk. Half the size is enough: 6 of 6 made-up buttons were found on it (25 Dec 2026).
function Take-Shot($h, [int]$most) {
  if (-not [StepWin]::Front([IntPtr]$h)) { return @{ ok=$false; error='the window would not come to the front' } }
  Start-Sleep -Milliseconds 80
  $r = [StepWin]::Rect([IntPtr]$h); $s = [System.Windows.Forms.SystemInformation]::VirtualScreen
  $x = [Math]::Max($r[0], $s.X); $y = [Math]::Max($r[1], $s.Y); $w = [Math]::Min($r[0] + $r[2], $s.Right) - $x; $t = [Math]::Min($r[1] + $r[3], $s.Bottom) - $y
  if ($w -lt 40 -or $t -lt 40) { return @{ ok=$false; error='the window is too small' } }
  $k = [Math]::Min(1.0, $most / [double][Math]::Max($w, $t)); $bmp = New-Object System.Drawing.Bitmap $w, $t; $g = [System.Drawing.Graphics]::FromImage($bmp); $ms = New-Object System.IO.MemoryStream; $small = $null
  try {
    $g.CopyFromScreen($x, $y, 0, 0, $bmp.Size)
    if ([int64][StepWin]::GetForegroundWindow() -ne [int64]$h) { return @{ ok=$false; error='another window came to the front' } }
    $small = New-Object System.Drawing.Bitmap ([int]($w * $k)), ([int]($t * $k)); $q = [System.Drawing.Graphics]::FromImage($small); $q.InterpolationMode = 'HighQualityBicubic'; $q.DrawImage($bmp, 0, 0, $small.Width, $small.Height); $q.Dispose()
    $enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }; $ep = New-Object System.Drawing.Imaging.EncoderParameters 1; $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 70L
    $small.Save($ms, $enc, $ep); return @{ ok=$true; img=[Convert]::ToBase64String($ms.ToArray()); rect=@([int]$x, [int]$y, [int]$w, [int]$t) }
  } finally { $g.Dispose(); $bmp.Dispose(); if ($small) { $small.Dispose() }; $ms.Dispose() }
}

# Buttons that carry a word on the screen but no name for Windows ("New chat" in the ChatGPT app,
# 24 Dec 2026). Only the strip they lie in is read, by the reader built into Windows, in memory;
# as long as they stay where they are, the names are kept.
$script:tags = @{}
function Name-Blanks($h, $blanks) {
  $w = [StepWin]::Rect([IntPtr]$h); $ok = @($blanks | Where-Object { $_.r[2] -ge 24 -and $_.r[3] -ge 14 -and $_.r[3] -le 160 -and $_.r[0] -ge ($w[0] - 8) -and $_.r[1] -ge ($w[1] - 8) -and ($_.r[0] + $_.r[2]) -le ($w[0] + $w[2] + 8) -and ($_.r[1] + $_.r[3]) -le ($w[1] + $w[3] + 8) } | Select-Object -First 40)
  if ($ok.Count -eq 0 -or [int64][StepWin]::GetForegroundWindow() -ne [int64]$h) { return @() }
  $key = [string]$h + '|' + [StepWin]::Title([IntPtr]$h) + '|' + (($ok | ForEach-Object { $_.r -join ',' }) -join ';'); $had = $script:tags[$key]
  if (-not $had -or ([DateTime]::UtcNow - $had.at).TotalSeconds -gt 60) {
    $x = ($ok | ForEach-Object { $_.r[0] } | Measure-Object -Minimum).Minimum; $y = ($ok | ForEach-Object { $_.r[1] } | Measure-Object -Minimum).Minimum
    $x2 = ($ok | ForEach-Object { $_.r[0] + $_.r[2] } | Measure-Object -Maximum).Maximum; $y2 = ($ok | ForEach-Object { $_.r[1] + $_.r[3] } | Measure-Object -Maximum).Maximum
    $lines = @(); try { $lines = @(Read-Drawn $h @([int]$x, [int]$y, [int]($x2 - $x), [int]($y2 - $y))) } catch {}
    $names = @{}; foreach ($b in $ok) { $say = @(); foreach ($l in $lines) { $cx = $l.x + $l.w / 2; $cy = $l.y + $l.h / 2; if ($cx -ge $b.r[0] -and $cx -le ($b.r[0] + $b.r[2]) -and $cy -ge $b.r[1] -and $cy -le ($b.r[1] + $b.r[3])) { $say += [string]$l.name } }; $names[($b.r -join ',')] = (($say -join ' ') -replace '\s+', ' ').Trim() }
    if ($script:tags.Count -gt 40) { $script:tags = @{} }; $had = @{ at=[DateTime]::UtcNow; names=$names }; $script:tags[$key] = $had
  }
  $got = @(); foreach ($b in $ok) { $nm = [string]$had.names[($b.r -join ',')]; if (($nm -replace '[^\p{L}\p{N}]', '').Length -ge 2) { $got += @{ el=$b.el; k=$b.k; name=$nm; r=$b.r } } }
  return $got
}

function Look($h, [bool]$all) {
  [void](Wake-Page $h)
  $sw = [Diagnostics.Stopwatch]::StartNew()
  $root = $AE::FromHandle([IntPtr]$h)
  $scope = $cache.Activate()
  try { $found = $root.FindAll($TS::Descendants, $(if ($all) { $any } else { $onScreen })) } finally { $scope.Dispose() }
  $script:seen = @{}; $script:n = 0; $pages = @()
  # Where the web page lies in a browser window, to tell its buttons from the browser's own.
  if ([StepWin]::Class([IntPtr]$h) -like 'Chrome_WidgetWin*') { foreach ($el in $found) { if ((Kind $el) -eq 'Document') { $r = $el.Cached.BoundingRectangle; if (-not $r.IsEmpty -and $r.Width -gt 100 -and $r.Height -gt 60) { $pages += $r } } } }
  $out = New-Object System.Collections.ArrayList; $texts = 0; $picks = 0; $blanks = @()
  foreach ($el in $found) {
    $k = Kind $el
    if ([bool]$el.Cached.IsPassword) { [void]$out.Add(@{ id=0; type='Password'; name='' }); continue }
    $name = ([string]$el.Cached.Name) -replace '\s+', ' '
    if ($k -eq 'Text') { $texts++; continue }
    $editable = $false; $value = $null
    if ($k -eq 'Edit' -or $k -eq 'Group' -or $k -eq 'Document' -or $k -eq 'ComboBox') {
      $v = Pat $el $VP
      if ($v) { try { $editable = -not [bool]$v.Current.IsReadOnly; if ($k -ne 'Document' -and $editable) { $value = ([string]$v.Current.Value) } } catch {} }
      if ($k -eq 'Group' -and -not $editable) { continue }
      if ($k -eq 'Document' -and -not $editable) { continue }
    }
    if (-not $name) { $name = [string]$el.Cached.HelpText }
    if (-not $name) { $name = [string]$el.Cached.AutomationId; if ($name -match '^(?:radix|react|headlessui|mui|:r|base-ui|ember)|^[«:_\W\d]') { $name = '' } }
    if (-not $name -and -not $editable) { if ($k -in 'Button','Hyperlink','MenuItem','ListItem','TabItem') { $r = $el.Cached.BoundingRectangle; if (-not $r.IsEmpty) { $blanks += @{ el=$el; k=$k; r=@([int]$r.X, [int]$r.Y, [int]$r.Width, [int]$r.Height) } } }; continue }
    $script:n++; $script:seen[$script:n] = $el
    $r = $el.Cached.BoundingRectangle
    $o = @{ id=$script:n; type=$k; name=$name.Substring(0, [Math]::Min(140, $name.Length)); enabled=[bool]$el.Cached.IsEnabled }
    if (-not $r.IsEmpty) { $o.rect = @([int]$r.X, [int]$r.Y, [int]$r.Width, [int]$r.Height); foreach ($pg in $pages) { if ($pg.Contains($r.X + $r.Width / 2, $r.Y + $r.Height / 2)) { $o.page = $true; break } } }
    if ($editable) { $o.editable = $true; if ($value) { $o.value = $value.Substring(0, [Math]::Min(200, $value.Length)) } }
    if ([bool]$el.Cached.HasKeyboardFocus) { $o.focus = $true }
    if ($k -eq 'CheckBox' -or $k -eq 'Button') { $t = Pat $el ([System.Windows.Automation.TogglePattern]::Pattern); if ($t) { $o.on = ([string]$t.Current.ToggleState -eq 'On') } }
    if ($k -eq 'TabItem' -or $k -eq 'RadioButton') { $s = Pat $el ([System.Windows.Automation.SelectionItemPattern]::Pattern); if ($s) { $o.on = [bool]$s.Current.IsSelected } }
    # An entry of a list where one is chosen already (a colour, a style, a side menu).
    if ($k -eq 'ListItem' -and $picks -lt 80) { $picks++; $s = Pat $el ([System.Windows.Automation.SelectionItemPattern]::Pattern); if ($s) { try { $sc = $s.Current.SelectionContainer; if ($sc) { $sp = Pat $sc ([System.Windows.Automation.SelectionPattern]::Pattern); if ($sp -and @($sp.Current.GetSelection()).Count -gt 0) { $o.pick = $true } } } catch {} } }
    [void]$out.Add($o)
  }
  if ($blanks.Count -gt 0) { foreach ($b in @(Name-Blanks $h $blanks)) { $script:n++; $script:seen[$script:n] = $b.el; $o = @{ id=$script:n; type=$b.k; name=$b.name.Substring(0, [Math]::Min(80, $b.name.Length)); enabled=$true; rect=$b.r; read=$true }; foreach ($pg in $pages) { if ($pg.Contains($b.r[0] + $b.r[2] / 2, $b.r[1] + $b.r[3] / 2)) { $o.page = $true; break } }; [void]$out.Add($o) } }
  if ($out.Count -eq 0 -and $texts -eq 0 -and [StepWin]::Class([IntPtr]$h) -notlike 'Chrome_WidgetWin*') { return Look-Drawn $h }
  return @{ ok=$true; hwnd=[int64]$h; title=[StepWin]::Title([IntPtr]$h); controls=@($out.ToArray()); found=$found.Count; texts=$texts; ms=[int]$sw.ElapsedMilliseconds }
}

# The words of a window: its web page or document, or else the names of its labels.
# A page's words from its text pieces, in the order they are written. The document's own text
# (TextPattern) comes in the order it is drawn, which jumbles Persian lines holding a number.
function Read-Page($doc, [int]$max) {
  $scope = $cache.Activate()
  try { $parts = $doc.FindAll($TS::Descendants, $isPiece) } finally { $scope.Dispose() }
  $sb = New-Object System.Text.StringBuilder; $last = $null
  foreach ($p in $parts) {
    if ($sb.Length -gt $max) { break }
    $k = Kind $p
    if ($k -ne 'Text') { if ([bool]$p.Cached.IsPassword) { continue }; $v = Pat $p $VP; $nm = ''; if ($v) { try { if (-not [bool]$v.Current.IsReadOnly) { $nm = [string]$v.Current.Value } } catch {} }; if (-not $nm) { continue } } else { $nm = [string]$p.Cached.Name }
    if (-not $nm) { continue }
    $r = $p.Cached.BoundingRectangle
    if ($sb.Length -gt 0) {
      $same = $last -and -not $r.IsEmpty -and -not $last.IsEmpty -and $r.Y -lt ($last.Bottom - 3) -and $r.Bottom -gt ($last.Y + 3)
      if (-not $same) { [void]$sb.Append([char]10); if ($last -and -not $last.IsEmpty -and -not $r.IsEmpty -and ($r.Y - $last.Bottom) -gt 14) { [void]$sb.Append([char]10) } }
    }
    [void]$sb.Append($nm); $last = $r
  }
  return ($sb.ToString() -replace "(\r?\n[ \t]*){3,}", "`n`n")
}
$isPiece = New-Object System.Windows.Automation.OrCondition ([System.Windows.Automation.Condition[]]@((New-Object System.Windows.Automation.PropertyCondition ($AE::ControlTypeProperty, $CT::Text)), (New-Object System.Windows.Automation.PropertyCondition ($AE::ControlTypeProperty, $CT::Edit))))
function Read-Text($h, [int]$max) {
  [void](Wake-Page $h)
  $root = $AE::FromHandle([IntPtr]$h)
  if ([StepWin]::Class([IntPtr]$h) -like 'Chrome_WidgetWin*') {
    $most = ''
    foreach ($d in $root.FindAll($TS::Descendants, $isDoc)) { try { if ($d.Current.IsOffscreen) { continue }; $t = Read-Page $d $max; if ($t.Length -gt $most.Length) { $most = $t } } catch {} }
    if ($most) { return @{ ok=$true; from='page'; text=$most } }
  }
  $best = ''
  $docs = $root.FindAll($TS::Descendants, (New-Object System.Windows.Automation.PropertyCondition ($AE::ControlTypeProperty, $CT::Document)))
  foreach ($d in $docs) { try { if ($d.Current.IsOffscreen) { continue } } catch {}; $p = Pat $d $TP; if ($p) { $t = [string]$p.DocumentRange.GetText($max); if ($t.Length -gt $best.Length) { $best = $t } } }
  if ($best) { return @{ ok=$true; from='page'; text=$best } }
  $scope = $cache.Activate()
  try { $ts2 = $root.FindAll($TS::Descendants, (New-Object System.Windows.Automation.PropertyCondition ($AE::ControlTypeProperty, $CT::Text))) } finally { $scope.Dispose() }
  $sb = New-Object System.Text.StringBuilder
  foreach ($t in $ts2) { if ($sb.Length -gt $max) { break }; $nm = [string]$t.Cached.Name; if ($nm) { [void]$sb.AppendLine($nm) } }
  if ($sb.Length -eq 0) { return @{ ok=$true; from='screen'; text=((@(Read-Drawn $h) | ForEach-Object { $_.name }) -join "`n") } }
  return @{ ok=$true; from='labels'; text=$sb.ToString() }
}

function Trace-Press([string]$label) {
  if ($label -notmatch '^(stop|stop generating|stop streaming|stop response|stop answering|توقف|ارسال|send|send message|send prompt|new chat|new|chat|claude|code|cowork|codex|tab|focus)$') { $label = 'control' }
  [Console]::Out.WriteLine((ConvertTo-Json -InputObject @{audit=$true; press=$label} -Compress))
}
function Press-Control($el, [string]$word) {
  $label = 'control'
  try { if ($el -isnot [hashtable]) { $label = $el.Current.Name } } catch {}
  Trace-Press $label
  if ($el -is [hashtable]) { $a = $el.at; if ($word -and $el.words) { foreach ($x in $el.words) { if ([string]$x[0] -eq $word) { $a = $x[1..4]; break } } }; [StepWin]::Click([int]($a[0] + $a[2] / 2), [int]($a[1] + $a[3] / 2)); return 'click' }
  $i = Pat $el ([System.Windows.Automation.InvokePattern]::Pattern); if ($i) { $i.Invoke(); return 'invoke' }
  $s = Pat $el ([System.Windows.Automation.SelectionItemPattern]::Pattern); if ($s) { $s.Select(); return 'select' }
  $t = Pat $el ([System.Windows.Automation.TogglePattern]::Pattern); if ($t) { $t.Toggle(); return 'toggle' }
  $x = Pat $el ([System.Windows.Automation.ExpandCollapsePattern]::Pattern); if ($x) { if ([string]$x.Current.ExpandCollapseState -eq 'Collapsed') { $x.Expand() } else { $x.Collapse() }; return 'expand' }
  $si = Pat $el ([System.Windows.Automation.ScrollItemPattern]::Pattern); if ($si) { try { $si.ScrollIntoView() } catch {} }
  $r = $el.Current.BoundingRectangle; if ($r.IsEmpty) { throw 'it is not on the screen' }
  [StepWin]::Click([int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2)); return 'click'
}

function Save-Clip() {
  $CB = [System.Windows.Forms.Clipboard]; $s = @{ text=$null; image=$null; files=$null }
  try { if ($CB::ContainsText()) { $s.text = $CB::GetText() } elseif ($CB::ContainsImage()) { $s.image = $CB::GetImage() } elseif ($CB::ContainsFileDropList()) { $s.files = $CB::GetFileDropList() } } catch {}
  return $s
}
function Restore-Clip($s) {
  $CB = [System.Windows.Forms.Clipboard]
  try { if ($null -ne $s.text) { $CB::SetText($s.text) } elseif ($null -ne $s.image) { $CB::SetImage($s.image) } elseif ($null -ne $s.files) { $CB::SetFileDropList($s.files) } else { $CB::Clear() } } catch {}
}
function Focus-Control($el) {
  if ([bool]$el.Current.IsPassword) { throw 'a password field is for the person' }
  try { $el.SetFocus() } catch {}
  Start-Sleep -Milliseconds 40
  if (-not [bool]$el.Current.HasKeyboardFocus) {
    $r = $el.Current.BoundingRectangle
    if (-not $r.IsEmpty) { Trace-Press focus; [StepWin]::Click([int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2)); Start-Sleep -Milliseconds 80 }
  }
}
# The words go in by paste, whole, and the clipboard is put back.
function Fill($h, $el, [string]$text, [bool]$replace, [bool]$enter) {
  if (-not [StepWin]::Front([IntPtr]$h)) { return @{ ok=$false; error='the window would not come to the front' } }
  if ($el) { Focus-Control $el }
  $f = $AE::FocusedElement
  if (-not $f) { return @{ ok=$false; error='nothing has the keyboard focus' } }
  if ([bool]$f.Current.IsPassword) { return @{ ok=$false; error='a password field is for the person' } }
  # A bubble of the same app ("restore pages?", a new tab settling) may hold the front for a moment.
  for ($i = 0; $i -lt 8 -and [int64][StepWin]::GetForegroundWindow() -ne [int64]$h; $i++) {
    Start-Sleep -Milliseconds 120; [void][StepWin]::Front([IntPtr]$h)
    if ($el) { Focus-Control $el; $f = $AE::FocusedElement; if (-not $f -or [bool]$f.Current.IsPassword) { return @{ ok=$false; error='the box did not take the focus' } } }
  }
  if ([int64][StepWin]::GetForegroundWindow() -ne [int64]$h) { return @{ ok=$false; error='another window keeps coming to the front' } }
  $saved = Save-Clip; $want = ($text -replace '\s+', '')
  # What stood there before: a short word may be in it already, and that is not the new one.
  $had = ''; try { $v = Pat $f $VP; if ($v) { $had = [string]$v.Current.Value }; if (-not $had) { $t = Pat $f $TP; if ($t) { $had = [string]$t.DocumentRange.GetText(60000) } } } catch {}; $had = $had -replace '\s+', ''
  try {
    if ($replace) { [StepWin]::Chord([int[]]@(0x11, 0x41)); Start-Sleep -Milliseconds 30 }
    [System.Windows.Forms.Clipboard]::SetText($text); Start-Sleep -Milliseconds 30
    [StepWin]::Chord([int[]]@(0x11, 0x56))
    $landed = $null; $head = $want.Substring(0, [Math]::Min(24, $want.Length))
    for ($i = 0; $i -lt 15; $i++) {
      Start-Sleep -Milliseconds 80; $now = $null
      try { $v = Pat $f $VP; if ($v) { $now = [string]$v.Current.Value }; if (-not $now) { $t = Pat $f $TP; if ($t) { $now = [string]$t.DocumentRange.GetText(60000) } } } catch {}
      if ($null -eq $now) { continue }
      $is = $now -replace '\s+', ''; $landed = ($is.Contains($head) -and ($replace -or $is -ne $had -or -not $had)); if ($landed) { break }
    }
  } finally { Restore-Clip $saved }
  if ($enter -and $landed -ne $false) {
    if ([int64][StepWin]::GetForegroundWindow() -ne [int64]$h) { return @{ ok=$false; error='another window came to the front before Enter' } }
    Start-Sleep -Milliseconds 120; [StepWin]::Chord([int[]]@(0x0D))
  }
  return @{ ok=($landed -ne $false); landed=$landed; entered=[bool]($enter -and $landed -ne $false); field=[string]$f.Current.Name }
}

# The file itself goes into the box, the way a person pastes one copied in Explorer.
function Give-File($h, $el, [string]$path) {
  if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { return @{ ok=$false; error='the file is gone' } }
  if (-not [StepWin]::Front([IntPtr]$h)) { return @{ ok=$false; error='the window would not come to the front' } }
  Focus-Control $el
  if ([int64][StepWin]::GetForegroundWindow() -ne [int64]$h) { return @{ ok=$false; error='another window keeps coming to the front' } }
  $saved = Save-Clip
  try { $l = New-Object System.Collections.Specialized.StringCollection; [void]$l.Add($path); [System.Windows.Forms.Clipboard]::SetFileDropList($l); Start-Sleep -Milliseconds 60; [StepWin]::Chord([int[]]@(0x11, 0x56)); Start-Sleep -Milliseconds 900 } finally { Restore-Clip $saved }
  return @{ ok=$true }
}

function Handle($q) {
  switch ([string]$q.op) {
    'ping' { return @{ ok=$true } }
    'windows' {
      $names = @{}; $l = New-Object System.Collections.ArrayList
      foreach ($h in [StepWin]::All()) { $wp = [StepWin]::Pid([IntPtr]$h); if (-not $names.ContainsKey($wp)) { try { $names[$wp] = (Get-Process -Id $wp).ProcessName } catch { $names[$wp] = '' } }
        [void]$l.Add(@{ hwnd=$h; title=[StepWin]::Title([IntPtr]$h); process=$names[$wp]; min=[StepWin]::IsIconic([IntPtr]$h) }) }
      return @{ ok=$true; front=[int64][StepWin]::GetForegroundWindow(); windows=@($l.ToArray()) }
    }
    'front' { return @{ ok=[StepWin]::Front([IntPtr][int64]$q.hwnd) } }
    'look' { return Look ([int64]$q.hwnd) ([bool]$q.all) }
    # The tabs along the top of a browser: quick, the page itself is not walked.
    'tabs' {
      $root = $AE::FromHandle([IntPtr][int64]$q.hwnd); $w = [System.Windows.Automation.TreeWalker]::ControlViewWalker
      $isTab = New-Object System.Windows.Automation.PropertyCondition ($AE::ControlTypeProperty, $CT::TabItem)
      $l = New-Object System.Collections.ArrayList; $script:tabs = @{}; $n = 0; $y = $null
      foreach ($t in $root.FindAll($TS::Descendants, $isTab)) {
        $r = $t.Current.BoundingRectangle; if ($null -eq $y -and -not $r.IsEmpty) { $y = $r.Y }
        if (-not $r.IsEmpty -and [Math]::Abs($r.Y - $y) -gt 12) { continue }
        $n++; $script:tabs[$n] = $t; $s = Pat $t ([System.Windows.Automation.SelectionItemPattern]::Pattern)
        [void]$l.Add(@{ id=$n; name=[string]$t.Current.Name; on=[bool]($s -and $s.Current.IsSelected) })
      }
      return @{ ok=$true; tabs=@($l.ToArray()) }
    }
    'tab' { $t = $script:tabs[[int]$q.on]; if (-not $t) { return @{ ok=$false; error='no such tab' } }; return @{ ok=$true; how=(Press-Control $t) } }
    'text' { return Read-Text ([int64]$q.hwnd) $(if ($q.max) { [int]$q.max } else { 60000 }) }
    'press' { $el = $script:seen[[int]$q.on]; if (-not $el) { return @{ ok=$false; error='no such control' } }; return @{ ok=$true; how=(Press-Control $el ([string]$q.word)) } }
    'fill' {
      $el = $null; if ($q.on) { $el = $script:seen[[int]$q.on]; if (-not $el) { return @{ ok=$false; error='no such control' } } }
      return Fill ([int64]$q.hwnd) $el ([string]$q.text) ([bool]$q.replace) ([bool]$q.enter)
    }
    'attach' { $el = $script:seen[[int]$q.on]; if (-not $el) { return @{ ok=$false; error='no such control' } }; return Give-File ([int64]$q.hwnd) $el ([string]$q.path) }
    'keys' {
      if (-not [StepWin]::Front([IntPtr][int64]$q.hwnd)) { return @{ ok=$false; error='the window would not come to the front' } }
      [StepWin]::Chord([int[]]@($q.keys | ForEach-Object { [int]$_ })); return @{ ok=$true }
    }
    'shot' { return Take-Shot ([int64]$q.hwnd) $(if ($q.max) { [int]$q.max } else { 960 }) }
    'point' {
      if (-not [StepWin]::Front([IntPtr][int64]$q.hwnd)) { return @{ ok=$false; error='the window would not come to the front' } }
      $r = [StepWin]::Rect([IntPtr][int64]$q.hwnd); if ([int]$q.x -lt $r[0] -or [int]$q.y -lt $r[1] -or [int]$q.x -ge ($r[0] + $r[2]) -or [int]$q.y -ge ($r[1] + $r[3])) { return @{ ok=$false; error='that spot is outside the window' } }
      Trace-Press 'control'; [StepWin]::Click([int]$q.x, [int]$q.y); return @{ ok=$true; how='click' }
    }
    'esc' { return @{ ok=$true; hit=[StepWin]::EscHit() } }
    'value' { $el = $script:seen[[int]$q.on]; $v = Pat $el $VP; if ($v) { return @{ ok=$true; value=[string]$v.Current.Value } }; $t = Pat $el $TP; if ($t) { return @{ ok=$true; value=[string]$t.DocumentRange.GetText(20000) } }; return @{ ok=$false; error='it has no text' } }
    default { return @{ ok=$false; error='unknown op' } }
  }
}
while ($null -ne ($line = $reader.ReadLine())) {
  if (-not $line.Trim()) { continue }
  $id = $null
  try { $q = ConvertFrom-Json -InputObject $line; $id = $q.id; $a = Handle $q } catch { $a = @{ ok=$false; error=[string]$_.Exception.Message } }
  $a.id = $id
  [Console]::Out.WriteLine((ConvertTo-Json -InputObject $a -Depth 6 -Compress)); [Console]::Out.Flush()
}
