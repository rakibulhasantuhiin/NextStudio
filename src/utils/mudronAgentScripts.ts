export const MUDRON_AGENT_VERSION = 'v1.4.0';

export function buildMudronAgentStartBat(): string {
  return `@echo off\r\ntitle NextStudio Mudron Print Agent\r\npowershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0NextStudio-Mudron-Agent.ps1"\r\n`;
}

export function buildMudronAgentAutoStartBat(): string {
  return `@echo off\r\nset "TARGET=%~dp0Start-Mudron-Agent.bat"\r\nset "SHORTCUT=%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\NextStudioMudronAgent.lnk"\r\npowershell -NoProfile -Command "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut('%SHORTCUT%'); $s.TargetPath = '%TARGET%'; $s.WorkingDirectory = '%~dp0'; $s.WindowStyle = 7; $s.Save()"\r\necho Auto-start shortcut added! Agent will launch automatically with Windows.\r\npause\r\n`;
}

export function buildWindowsPowerShellAgentScript(): string {
  return `<#
.SYNOPSIS
  NextStudio Mudron Print Agent ${MUDRON_AGENT_VERSION}
  Runs quietly in the Windows System Tray, auto-detects ALL connected printers
  (Canon G2010 series, Epson L3110/L3210, HP, Brother, Samsung, etc.),
  receives QR customer orders from NextStudio, prints automatically, and deletes temp files.
#>

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$ErrorActionPreference = 'SilentlyContinue'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ConfigPath = Join-Path $ScriptDir 'agent-config.json'
$TempDir = Join-Path $env:TEMP 'NextStudioMudronJobs'
if (-not (Test-Path $TempDir)) { New-Item -ItemType Directory -Path $TempDir | Out-Null }

function Load-AgentConfig {
  if (Test-Path $ConfigPath) {
    try { return Get-Content $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json } catch {}
  }
  return [PSCustomObject]@{
    serverUrl = 'http://localhost:3000'
    pairingCode = ''
    deviceId = ''
    deviceToken = ''
    shopName = ''
    agentVersion = '${MUDRON_AGENT_VERSION}'
  }
}

function Save-AgentConfig($cfg) {
  $cfg | ConvertTo-Json -Depth 6 | Set-Content -Path $ConfigPath -Encoding UTF8
}

function Get-InstalledPrinters {
  $result = @()
  try {
    $printers = Get-Printer -ErrorAction Stop
    foreach ($p in $printers) {
      $status = if ($p.PrinterStatus -eq 'Offline' -or $p.PrinterStatus -eq 'Error') { 'offline' } elseif ($p.PrinterStatus -eq 'Printing') { 'busy' } else { 'ready' }
      $isMono = ($p.Name -match 'mono|bw|black|laserjet 10|m1005|lbp2900')
      $result += [PSCustomObject]@{
        id = ($p.Name -replace '[^a-zA-Z0-9]+', '-').ToLower().Trim('-')
        name = $p.Name
        status = $status
        type = if ($isMono) { 'bw' } else { 'color' }
        paperSizes = @('A4', 'Legal', 'A3')
        duplexSizes = @('A4', 'Legal')
        enabled = $true
        isDefault = [bool]$p.Default
      }
    }
  } catch {
    foreach ($name in [System.Drawing.Printing.PrinterSettings]::InstalledPrinters) {
      $result += [PSCustomObject]@{
        id = ($name -replace '[^a-zA-Z0-9]+', '-').ToLower().Trim('-')
        name = $name
        status = 'ready'
        type = 'color'
        paperSizes = @('A4', 'Legal')
        duplexSizes = @('A4')
        enabled = $true
        isDefault = $false
      }
    }
  }
  return $result
}

function Show-PairingPrompt($defaultUrl, $defaultCode) {
  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'NextStudio Mudron Print Agent'
  $form.Size = New-Object System.Drawing.Size(420, 290)
  $form.StartPosition = 'CenterScreen'
  $form.FormBorderStyle = 'FixedDialog'
  $form.MaximizeBox = $false
  $form.BackColor = [System.Drawing.Color]::White

  $lblTitle = New-Object System.Windows.Forms.Label
  $lblTitle.Text = 'Connect Computer to NextStudio Mudron'
  $lblTitle.Font = New-Object System.Drawing.Font('Segoe UI', 12, [System.Drawing.FontStyle]::Bold)
  $lblTitle.ForeColor = [System.Drawing.Color]::FromArgb(29, 78, 216)
  $lblTitle.Location = New-Object System.Drawing.Point(20, 18)
  $lblTitle.Size = New-Object System.Drawing.Size(370, 26)
  $form.Controls.Add($lblTitle)

  $lblUrl = New-Object System.Windows.Forms.Label
  $lblUrl.Text = 'Server URL:'
  $lblUrl.Location = New-Object System.Drawing.Point(20, 56)
  $lblUrl.Size = New-Object System.Drawing.Size(370, 20)
  $form.Controls.Add($lblUrl)

  $txtUrl = New-Object System.Windows.Forms.TextBox
  $txtUrl.Text = $defaultUrl
  $txtUrl.Location = New-Object System.Drawing.Point(20, 78)
  $txtUrl.Size = New-Object System.Drawing.Size(365, 25)
  $form.Controls.Add($txtUrl)

  $lblCode = New-Object System.Windows.Forms.Label
  $lblCode.Text = '6-Digit Pairing Code (from Devices page -> + Connect Computer):'
  $lblCode.Location = New-Object System.Drawing.Point(20, 118)
  $lblCode.Size = New-Object System.Drawing.Size(370, 20)
  $form.Controls.Add($lblCode)

  $txtCode = New-Object System.Windows.Forms.TextBox
  $txtCode.Text = $defaultCode
  $txtCode.Font = New-Object System.Drawing.Font('Consolas', 14, [System.Drawing.FontStyle]::Bold)
  $txtCode.Location = New-Object System.Drawing.Point(20, 140)
  $txtCode.Size = New-Object System.Drawing.Size(365, 32)
  $form.Controls.Add($txtCode)

  $btnOk = New-Object System.Windows.Forms.Button
  $btnOk.Text = 'Connect Agent'
  $btnOk.BackColor = [System.Drawing.Color]::FromArgb(37, 99, 235)
  $btnOk.ForeColor = [System.Drawing.Color]::White
  $btnOk.FlatStyle = 'Flat'
  $btnOk.Location = New-Object System.Drawing.Point(20, 194)
  $btnOk.Size = New-Object System.Drawing.Size(210, 36)
  $btnOk.DialogResult = [System.Windows.Forms.DialogResult]::OK
  $form.Controls.Add($btnOk)

  $btnCancel = New-Object System.Windows.Forms.Button
  $btnCancel.Text = 'Cancel'
  $btnCancel.Location = New-Object System.Drawing.Point(242, 194)
  $btnCancel.Size = New-Object System.Drawing.Size(143, 36)
  $btnCancel.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
  $form.Controls.Add($btnCancel)

  $form.AcceptButton = $btnOk
  if ($form.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
    return @{ serverUrl = $txtUrl.Text.Trim().TrimEnd('/'); code = $txtCode.Text.Trim() }
  }
  return $null
}

function Show-ConnectedDialog($shopName, $dashboardUrl) {
  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'Mudron Print Agent'
  $form.Size = New-Object System.Drawing.Size(400, 290)
  $form.StartPosition = 'CenterScreen'
  $form.FormBorderStyle = 'FixedDialog'
  $form.MaximizeBox = $false
  $form.BackColor = [System.Drawing.Color]::White

  $header = New-Object System.Windows.Forms.Panel
  $header.Size = New-Object System.Drawing.Size(400, 48)
  $header.BackColor = [System.Drawing.Color]::FromArgb(240, 246, 255)
  $form.Controls.Add($header)

  $lblBrand = New-Object System.Windows.Forms.Label
  $lblBrand.Text = 'Mudron Print Agent  ${MUDRON_AGENT_VERSION}'
  $lblBrand.Font = New-Object System.Drawing.Font('Segoe UI', 10.5, [System.Drawing.FontStyle]::Bold)
  $lblBrand.ForeColor = [System.Drawing.Color]::FromArgb(15, 23, 42)
  $lblBrand.Location = New-Object System.Drawing.Point(16, 13)
  $lblBrand.Size = New-Object System.Drawing.Size(340, 22)
  $header.Controls.Add($lblBrand)

  $lblOk = New-Object System.Windows.Forms.Label
  $lblOk.Text = 'Connected!'
  $lblOk.Font = New-Object System.Drawing.Font('Segoe UI', 16, [System.Drawing.FontStyle]::Bold)
  $lblOk.ForeColor = [System.Drawing.Color]::FromArgb(22, 163, 74)
  $lblOk.TextAlign = 'MiddleCenter'
  $lblOk.Location = New-Object System.Drawing.Point(20, 68)
  $lblOk.Size = New-Object System.Drawing.Size(346, 32)
  $form.Controls.Add($lblOk)

  $lblShop = New-Object System.Windows.Forms.Label
  $lblShop.Text = "Shop: $shopName"
  $lblShop.Font = New-Object System.Drawing.Font('Segoe UI', 10, [System.Drawing.FontStyle]::Bold)
  $lblShop.ForeColor = [System.Drawing.Color]::FromArgb(51, 65, 85)
  $lblShop.TextAlign = 'MiddleCenter'
  $lblShop.Location = New-Object System.Drawing.Point(20, 108)
  $lblShop.Size = New-Object System.Drawing.Size(346, 24)
  $form.Controls.Add($lblShop)

  $lblInfo = New-Object System.Windows.Forms.Label
  $lblInfo.Text = "Enable your printers on the Devices page in NextStudio. This agent will stay running quietly in your Windows System Tray."
  $lblInfo.Font = New-Object System.Drawing.Font('Segoe UI', 9)
  $lblInfo.ForeColor = [System.Drawing.Color]::FromArgb(100, 116, 139)
  $lblInfo.TextAlign = 'MiddleCenter'
  $lblInfo.Location = New-Object System.Drawing.Point(28, 136)
  $lblInfo.Size = New-Object System.Drawing.Size(330, 48)
  $form.Controls.Add($lblInfo)

  $btnDash = New-Object System.Windows.Forms.Button
  $btnDash.Text = 'Open Dashboard'
  $btnDash.BackColor = [System.Drawing.Color]::FromArgb(37, 99, 235)
  $btnDash.ForeColor = [System.Drawing.Color]::White
  $btnDash.FlatStyle = 'Flat'
  $btnDash.Location = New-Object System.Drawing.Point(24, 198)
  $btnDash.Size = New-Object System.Drawing.Size(170, 36)
  $btnDash.Add_Click({ Start-Process $dashboardUrl })
  $form.Controls.Add($btnDash)

  $btnHide = New-Object System.Windows.Forms.Button
  $btnHide.Text = 'Run in Tray'
  $btnHide.Location = New-Object System.Drawing.Point(206, 198)
  $btnHide.Size = New-Object System.Drawing.Size(160, 36)
  $btnHide.Add_Click({ $form.Close() })
  $form.Controls.Add($btnHide)

  [void]$form.ShowDialog()
}

function Send-ImageToPrinter($filePath, $printerName, $copies) {
  for ($c = 0; $c -lt [Math]::Max(1, $copies); $c++) {
    $img = [System.Drawing.Image]::FromFile($filePath)
    $doc = New-Object System.Drawing.Printing.PrintDocument
    $doc.PrinterSettings.PrinterName = $printerName
    $doc.add_PrintPage({
      param($sender, $e)
      $bounds = $e.MarginBounds
      $ratio = [Math]::Min($bounds.Width / $img.Width, $bounds.Height / $img.Height)
      $w = [int]($img.Width * $ratio)
      $h = [int]($img.Height * $ratio)
      $x = [int]($bounds.Left + ($bounds.Width - $w) / 2)
      $y = [int]($bounds.Top + ($bounds.Height - $h) / 2)
      $e.Graphics.DrawImage($img, $x, $y, $w, $h)
      $e.HasMorePages = $false
    })
    $doc.Print()
    $img.Dispose()
  }
}

function Send-FileToPrinter($filePath, $mimeType, $printerName, $copies) {
  $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
  if ($mimeType -like 'image/*' -or $ext -in @('.png', '.jpg', '.jpeg', '.webp', '.bmp')) {
    Send-ImageToPrinter -filePath $filePath -printerName $printerName -copies $copies
    return
  }

  $sumatraPaths = @(
    "$env:LOCALAPPDATA\\SumatraPDF\\SumatraPDF.exe",
    "$env:ProgramFiles\\SumatraPDF\\SumatraPDF.exe",
    "\${env:ProgramFiles(x86)}\\SumatraPDF\\SumatraPDF.exe"
  )
  $sumatra = $sumatraPaths | Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($sumatra) {
    for ($c = 0; $c -lt [Math]::Max(1, $copies); $c++) {
      Start-Process -FilePath $sumatra -ArgumentList "-print-to \`"$printerName\`" -silent \`"$filePath\`"" -Wait -WindowStyle Hidden
    }
    return
  }

  for ($c = 0; $c -lt [Math]::Max(1, $copies); $c++) {
    Start-Process -FilePath $filePath -Verb PrintTo -ArgumentList "\`"$printerName\`"" -WindowStyle Hidden
    Start-Sleep -Seconds 2
  }
}

$cfg = Load-AgentConfig
if (-not $cfg.deviceId -or -not $cfg.deviceToken) {
  $paired = $false
  if ($cfg.pairingCode -and $cfg.serverUrl) {
    try {
      $body = @{
        code = $cfg.pairingCode
        deviceName = $env:COMPUTERNAME
        platform = 'Windows'
        agentVersion = '${MUDRON_AGENT_VERSION}'
        printers = (Get-InstalledPrinters)
      } | ConvertTo-Json -Depth 6
      $resp = Invoke-RestMethod -Uri "$($cfg.serverUrl.TrimEnd('/'))/api/mudron/agent/pair" -Method Post -ContentType 'application/json' -Body $body
      $cfg.deviceId = $resp.deviceId
      $cfg.deviceToken = $resp.deviceToken
      $cfg.shopName = $resp.shopName
      $cfg.pairingCode = ''
      Save-AgentConfig $cfg
      $paired = $true
    } catch {}
  }

  if (-not $paired) {
    $prompt = Show-PairingPrompt -defaultUrl $cfg.serverUrl -defaultCode $cfg.pairingCode
    if (-not $prompt -or -not $prompt.code) { exit }
    try {
      $body = @{
        code = $prompt.code
        deviceName = $env:COMPUTERNAME
        platform = 'Windows'
        agentVersion = '${MUDRON_AGENT_VERSION}'
        printers = (Get-InstalledPrinters)
      } | ConvertTo-Json -Depth 6
      $resp = Invoke-RestMethod -Uri "$($prompt.serverUrl)/api/mudron/agent/pair" -Method Post -ContentType 'application/json' -Body $body
      $cfg.serverUrl = $prompt.serverUrl
      $cfg.deviceId = $resp.deviceId
      $cfg.deviceToken = $resp.deviceToken
      $cfg.shopName = $resp.shopName
      $cfg.pairingCode = ''
      Save-AgentConfig $cfg
    } catch {
      [System.Windows.Forms.MessageBox]::Show("Pairing failed. Check server URL and 6-digit code.\`n$_", 'Mudron Agent', 'OK', 'Error') | Out-Null
      exit
    }
  }
}

Show-ConnectedDialog -shopName $cfg.shopName -dashboardUrl "$($cfg.serverUrl)/?mode=mudron"

$tray = New-Object System.Windows.Forms.NotifyIcon
$tray.Icon = [System.Drawing.SystemIcons]::Application
$tray.Text = "Mudron Agent - $($cfg.shopName)"
$tray.Visible = $true

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$itemDash = $menu.Items.Add('Open Mudron Dashboard')
$itemDash.Add_Click({ Start-Process "$($cfg.serverUrl)/?mode=mudron" })
$itemExit = $menu.Items.Add('Exit Agent')
$script:running = $true
$itemExit.Add_Click({
  $script:running = $false
  $tray.Visible = $false
  $tray.Dispose()
  [System.Windows.Forms.Application]::Exit()
})
$tray.ContextMenuStrip = $menu
$tray.ShowBalloonTip(3000, 'Mudron Print Agent Active', "Listening for print orders for $($cfg.shopName)...", 'Info')

$headers = @{ 'x-device-id' = $cfg.deviceId; 'x-device-token' = $cfg.deviceToken }
$lastHeartbeat = [DateTime]::MinValue

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 3000
$timer.Add_Tick({
  if (-not $script:running) { return }
  $now = Get-Date
  if (($now - $lastHeartbeat).TotalSeconds -ge 6) {
    $script:lastHeartbeat = $now
    try {
      $hb = @{
        deviceId = $cfg.deviceId
        agentVersion = '${MUDRON_AGENT_VERSION}'
        printers = (Get-InstalledPrinters)
      } | ConvertTo-Json -Depth 6
      Invoke-RestMethod -Uri "$($cfg.serverUrl)/api/mudron/agent/heartbeat" -Method Post -Headers $headers -ContentType 'application/json' -Body $hb | Out-Null
    } catch {}
  }

  try {
    $jobsResp = Invoke-RestMethod -Uri "$($cfg.serverUrl)/api/mudron/agent/jobs" -Method Get -Headers $headers
    foreach ($job in $jobsResp.jobs) {
      $ext = [System.IO.Path]::GetExtension($job.fileName)
      if (-not $ext) { $ext = '.pdf' }
      $localPath = Join-Path $TempDir "$($job.id)$ext"
      try {
        Invoke-WebRequest -Uri "$($cfg.serverUrl)/api/mudron/agent/jobs/$($job.id)/file" -Headers $headers -OutFile $localPath -UseBasicParsing
        $targetPrinter = $job.assignedPrinterName
        if (-not $targetPrinter) {
          $first = Get-InstalledPrinters | Select-Object -First 1
          $targetPrinter = $first.name
        }
        if ($targetPrinter) {
          Send-FileToPrinter -filePath $localPath -mimeType $job.mimeType -printerName $targetPrinter -copies $job.copies
        }
        Invoke-RestMethod -Uri "$($cfg.serverUrl)/api/mudron/agent/jobs/$($job.id)/complete" -Method Post -Headers $headers -ContentType 'application/json' -Body (@{ ok = $true; printerName = $targetPrinter } | ConvertTo-Json) | Out-Null
        $tray.ShowBalloonTip(2500, "Printed Token #$($job.tokenNumber)", "$($job.fileName) -> $targetPrinter", 'Info')
      } catch {
        Invoke-RestMethod -Uri "$($cfg.serverUrl)/api/mudron/agent/jobs/$($job.id)/complete" -Method Post -Headers $headers -ContentType 'application/json' -Body (@{ ok = $false; error = "$_" } | ConvertTo-Json) | Out-Null
      } finally {
        if (Test-Path $localPath) { Remove-Item $localPath -Force -ErrorAction SilentlyContinue }
      }
    }
  } catch {}
})
$timer.Start()

[System.Windows.Forms.Application]::Run()
`;
}

export function buildSetupGuideBn(serverUrl: string): string {
  return `====================================================================
NextStudio মুদ্রণ (Mudron) প্রিন্ট এজেন্ট ${MUDRON_AGENT_VERSION} - সেটআপ গাইড
====================================================================

আপনার সার্ভার ঠিকানা: ${serverUrl}

ধাপ ১: কম্পিউটারে এজেন্ট ফাইল এক্সট্র্যাক্ট করুন
- এই ZIP ফাইলটি আপনার ডেস্কটপে বা C:\\NextStudioMudron ফোল্ডারে Extract করুন।

ধাপ ২: ৬ সংখ্যার পেয়ারিং কোড নিন
- NextStudio-এর "মুদ্রণ" -> "ডিভাইস" পেজে যান।
- "+ কম্পিউটার যুক্ত করুন" বাটনে ক্লিক করে ৬ সংখ্যার পেয়ারিং কোড কপি করুন।

ধাপ ৩: এজেন্ট চালু করুন (টাস্কবার ট্রে-তে চলবে)
- Start-Mudron-Agent.bat ফাইলে ডাবল-ক্লিক করুন।
- Server URL আগে থেকেই বসানো থাকবে। ৬ সংখ্যার কোড দিয়ে "Connect Agent" চাপুন।
- যুক্ত হলে "Connected!" পপআপ আসবে এবং আপনার Canon G2010 series সহ
  উইন্ডোজে ইনস্টল থাকা সব প্রিন্টার নিজে থেকেই ডিভাইস পেজে চলে আসবে!

ধাপ ৪: উইন্ডোজ চালুর সাথে সাথে অটো-স্টার্ট (ঐচ্ছিক)
- Install-AutoStart.bat ফাইলে ডাবল-ক্লিক করলে প্রতিবার কম্পিউটার অন করলে
  এজেন্টটি নিজে থেকেই টাস্কবারের কোণে (System Tray) চালু থাকবে।

Canon G2010 series / যেকোনো প্রিন্টার টিপস:
- Canon G2010 USB দিয়ে যুক্ত করে Windows Printers & Scanners এ "Ready" রাখুন।
- সাইলেন্ট PDF প্রিন্টিংয়ের জন্য SumatraPDF (ফ্রি, ~7MB) ইনস্টল করে নিলে
  কোনো PDF পপআপ ছাড়াই সাথে সাথে প্রিন্ট হয়ে যাবে।
- প্রিন্ট শেষ হওয়ার পর গ্রাহকের ফাইল স্বয়ংক্রিয়ভাবে কম্পিউটার ও সার্ভার থেকে মুছে যায়।

(ঐচ্ছিক) নিজের নামে .EXE ফাইল বানাতে চাইলে Windows PowerShell (Admin) এ চালান:
  Install-Module ps2exe -Scope CurrentUser
  Invoke-ps2exe -inputFile .\\NextStudio-Mudron-Agent.ps1 -outputFile .\\NextStudioMudronAgent.exe -noConsole
`;
}
