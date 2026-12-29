export const MUDRON_AGENT_VERSION = 'v1.4.0';

export function buildMudronAgentStartBat(): string {
  return `@echo off\r\ntitle NextStudio Mudron Print Agent\r\npowershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0NextStudio-Mudron-Agent.ps1"\r\n`;
}

export function buildMudronAgentAutoStartBat(): string {
  return `@echo off\r\nset "TARGET=%LOCALAPPDATA%\\NextStudioMudronAgent\\NextStudio-Mudron-Agent.ps1"\r\nif not exist "%TARGET%" set "TARGET=%~dp0NextStudio-Mudron-Agent.ps1"\r\nset "SHORTCUT=%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\NextStudioMudronAgent.lnk"\r\npowershell -NoProfile -Command "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut('%SHORTCUT%'); $s.TargetPath = 'powershell.exe'; $s.Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \\"%TARGET%\\"'; $s.WindowStyle = 7; $s.Save()"\r\necho Auto-start shortcut added! Agent will launch automatically with Windows.\r\npause\r\n`;
}

export function buildWindowsPowerShellAgentScript(defaultServerUrl = 'https://nextstudio-alpha.vercel.app'): string {
  return `<#
.SYNOPSIS
  NextStudio Mudron Print Agent ${MUDRON_AGENT_VERSION}
  Connects with a 6-digit pairing code, installs itself permanently into
  %LOCALAPPDATA%\\NextStudioMudronAgent, registers Windows Auto-Start automatically,
  detects Canon G2010 series and all Windows printers, prints silently, and deletes temp files.
#>

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$ErrorActionPreference = 'SilentlyContinue'
$DefaultServerUrl = '${defaultServerUrl}'
$InstallDir = Join-Path $env:LOCALAPPDATA 'NextStudioMudronAgent'
if (-not (Test-Path $InstallDir)) { New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null }

$ScriptPath = $MyInvocation.MyCommand.Path
$ScriptDir = if ($ScriptPath) { Split-Path -Parent $ScriptPath } else { (Get-Location).Path }
$LocalConfigPath = Join-Path $ScriptDir 'agent-config.json'
$InstallConfigPath = Join-Path $InstallDir 'agent-config.json'
$InstalledPs1Path = Join-Path $InstallDir 'NextStudio-Mudron-Agent.ps1'
$InstalledBatPath = Join-Path $InstallDir 'Start-Mudron-Agent.bat'
$TempDir = Join-Path $env:TEMP 'NextStudioMudronJobs'
if (-not (Test-Path $TempDir)) { New-Item -ItemType Directory -Path $TempDir -Force | Out-Null }

function Load-AgentConfig {
  foreach ($p in @($InstallConfigPath, $LocalConfigPath)) {
    if (Test-Path $p) {
      try {
        $c = Get-Content $p -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($c) {
          if (-not $c.serverUrl) { $c.serverUrl = $DefaultServerUrl }
          return $c
        }
      } catch {}
    }
  }
  return [PSCustomObject]@{
    serverUrl = $DefaultServerUrl
    pairingCode = ''
    deviceId = ''
    deviceToken = ''
    shopName = ''
    agentVersion = '${MUDRON_AGENT_VERSION}'
  }
}

function Save-AgentConfig($cfg) {
  $json = $cfg | ConvertTo-Json -Depth 6
  Set-Content -Path $InstallConfigPath -Value $json -Encoding UTF8 -Force
  if ($LocalConfigPath -ne $InstallConfigPath -and (Test-Path $ScriptDir)) {
    try { Set-Content -Path $LocalConfigPath -Value $json -Encoding UTF8 -Force } catch {}
  }
}

function Register-AutoStart {
  try {
    if ($ScriptPath -and ($ScriptPath -ne $InstalledPs1Path) -and (Test-Path $ScriptPath)) {
      Copy-Item -Path $ScriptPath -Destination $InstalledPs1Path -Force
    }
    $bat = "@echo off\`r\`npowershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \`"$InstalledPs1Path\`"\`r\`n"
    Set-Content -Path $InstalledBatPath -Value $bat -Encoding ASCII -Force

    $startupDir = [Environment]::GetFolderPath('Startup')
    $lnkPath = Join-Path $startupDir 'NextStudioMudronAgent.lnk'
    $ws = New-Object -ComObject WScript.Shell
    $sc = $ws.CreateShortcut($lnkPath)
    $sc.TargetPath = 'powershell.exe'
    $sc.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \`"$InstalledPs1Path\`""
    $sc.WorkingDirectory = $InstallDir
    $sc.WindowStyle = 7
    $sc.Description = 'NextStudio Mudron Print Agent'
    $sc.Save()

    $runKey = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
    $cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \`"$InstalledPs1Path\`""
    Set-ItemProperty -Path $runKey -Name 'NextStudioMudronAgent' -Value $cmd -Force
    return $true
  } catch {
    return $false
  }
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
  $form.Size = New-Object System.Drawing.Size(430, 305)
  $form.StartPosition = 'CenterScreen'
  $form.FormBorderStyle = 'FixedDialog'
  $form.MaximizeBox = $false
  $form.TopMost = $true
  $form.BackColor = [System.Drawing.Color]::White

  $lblTitle = New-Object System.Windows.Forms.Label
  $lblTitle.Text = 'Connect Computer to NextStudio Mudron'
  $lblTitle.Font = New-Object System.Drawing.Font('Segoe UI', 12, [System.Drawing.FontStyle]::Bold)
  $lblTitle.ForeColor = [System.Drawing.Color]::FromArgb(29, 78, 216)
  $lblTitle.Location = New-Object System.Drawing.Point(20, 18)
  $lblTitle.Size = New-Object System.Drawing.Size(380, 26)
  $form.Controls.Add($lblTitle)

  $lblUrl = New-Object System.Windows.Forms.Label
  $lblUrl.Text = 'Server URL:'
  $lblUrl.Location = New-Object System.Drawing.Point(20, 56)
  $lblUrl.Size = New-Object System.Drawing.Size(380, 20)
  $form.Controls.Add($lblUrl)

  $txtUrl = New-Object System.Windows.Forms.TextBox
  $txtUrl.Text = $defaultUrl
  $txtUrl.Location = New-Object System.Drawing.Point(20, 78)
  $txtUrl.Size = New-Object System.Drawing.Size(375, 25)
  $form.Controls.Add($txtUrl)

  $lblCode = New-Object System.Windows.Forms.Label
  $lblCode.Text = '6-Digit Pairing Code (from Devices -> + Connect Computer):'
  $lblCode.Location = New-Object System.Drawing.Point(20, 118)
  $lblCode.Size = New-Object System.Drawing.Size(380, 20)
  $form.Controls.Add($lblCode)

  $txtCode = New-Object System.Windows.Forms.TextBox
  $txtCode.Text = $defaultCode
  $txtCode.MaxLength = 6
  $txtCode.Font = New-Object System.Drawing.Font('Consolas', 15, [System.Drawing.FontStyle]::Bold)
  $txtCode.Location = New-Object System.Drawing.Point(20, 140)
  $txtCode.Size = New-Object System.Drawing.Size(375, 34)
  $form.Controls.Add($txtCode)

  $lblAuto = New-Object System.Windows.Forms.Label
  $lblAuto.Text = 'Auto-start with Windows background tray will be enabled automatically.'
  $lblAuto.Font = New-Object System.Drawing.Font('Segoe UI', 8.2)
  $lblAuto.ForeColor = [System.Drawing.Color]::FromArgb(22, 163, 74)
  $lblAuto.Location = New-Object System.Drawing.Point(20, 182)
  $lblAuto.Size = New-Object System.Drawing.Size(380, 18)
  $form.Controls.Add($lblAuto)

  $btnOk = New-Object System.Windows.Forms.Button
  $btnOk.Text = 'Connect Agent'
  $btnOk.BackColor = [System.Drawing.Color]::FromArgb(37, 99, 235)
  $btnOk.ForeColor = [System.Drawing.Color]::White
  $btnOk.FlatStyle = 'Flat'
  $btnOk.Location = New-Object System.Drawing.Point(20, 210)
  $btnOk.Size = New-Object System.Drawing.Size(215, 38)
  $btnOk.DialogResult = [System.Windows.Forms.DialogResult]::OK
  $form.Controls.Add($btnOk)

  $btnCancel = New-Object System.Windows.Forms.Button
  $btnCancel.Text = 'Cancel'
  $btnCancel.Location = New-Object System.Drawing.Point(248, 210)
  $btnCancel.Size = New-Object System.Drawing.Size(147, 38)
  $btnCancel.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
  $form.Controls.Add($btnCancel)

  $form.AcceptButton = $btnOk
  if ($form.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
    return @{ serverUrl = $txtUrl.Text.Trim().TrimEnd('/'); code = ($txtCode.Text -replace '[^0-9]', '') }
  }
  return $null
}

function Show-ConnectedDialog($shopName, $dashboardUrl) {
  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'Mudron Print Agent'
  $form.Size = New-Object System.Drawing.Size(410, 300)
  $form.StartPosition = 'CenterScreen'
  $form.FormBorderStyle = 'FixedDialog'
  $form.MaximizeBox = $false
  $form.BackColor = [System.Drawing.Color]::White

  $header = New-Object System.Windows.Forms.Panel
  $header.Size = New-Object System.Drawing.Size(410, 46)
  $header.BackColor = [System.Drawing.Color]::FromArgb(240, 246, 255)
  $form.Controls.Add($header)

  $lblBrand = New-Object System.Windows.Forms.Label
  $lblBrand.Text = 'Mudron Print Agent  ${MUDRON_AGENT_VERSION}'
  $lblBrand.Font = New-Object System.Drawing.Font('Segoe UI', 10.5, [System.Drawing.FontStyle]::Bold)
  $lblBrand.ForeColor = [System.Drawing.Color]::FromArgb(15, 23, 42)
  $lblBrand.Location = New-Object System.Drawing.Point(16, 12)
  $lblBrand.Size = New-Object System.Drawing.Size(340, 22)
  $header.Controls.Add($lblBrand)

  $lblOk = New-Object System.Windows.Forms.Label
  $lblOk.Text = 'Connected!'
  $lblOk.Font = New-Object System.Drawing.Font('Segoe UI', 16, [System.Drawing.FontStyle]::Bold)
  $lblOk.ForeColor = [System.Drawing.Color]::FromArgb(22, 163, 74)
  $lblOk.TextAlign = 'MiddleCenter'
  $lblOk.Location = New-Object System.Drawing.Point(20, 62)
  $lblOk.Size = New-Object System.Drawing.Size(356, 32)
  $form.Controls.Add($lblOk)

  $lblShop = New-Object System.Windows.Forms.Label
  $lblShop.Text = "Shop: $shopName"
  $lblShop.Font = New-Object System.Drawing.Font('Segoe UI', 10, [System.Drawing.FontStyle]::Bold)
  $lblShop.ForeColor = [System.Drawing.Color]::FromArgb(51, 65, 85)
  $lblShop.TextAlign = 'MiddleCenter'
  $lblShop.Location = New-Object System.Drawing.Point(20, 98)
  $lblShop.Size = New-Object System.Drawing.Size(356, 24)
  $form.Controls.Add($lblShop)

  $lblInfo = New-Object System.Windows.Forms.Label
  $lblInfo.Text = "Auto-start is enabled! This PC will reconnect silently in the taskbar tray every time Windows starts."
  $lblInfo.Font = New-Object System.Drawing.Font('Segoe UI', 9)
  $lblInfo.ForeColor = [System.Drawing.Color]::FromArgb(100, 116, 139)
  $lblInfo.TextAlign = 'MiddleCenter'
  $lblInfo.Location = New-Object System.Drawing.Point(28, 128)
  $lblInfo.Size = New-Object System.Drawing.Size(340, 48)
  $form.Controls.Add($lblInfo)

  $btnDash = New-Object System.Windows.Forms.Button
  $btnDash.Text = 'Open Dashboard'
  $btnDash.BackColor = [System.Drawing.Color]::FromArgb(37, 99, 235)
  $btnDash.ForeColor = [System.Drawing.Color]::White
  $btnDash.FlatStyle = 'Flat'
  $btnDash.Location = New-Object System.Drawing.Point(24, 198)
  $btnDash.Size = New-Object System.Drawing.Size(174, 38)
  $btnDash.Add_Click({ Start-Process $dashboardUrl })
  $form.Controls.Add($btnDash)

  $btnHide = New-Object System.Windows.Forms.Button
  $btnHide.Text = 'Run in Tray'
  $btnHide.Location = New-Object System.Drawing.Point(210, 198)
  $btnHide.Size = New-Object System.Drawing.Size(166, 38)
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

$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, 'Global\\NextStudioMudronAgentMutex', [ref]$createdNew)
if (-not $createdNew) { exit }

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$cfg = Load-AgentConfig
$justPaired = $false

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
      Register-AutoStart | Out-Null
      $paired = $true
      $justPaired = $true
    } catch {}
  }

  while (-not $paired) {
    $prompt = Show-PairingPrompt -defaultUrl $cfg.serverUrl -defaultCode $cfg.pairingCode
    if (-not $prompt -or -not $prompt.code) {
      $mutex.ReleaseMutex()
      exit
    }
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
      Register-AutoStart | Out-Null
      $paired = $true
      $justPaired = $true
    } catch {
      $errMsg = $_.Exception.Message
      try {
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $errBody = $reader.ReadToEnd()
        if ($errBody) { $errMsg = $errBody }
      } catch {}
      [System.Windows.Forms.MessageBox]::Show("Pairing failed:\`n$errMsg", 'Mudron Agent', 'OK', 'Error') | Out-Null
    }
  }
} else {
  Register-AutoStart | Out-Null
}

if ($justPaired) {
  Show-ConnectedDialog -shopName $cfg.shopName -dashboardUrl "$($cfg.serverUrl.TrimEnd('/'))/?mode=mudron"
}

$tray = New-Object System.Windows.Forms.NotifyIcon
$tray.Icon = [System.Drawing.SystemIcons]::Application
$tray.Text = "Mudron Agent - $($cfg.shopName)"
$tray.Visible = $true

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$itemDash = $menu.Items.Add('Open Mudron Dashboard')
$itemDash.Add_Click({ Start-Process "$($cfg.serverUrl.TrimEnd('/'))/?mode=mudron" })
$itemAuto = $menu.Items.Add('Repair Auto-Start')
$itemAuto.Add_Click({
  $ok = Register-AutoStart
  $tray.ShowBalloonTip(2000, 'Mudron Auto-Start', $(if ($ok) { 'Windows startup enabled!' } else { 'Failed to update startup.' }), 'Info')
})
$itemReset = $menu.Items.Add('Unpair / New Code')
$itemReset.Add_Click({
  $cfg.deviceId = ''
  $cfg.deviceToken = ''
  $cfg.pairingCode = ''
  Save-AgentConfig $cfg
  $tray.ShowBalloonTip(2500, 'Mudron Agent Reset', 'Restart agent to enter a new 6-digit pairing code.', 'Info')
})
$itemExit = $menu.Items.Add('Exit Agent')
$script:running = $true
$itemExit.Add_Click({
  $script:running = $false
  $tray.Visible = $false
  $tray.Dispose()
  $mutex.ReleaseMutex()
  [System.Windows.Forms.Application]::Exit()
})
$tray.ContextMenuStrip = $menu
if ($justPaired) {
  $tray.ShowBalloonTip(3000, 'Mudron Print Agent Active', "Listening silently for $($cfg.shopName)...", 'Info')
}

$headers = @{ 'x-device-id' = $cfg.deviceId; 'x-device-token' = $cfg.deviceToken }
$script:lastHeartbeat = [DateTime]::MinValue

function Send-HeartbeatNow {
  try {
    $hb = @{
      deviceId = $cfg.deviceId
      agentVersion = '${MUDRON_AGENT_VERSION}'
      printers = (Get-InstalledPrinters)
    } | ConvertTo-Json -Depth 6
    Invoke-RestMethod -Uri "$($cfg.serverUrl.TrimEnd('/'))/api/mudron/agent/heartbeat" -Method Post -Headers $headers -ContentType 'application/json' -Body $hb | Out-Null
  } catch {}
}

Send-HeartbeatNow

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 3000
$timer.Add_Tick({
  if (-not $script:running) { return }
  $now = Get-Date
  if (($now - $script:lastHeartbeat).TotalSeconds -ge 8) {
    $script:lastHeartbeat = $now
    Send-HeartbeatNow
  }

  try {
    $jobsResp = Invoke-RestMethod -Uri "$($cfg.serverUrl.TrimEnd('/'))/api/mudron/agent/jobs" -Method Get -Headers $headers
    foreach ($job in $jobsResp.jobs) {
      $ext = [System.IO.Path]::GetExtension($job.fileName)
      if (-not $ext) { $ext = '.pdf' }
      $localPath = Join-Path $TempDir "$($job.id)$ext"
      try {
        Invoke-WebRequest -Uri "$($cfg.serverUrl.TrimEnd('/'))/api/mudron/agent/jobs/$($job.id)/file" -Headers $headers -OutFile $localPath -UseBasicParsing
        $targetPrinter = $job.assignedPrinterName
        if (-not $targetPrinter) {
          $first = Get-InstalledPrinters | Select-Object -First 1
          $targetPrinter = $first.name
        }
        if ($targetPrinter) {
          Send-FileToPrinter -filePath $localPath -mimeType $job.mimeType -printerName $targetPrinter -copies $job.copies
        }
        Invoke-RestMethod -Uri "$($cfg.serverUrl.TrimEnd('/'))/api/mudron/agent/jobs/$($job.id)/complete" -Method Post -Headers $headers -ContentType 'application/json' -Body (@{ ok = $true; printerName = $targetPrinter } | ConvertTo-Json) | Out-Null
        $tray.ShowBalloonTip(2500, "Printed Token #$($job.tokenNumber)", "$($job.fileName) -> $targetPrinter", 'Info')
      } catch {
        Invoke-RestMethod -Uri "$($cfg.serverUrl.TrimEnd('/'))/api/mudron/agent/jobs/$($job.id)/complete" -Method Post -Headers $headers -ContentType 'application/json' -Body (@{ ok = $false; error = "$_" } | ConvertTo-Json) | Out-Null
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

১) এই ZIP ফাইলটি Extract করুন।
২) NextStudio -> মুদ্রণ -> ডিভাইস -> "+ Connect Computer" ক্লিক করে ৬ সংখ্যার কোড কপি করুন।
৩) Start-Mudron-Agent.bat চালু করে কোডটি পেস্ট করে "Connect Agent" চাপুন।
৪) যুক্ত হওয়ার সাথে সাথেই এটি নিজে থেকেই %LOCALAPPDATA%\\NextStudioMudronAgent এ ইনস্টল হয়ে
   Windows Startup-এ অটো-স্টার্ট সেট করে নেবে।
৫) এরপর কম্পিউটার অন করলেই এজেন্টটি নিজে থেকেই ব্যাকগ্রাউন্ড টাস্কবার ট্রে-তে চালু থাকবে এবং
   আপনার Canon G2010 series সহ সব প্রিন্টারে অটো প্রিন্ট করবে!
`;
}
