using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Printing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Mudron Print Agent")]
[assembly: AssemblyDescription("NextStudio Mudron Background Print Agent")]
[assembly: AssemblyCompany("NextStudio")]
[assembly: AssemblyProduct("Mudron Print Agent")]
[assembly: AssemblyVersion("2.3.0.0")]
[assembly: AssemblyFileVersion("2.3.0.0")]

namespace NextStudioMudronAgent
{
    public class AgentConfig
    {
        public string serverUrl;
        public string pairingCode;
        public string deviceId;
        public string deviceToken;
        public string shopName;
        public string agentVersion;
        public bool autoPrintPaused;

        public AgentConfig()
        {
            serverUrl = "https://nextstudio-alpha.vercel.app";
            pairingCode = "";
            deviceId = "";
            deviceToken = "";
            shopName = "Mudron Shop";
            agentVersion = "2.3";
            autoPrintPaused = false;
        }
    }

    public class PrinterEntry
    {
        public string id;
        public string name;
        public string status;
        public string type;
        public string[] paperSizes;
        public string[] duplexSizes;
        public bool isDefault;
    }

    internal static class WinSpool
    {
        [DllImport("winspool.drv", CharSet = CharSet.Auto, SetLastError = true)]
        private static extern bool OpenPrinter(string pPrinterName, out IntPtr phPrinter, IntPtr pDefault);

        [DllImport("winspool.drv", SetLastError = true)]
        private static extern bool ClosePrinter(IntPtr hPrinter);

        [DllImport("winspool.drv", CharSet = CharSet.Auto, SetLastError = true)]
        private static extern bool GetPrinter(IntPtr hPrinter, int Level, IntPtr pPrinter, int cbBuf, out int pcbNeeded);

        [DllImport("setupapi.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern IntPtr SetupDiGetClassDevs(ref Guid classGuid, IntPtr enumerator, IntPtr hwndParent, uint flags);

        [DllImport("setupapi.dll", SetLastError = true)]
        private static extern bool SetupDiEnumDeviceInterfaces(
            IntPtr deviceInfoSet,
            IntPtr deviceInfoData,
            ref Guid interfaceClassGuid,
            uint memberIndex,
            ref SP_DEVICE_INTERFACE_DATA deviceInterfaceData
        );

        [DllImport("setupapi.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern bool SetupDiGetDeviceInterfaceDetail(
            IntPtr deviceInfoSet,
            ref SP_DEVICE_INTERFACE_DATA deviceInterfaceData,
            IntPtr deviceInterfaceDetailData,
            uint deviceInterfaceDetailDataSize,
            out uint requiredSize,
            IntPtr deviceInfoData
        );

        [DllImport("setupapi.dll", SetLastError = true)]
        private static extern bool SetupDiDestroyDeviceInfoList(IntPtr deviceInfoSet);

        [StructLayout(LayoutKind.Sequential)]
        private struct SP_DEVICE_INTERFACE_DATA
        {
            public int cbSize;
            public Guid InterfaceClassGuid;
            public int Flags;
            public IntPtr Reserved;
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
        private struct PRINTER_INFO_2
        {
            public string pServerName;
            public string pPrinterName;
            public string pShareName;
            public string pPortName;
            public string pDriverName;
            public string pComment;
            public string pLocation;
            public IntPtr pDevMode;
            public string pSepFile;
            public string pPrintProcessor;
            public string pDatatype;
            public string pParameters;
            public IntPtr pSecurityDescriptor;
            public uint Attributes;
            public uint Priority;
            public uint DefaultPriority;
            public uint StartTime;
            public uint UntilTime;
            public uint Status;
            public uint cJobs;
            public uint AveragePPM;
        }

        private const uint DIGCF_PRESENT = 0x02;
        private const uint DIGCF_DEVICEINTERFACE = 0x10;
        private const uint PRINTER_ATTRIBUTE_WORK_OFFLINE = 0x00000400;
        private static readonly Guid GUID_DEVINTERFACE_USBPRINT = new Guid("28d78fad-5a12-11d1-ae5b-0000f803a8c2");
        private static readonly IntPtr INVALID_HANDLE_VALUE = new IntPtr(-1);

        private static readonly object usbCacheLock = new object();
        private static DateTime usbCacheAt = DateTime.MinValue;
        private static List<string> usbCachePaths = null;

        private static List<string> GetPresentUsbPrintPaths()
        {
            lock (usbCacheLock)
            {
                if (usbCachePaths != null && (DateTime.UtcNow - usbCacheAt).TotalMilliseconds < 1200)
                {
                    return usbCachePaths;
                }
            }

            List<string> paths = new List<string>();
            IntPtr hSet = IntPtr.Zero;
            try
            {
                Guid guid = GUID_DEVINTERFACE_USBPRINT;
                hSet = SetupDiGetClassDevs(ref guid, IntPtr.Zero, IntPtr.Zero, DIGCF_PRESENT | DIGCF_DEVICEINTERFACE);
                if (hSet == IntPtr.Zero || hSet == INVALID_HANDLE_VALUE)
                {
                    return null;
                }

                uint idx = 0;
                while (idx < 64)
                {
                    SP_DEVICE_INTERFACE_DATA data = new SP_DEVICE_INTERFACE_DATA();
                    data.cbSize = Marshal.SizeOf(typeof(SP_DEVICE_INTERFACE_DATA));
                    if (!SetupDiEnumDeviceInterfaces(hSet, IntPtr.Zero, ref guid, idx, ref data))
                    {
                        break;
                    }
                    idx++;

                    uint required = 0;
                    SetupDiGetDeviceInterfaceDetail(hSet, ref data, IntPtr.Zero, 0, out required, IntPtr.Zero);
                    if (required == 0 || required > 8192) continue;

                    IntPtr detailBuf = Marshal.AllocHGlobal((int)required);
                    try
                    {
                        // SP_DEVICE_INTERFACE_DETAIL_DATA_W cbSize is 8 on 64-bit, 6 on 32-bit
                        Marshal.WriteInt32(detailBuf, IntPtr.Size == 8 ? 8 : 6);
                        if (SetupDiGetDeviceInterfaceDetail(hSet, ref data, detailBuf, required, out required, IntPtr.Zero))
                        {
                            IntPtr strPtr = new IntPtr(detailBuf.ToInt64() + 4);
                            string path = Marshal.PtrToStringUni(strPtr);
                            if (!string.IsNullOrEmpty(path))
                            {
                                paths.Add(path.ToLowerInvariant());
                            }
                        }
                    }
                    finally
                    {
                        Marshal.FreeHGlobal(detailBuf);
                    }
                }
            }
            catch
            {
                return null;
            }
            finally
            {
                if (hSet != IntPtr.Zero && hSet != INVALID_HANDLE_VALUE)
                {
                    SetupDiDestroyDeviceInfoList(hSet);
                }
            }

            lock (usbCacheLock)
            {
                usbCachePaths = paths;
                usbCacheAt = DateTime.UtcNow;
            }
            return paths;
        }

        private static string OnlyAlnumLower(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            StringBuilder sb = new StringBuilder(s.Length);
            foreach (char c in s.ToLowerInvariant())
            {
                if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')) sb.Append(c);
            }
            return sb.ToString();
        }

        private static bool IsUsbPrinterPresent(string printerName, string portName)
        {
            List<string> present = GetPresentUsbPrintPaths();
            if (present == null) return true; // API unavailable: fail open so printing never breaks
            if (present.Count == 0) return false; // Zero USB printers currently plugged in / powered ON

            string portClean = (portName ?? "").Trim().ToLowerInvariant();
            if (portClean.Length >= 4)
            {
                foreach (string p in present)
                {
                    if (p.Contains(portClean)) return true;
                }
            }

            string nameClean = OnlyAlnumLower(printerName);
            string[] rawTokens = (printerName ?? "").ToLowerInvariant().Split(new char[] { ' ', '-', '_', '/', '(', ')' }, StringSplitOptions.RemoveEmptyEntries);
            List<string> modelTokens = new List<string>();
            List<string> brandTokens = new List<string>();
            foreach (string t in rawTokens)
            {
                string tc = OnlyAlnumLower(t);
                if (tc.Length < 2) continue;
                if (tc == "series" || tc == "printer" || tc == "copy" || tc == "usb" || tc == "class" || tc == "driver" || tc == "v4" || tc == "ink" || tc == "tank") continue;
                bool hasDigit = false;
                foreach (char ch in tc) { if (ch >= '0' && ch <= '9') { hasDigit = true; break; } }
                if (hasDigit && tc.Length >= 3) modelTokens.Add(tc);
                else if (tc.Length >= 2) brandTokens.Add(tc);
            }

            foreach (string p in present)
            {
                string pc = OnlyAlnumLower(p);
                if (modelTokens.Count > 0)
                {
                    foreach (string mt in modelTokens)
                    {
                        if (pc.Contains(mt)) return true;
                    }
                }
                else if (brandTokens.Count > 0)
                {
                    foreach (string bt in brandTokens)
                    {
                        if (pc.Contains(bt)) return true;
                    }
                }
                else if (!string.IsNullOrEmpty(nameClean) && pc.Contains(nameClean))
                {
                    return true;
                }
            }

            // Some drivers only expose VID/PID without model name when 1 USB printer is connected
            if (present.Count == 1 && !present[0].Contains("usbprint#"))
            {
                return true;
            }
            return false;
        }

        public static string GetPrinterStatusString(string printerName)
        {
            IntPtr hPrinter = IntPtr.Zero;
            IntPtr buffer2 = IntPtr.Zero;
            IntPtr buffer6 = IntPtr.Zero;
            string portName = "";
            try
            {
                if (!OpenPrinter(printerName, out hPrinter, IntPtr.Zero))
                {
                    return "offline";
                }

                // 1. Check PRINTER_INFO_2 (WorkOffline attribute + Status + PortName)
                int needed2 = 0;
                GetPrinter(hPrinter, 2, IntPtr.Zero, 0, out needed2);
                if (needed2 > 0)
                {
                    buffer2 = Marshal.AllocHGlobal(needed2);
                    if (GetPrinter(hPrinter, 2, buffer2, needed2, out needed2))
                    {
                        PRINTER_INFO_2 info2 = (PRINTER_INFO_2)Marshal.PtrToStructure(buffer2, typeof(PRINTER_INFO_2));
                        portName = info2.pPortName ?? "";
                        if ((info2.Attributes & PRINTER_ATTRIBUTE_WORK_OFFLINE) != 0)
                        {
                            return "offline";
                        }
                        uint s2 = info2.Status;
                        if ((s2 & 0x00000080u) != 0 || // OFFLINE
                            (s2 & 0x00000002u) != 0 || // ERROR
                            (s2 & 0x00001000u) != 0 || // NOT_AVAILABLE
                            (s2 & 0x00100000u) != 0)   // USER_INTERVENTION
                        {
                            return "offline";
                        }
                        if ((s2 & 0x00000400u) != 0 || // PRINTING
                            (s2 & 0x00004000u) != 0 || // PROCESSING
                            (s2 & 0x00000200u) != 0)   // BUSY
                        {
                            return "busy";
                        }
                    }
                }

                // 2. Check PRINTER_INFO_6 live spooler flags
                int needed6 = 0;
                GetPrinter(hPrinter, 6, IntPtr.Zero, 0, out needed6);
                if (needed6 > 0)
                {
                    buffer6 = Marshal.AllocHGlobal(needed6);
                    if (GetPrinter(hPrinter, 6, buffer6, needed6, out needed6))
                    {
                        int statusFlags = Marshal.ReadInt32(buffer6);
                        if ((statusFlags & 0x00000080) != 0 ||
                            (statusFlags & 0x00000002) != 0 ||
                            (statusFlags & 0x00001000) != 0 ||
                            (statusFlags & 0x00100000) != 0)
                        {
                            return "offline";
                        }
                        if ((statusFlags & 0x00000400) != 0 ||
                            (statusFlags & 0x00004000) != 0 ||
                            (statusFlags & 0x00000200) != 0)
                        {
                            return "busy";
                        }
                    }
                }

                // 3. Check real physical USB power/cable connection for USB printers
                if (!string.IsNullOrEmpty(portName) && portName.Trim().StartsWith("USB", StringComparison.OrdinalIgnoreCase))
                {
                    if (!IsUsbPrinterPresent(printerName, portName))
                    {
                        return "offline";
                    }
                }
            }
            catch
            {
            }
            finally
            {
                if (buffer6 != IntPtr.Zero) Marshal.FreeHGlobal(buffer6);
                if (buffer2 != IntPtr.Zero) Marshal.FreeHGlobal(buffer2);
                if (hPrinter != IntPtr.Zero) ClosePrinter(hPrinter);
            }
            return "ready";
        }
    }

    internal static class IconHelper
    {
        public static Bitmap DrawPrinterBitmap(int size, bool withDot, bool isOnline)
        {
            Bitmap bmp = new Bitmap(size, size, PixelFormat.Format32bppArgb);
            using (Graphics g = Graphics.FromImage(bmp))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.Clear(Color.Transparent);

                float s = size / 64f;

                // Soft shadow under printer
                using (SolidBrush shadow = new SolidBrush(Color.FromArgb(45, 15, 23, 42)))
                {
                    g.FillEllipse(shadow, 8 * s, 50 * s, 48 * s, 8 * s);
                }

                // Back paper sheet
                using (SolidBrush paperBack = new SolidBrush(Color.FromArgb(248, 250, 252)))
                using (Pen paperPen = new Pen(Color.FromArgb(148, 163, 184), Math.Max(1f, 1.5f * s)))
                {
                    RectangleF topPaper = new RectangleF(18 * s, 8 * s, 28 * s, 18 * s);
                    g.FillRectangle(paperBack, topPaper);
                    g.DrawRectangle(paperPen, topPaper.X, topPaper.Y, topPaper.Width, topPaper.Height);
                }

                // Printer body (dark slate / blue accent)
                using (LinearGradientBrush bodyBrush = new LinearGradientBrush(
                    new PointF(0, 20 * s),
                    new PointF(0, 48 * s),
                    Color.FromArgb(51, 65, 85),
                    Color.FromArgb(15, 23, 42)))
                using (Pen bodyBorder = new Pen(Color.FromArgb(15, 23, 42), Math.Max(1f, 1.5f * s)))
                {
                    GraphicsPath body = RoundedRect(new RectangleF(8 * s, 22 * s, 48 * s, 24 * s), 6 * s);
                    g.FillPath(bodyBrush, body);
                    g.DrawPath(bodyBorder, body);
                }

                // Blue top strip
                using (SolidBrush accent = new SolidBrush(Color.FromArgb(37, 99, 235)))
                {
                    GraphicsPath strip = RoundedRect(new RectangleF(12 * s, 24 * s, 40 * s, 6 * s), 3 * s);
                    g.FillPath(accent, strip);
                }

                // Status LED on printer
                using (SolidBrush led = new SolidBrush(isOnline ? Color.FromArgb(16, 185, 129) : Color.FromArgb(245, 158, 11)))
                {
                    g.FillEllipse(led, 46 * s, 32 * s, 4.5f * s, 4.5f * s);
                }

                // Paper output slot
                using (SolidBrush slot = new SolidBrush(Color.FromArgb(2, 6, 23)))
                {
                    g.FillRectangle(slot, 16 * s, 38 * s, 32 * s, 5 * s);
                }

                // Printed paper sheet coming out
                using (SolidBrush paperOut = new SolidBrush(Color.White))
                using (Pen outPen = new Pen(Color.FromArgb(100, 116, 139), Math.Max(1f, 1.4f * s)))
                using (SolidBrush lineBrush = new SolidBrush(Color.FromArgb(37, 99, 235)))
                {
                    RectangleF outRect = new RectangleF(19 * s, 40 * s, 26 * s, 16 * s);
                    g.FillRectangle(paperOut, outRect);
                    g.DrawRectangle(outPen, outRect.X, outRect.Y, outRect.Width, outRect.Height);
                    g.FillRectangle(lineBrush, 23 * s, 44 * s, 18 * s, 2.2f * s);
                    g.FillRectangle(new SolidBrush(Color.FromArgb(148, 163, 184)), 23 * s, 49 * s, 13 * s, 2f * s);
                    g.FillRectangle(new SolidBrush(Color.FromArgb(203, 213, 225)), 23 * s, 53 * s, 16 * s, 1.6f * s);
                }

                // Optional tray status dot
                if (withDot)
                {
                    float dotSize = 20 * s;
                    float dx = size - dotSize - 1 * s;
                    float dy = size - dotSize - 1 * s;
                    using (SolidBrush ring = new SolidBrush(Color.White))
                    {
                        g.FillEllipse(ring, dx - 2.5f * s, dy - 2.5f * s, dotSize + 5 * s, dotSize + 5 * s);
                    }
                    using (SolidBrush dot = new SolidBrush(isOnline ? Color.FromArgb(16, 185, 129) : Color.FromArgb(245, 158, 11)))
                    {
                        g.FillEllipse(dot, dx, dy, dotSize, dotSize);
                    }
                }
            }
            return bmp;
        }

        private static GraphicsPath RoundedRect(RectangleF bounds, float radius)
        {
            float d = radius * 2f;
            GraphicsPath path = new GraphicsPath();
            path.AddArc(bounds.X, bounds.Y, d, d, 180, 90);
            path.AddArc(bounds.Right - d, bounds.Y, d, d, 270, 90);
            path.AddArc(bounds.Right - d, bounds.Bottom - d, d, d, 0, 90);
            path.AddArc(bounds.X, bounds.Bottom - d, d, d, 90, 90);
            path.CloseFigure();
            return path;
        }

        [DllImport("user32.dll", CharSet = CharSet.Auto)]
        private static extern bool DestroyIcon(IntPtr handle);

        public static Icon CreateTrayIcon(bool isOnline)
        {
            using (Bitmap bmp = DrawPrinterBitmap(32, true, isOnline))
            {
                IntPtr hIcon = bmp.GetHicon();
                try
                {
                    return (Icon)Icon.FromHandle(hIcon).Clone();
                }
                finally
                {
                    DestroyIcon(hIcon);
                }
            }
        }

        public static void SaveIcoFile(string path)
        {
            try
            {
                int[] sizes = new int[] { 64, 32 };
                List<byte[]> pngFrames = new List<byte[]>();
                foreach (int sz in sizes)
                {
                    using (Bitmap bmp = DrawPrinterBitmap(sz, false, true))
                    using (MemoryStream ms = new MemoryStream())
                    {
                        bmp.Save(ms, ImageFormat.Png);
                        pngFrames.Add(ms.ToArray());
                    }
                }

                using (FileStream fs = new FileStream(path, FileMode.Create, FileAccess.Write))
                using (BinaryWriter bw = new BinaryWriter(fs))
                {
                    // ICONDIR header
                    bw.Write((short)0); // reserved
                    bw.Write((short)1); // type = ICO
                    bw.Write((short)sizes.Length);

                    int offset = 6 + (16 * sizes.Length);
                    for (int i = 0; i < sizes.Length; i++)
                    {
                        int sz = sizes[i];
                        byte[] data = pngFrames[i];
                        bw.Write((byte)(sz >= 256 ? 0 : sz));
                        bw.Write((byte)(sz >= 256 ? 0 : sz));
                        bw.Write((byte)0); // color count
                        bw.Write((byte)0); // reserved
                        bw.Write((short)1); // planes
                        bw.Write((short)32); // bpp
                        bw.Write(data.Length);
                        bw.Write(offset);
                        offset += data.Length;
                    }
                    foreach (byte[] data in pngFrames)
                    {
                        bw.Write(data);
                    }
                }
            }
            catch
            {
            }
        }
    }

    internal static class SystemIntegration
    {
        public static readonly string InstallDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "NextStudioMudronAgent"
        );
        public static readonly string BackupDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
            "NextStudioMudronAgent"
        );
        public static readonly string ExePath = Path.Combine(InstallDir, "MudronAgent.exe");
        public static readonly string IconPath = Path.Combine(InstallDir, "mudron.ico");
        public static readonly string ConfigPath = Path.Combine(InstallDir, "config.json");
        public static readonly string BackupConfigPath = Path.Combine(BackupDir, "config.json");
        public static readonly string BootstrapPath = Path.Combine(InstallDir, "bootstrap.json");

        private const string RunKeyPath = @"Software\Microsoft\Windows\CurrentVersion\Run";
        private const string RunValueName = "Mudron Print Agent";
        private const string UninstallKeyPath = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\NextStudioMudronAgent";

        public static void EnsureDirectories()
        {
            if (!Directory.Exists(InstallDir)) Directory.CreateDirectory(InstallDir);
            if (!Directory.Exists(BackupDir)) Directory.CreateDirectory(BackupDir);
        }

        public static void CopySelfIfNeeded()
        {
            try
            {
                EnsureDirectories();
                string currentExe = Application.ExecutablePath;
                if (!string.Equals(Path.GetFullPath(currentExe), Path.GetFullPath(ExePath), StringComparison.OrdinalIgnoreCase))
                {
                    File.Copy(currentExe, ExePath, true);
                }
            }
            catch
            {
            }
        }

        public static void CreateShortcut(string shortcutPath, string targetPath, string arguments, string description, string iconLocation)
        {
            try
            {
                Type shellType = Type.GetTypeFromProgID("WScript.Shell");
                if (shellType == null) return;
                object shell = Activator.CreateInstance(shellType);
                object shortcut = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { shortcutPath });
                Type scType = shortcut.GetType();
                scType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, shortcut, new object[] { targetPath });
                scType.InvokeMember("Arguments", BindingFlags.SetProperty, null, shortcut, new object[] { arguments });
                scType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, shortcut, new object[] { InstallDir });
                scType.InvokeMember("Description", BindingFlags.SetProperty, null, shortcut, new object[] { description });
                scType.InvokeMember("WindowStyle", BindingFlags.SetProperty, null, shortcut, new object[] { 1 });
                if (!string.IsNullOrEmpty(iconLocation) && File.Exists(iconLocation))
                {
                    scType.InvokeMember("IconLocation", BindingFlags.SetProperty, null, shortcut, new object[] { iconLocation + ",0" });
                }
                scType.InvokeMember("Save", BindingFlags.InvokeMethod, null, shortcut, null);
            }
            catch
            {
            }
        }

        public static void RegisterPermanentInstall()
        {
            try
            {
                EnsureDirectories();
                CopySelfIfNeeded();
                IconHelper.SaveIcoFile(IconPath);

                string target = File.Exists(ExePath) ? ExePath : Application.ExecutablePath;

                // 1. Desktop shortcut ("Mudron")
                string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                CreateShortcut(Path.Combine(desktop, "Mudron.lnk"), target, "", "Mudron Print Agent", IconPath);

                // 2. Start Menu shortcut
                string startMenu = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Mudron.lnk");
                CreateShortcut(startMenu, target, "", "Mudron Print Agent", IconPath);

                // 3. Task Manager -> Startup Apps Registry entry
                using (RegistryKey runKey = Registry.CurrentUser.CreateSubKey(RunKeyPath))
                {
                    if (runKey != null)
                    {
                        runKey.SetValue(RunValueName, "\"" + target + "\" --silent", RegistryValueKind.String);
                        // Ensure Windows did not leave old name behind
                        try { runKey.DeleteValue("NextStudioMudronAgent", false); } catch { }
                    }
                }

                // 4. Backup Startup folder shortcut
                string startupDir = Environment.GetFolderPath(Environment.SpecialFolder.Startup);
                CreateShortcut(Path.Combine(startupDir, "Mudron.lnk"), target, "--silent", "Mudron Print Agent (Auto-Start)", IconPath);
                try
                {
                    string oldLnk = Path.Combine(startupDir, "NextStudioMudronAgent.lnk");
                    if (File.Exists(oldLnk)) File.Delete(oldLnk);
                }
                catch { }

                // 5. Register in Windows Installed Apps
                using (RegistryKey unKey = Registry.CurrentUser.CreateSubKey(UninstallKeyPath))
                {
                    if (unKey != null)
                    {
                        unKey.SetValue("DisplayName", "Mudron Print Agent");
                        unKey.SetValue("Publisher", "NextStudio");
                        unKey.SetValue("DisplayVersion", "2.0");
                        unKey.SetValue("InstallLocation", InstallDir);
                        unKey.SetValue("DisplayIcon", IconPath);
                        unKey.SetValue("UninstallString", "\"" + target + "\" --uninstall");
                        unKey.SetValue("NoModify", 1, RegistryValueKind.DWord);
                        unKey.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                    }
                }
            }
            catch
            {
            }
        }

        public static bool IsAutoStartRegistered()
        {
            try
            {
                using (RegistryKey runKey = Registry.CurrentUser.OpenSubKey(RunKeyPath, false))
                {
                    if (runKey != null && runKey.GetValue(RunValueName) != null)
                    {
                        return true;
                    }
                }
            }
            catch { }
            return false;
        }

        public static void RemovePermanentInstall()
        {
            try
            {
                using (RegistryKey runKey = Registry.CurrentUser.OpenSubKey(RunKeyPath, true))
                {
                    if (runKey != null)
                    {
                        try { runKey.DeleteValue(RunValueName, false); } catch { }
                        try { runKey.DeleteValue("NextStudioMudronAgent", false); } catch { }
                    }
                }
                try { Registry.CurrentUser.DeleteSubKeyTree(UninstallKeyPath, false); } catch { }

                string[] shortcuts = new string[] {
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Mudron.lnk"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Mudron.lnk"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup), "Mudron.lnk"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup), "NextStudioMudronAgent.lnk")
                };
                foreach (string lnk in shortcuts)
                {
                    try { if (File.Exists(lnk)) File.Delete(lnk); } catch { }
                }
            }
            catch { }
        }
    }

    internal static class ConfigStore
    {
        private static readonly JavaScriptSerializer Json = new JavaScriptSerializer();

        public static AgentConfig Load()
        {
            SystemIntegration.EnsureDirectories();
            AgentConfig cfg = TryRead(SystemIntegration.ConfigPath);
            if (cfg == null || string.IsNullOrEmpty(cfg.deviceToken))
            {
                AgentConfig backup = TryRead(SystemIntegration.BackupConfigPath);
                if (backup != null && !string.IsNullOrEmpty(backup.deviceToken))
                {
                    cfg = backup;
                    Save(cfg);
                }
            }
            if (cfg == null)
            {
                cfg = new AgentConfig();
            }

            // Merge serverUrl/pairingCode from bootstrap.json (placed by installer)
            AgentConfig boot = TryRead(SystemIntegration.BootstrapPath);
            if (boot != null)
            {
                if (!string.IsNullOrEmpty(boot.serverUrl))
                {
                    cfg.serverUrl = boot.serverUrl.Trim().TrimEnd('/');
                }
                if (string.IsNullOrEmpty(cfg.deviceToken) && !string.IsNullOrEmpty(boot.pairingCode))
                {
                    cfg.pairingCode = boot.pairingCode.Trim();
                }
                if (!string.IsNullOrEmpty(boot.shopName) && string.IsNullOrEmpty(cfg.deviceToken))
                {
                    cfg.shopName = boot.shopName.Trim();
                }
            }

            if (string.IsNullOrEmpty(cfg.serverUrl))
            {
                cfg.serverUrl = "https://nextstudio-alpha.vercel.app";
            }
            return cfg;
        }

        private static AgentConfig TryRead(string path)
        {
            try
            {
                if (!File.Exists(path)) return null;
                string raw = File.ReadAllText(path, Encoding.UTF8);
                if (string.IsNullOrEmpty(raw)) return null;
                return Json.Deserialize<AgentConfig>(raw);
            }
            catch
            {
                return null;
            }
        }

        public static void Save(AgentConfig cfg)
        {
            try
            {
                SystemIntegration.EnsureDirectories();
                string raw = Json.Serialize(cfg);
                File.WriteAllText(SystemIntegration.ConfigPath, raw, Encoding.UTF8);
                File.WriteAllText(SystemIntegration.BackupConfigPath, raw, Encoding.UTF8);
            }
            catch
            {
            }
        }
    }

    internal static class PrinterHelper
    {
        public static List<PrinterEntry> GetInstalledPrinters()
        {
            List<PrinterEntry> list = new List<PrinterEntry>();
            string defaultName = "";
            try
            {
                PrinterSettings defSettings = new PrinterSettings();
                defaultName = defSettings.PrinterName ?? "";
            }
            catch { }

            try
            {
                foreach (string name in PrinterSettings.InstalledPrinters)
                {
                    if (string.IsNullOrEmpty(name)) continue;
                    string id = SanitizeId(name);
                    string lower = name.ToLowerInvariant();
                    bool isMono = lower.Contains("mono") || lower.Contains("bw") || lower.Contains("black") ||
                                  lower.Contains("laserjet 10") || lower.Contains("m1005") || lower.Contains("lbp2900");
                    bool supportsColor = !isMono;
                    bool canDuplex = false;
                    try
                    {
                        PrinterSettings ps = new PrinterSettings();
                        ps.PrinterName = name;
                        if (ps.IsValid)
                        {
                            canDuplex = ps.CanDuplex;
                            if (!isMono) supportsColor = ps.SupportsColor;
                        }
                    }
                    catch { }

                    PrinterEntry entry = new PrinterEntry();
                    entry.id = id;
                    entry.name = name;
                    entry.status = WinSpool.GetPrinterStatusString(name);
                    entry.type = supportsColor ? "both" : "bw";
                    entry.paperSizes = new string[] { "A4", "Legal" };
                    entry.duplexSizes = canDuplex ? new string[] { "A4" } : new string[] { };
                    entry.isDefault = string.Equals(name, defaultName, StringComparison.OrdinalIgnoreCase);
                    list.Add(entry);
                }
            }
            catch { }
            return list;
        }

        private static string SanitizeId(string name)
        {
            StringBuilder sb = new StringBuilder();
            bool lastDash = false;
            foreach (char c in name.ToLowerInvariant())
            {
                if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9'))
                {
                    sb.Append(c);
                    lastDash = false;
                }
                else if (!lastDash && sb.Length > 0)
                {
                    sb.Append('-');
                    lastDash = true;
                }
            }
            string s = sb.ToString().Trim('-');
            return string.IsNullOrEmpty(s) ? "printer" : s;
        }

        public static bool IsVirtualPrinter(string name)
        {
            if (string.IsNullOrEmpty(name)) return true;
            string n = name.ToLowerInvariant();
            return n.Contains("print to pdf")
                || n.Contains("xps document")
                || n.Contains("onenote")
                || n.Contains("fax")
                || n.Contains("pdf writer")
                || n.Contains("pdfcreator")
                || n.Contains("cutepdf")
                || n.Contains("dopdf")
                || n.Contains("nitro pdf")
                || n.Contains("foxit reader pdf")
                || n.Contains("adobe pdf")
                || n.Contains("send to");
        }

        public static string PickPhysicalPrinter(string preferredName)
        {
            if (!string.IsNullOrEmpty(preferredName) && !IsVirtualPrinter(preferredName))
            {
                return preferredName;
            }
            try
            {
                string defName = (new PrinterSettings()).PrinterName;
                if (!string.IsNullOrEmpty(defName) && !IsVirtualPrinter(defName))
                {
                    return defName;
                }
            }
            catch { }

            try
            {
                string firstPhysical = "";
                foreach (string name in PrinterSettings.InstalledPrinters)
                {
                    if (string.IsNullOrEmpty(name) || IsVirtualPrinter(name)) continue;
                    string lower = name.ToLowerInvariant();
                    if (lower.Contains("canon") || lower.Contains("epson") || lower.Contains("hp") || lower.Contains("brother"))
                    {
                        return name;
                    }
                    if (string.IsNullOrEmpty(firstPhysical)) firstPhysical = name;
                }
                if (!string.IsNullOrEmpty(firstPhysical)) return firstPhysical;
            }
            catch { }
            return "";
        }

        private static string FindSumatraPdf()
        {
            string[] candidates = new string[] {
                Path.Combine(SystemIntegration.InstallDir, "SumatraPDF.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"SumatraPDF\SumatraPDF.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"SumatraPDF\SumatraPDF.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"SumatraPDF\SumatraPDF.exe")
            };
            foreach (string c in candidates)
            {
                try
                {
                    if (!string.IsNullOrEmpty(c) && File.Exists(c))
                    {
                        FileInfo fi = new FileInfo(c);
                        if (fi.Length > 100000) return c;
                    }
                }
                catch { }
            }
            return null;
        }

        private static bool ExtractZipWithShellCom(string zipPath, string destDir)
        {
            try
            {
                Type shellType = Type.GetTypeFromProgID("Shell.Application");
                if (shellType == null) return false;
                object shell = Activator.CreateInstance(shellType);
                object srcFolder = shellType.InvokeMember("NameSpace", BindingFlags.InvokeMethod, null, shell, new object[] { zipPath });
                object dstFolder = shellType.InvokeMember("NameSpace", BindingFlags.InvokeMethod, null, shell, new object[] { destDir });
                if (srcFolder == null || dstFolder == null) return false;
                object items = srcFolder.GetType().InvokeMember("Items", BindingFlags.InvokeMethod, null, srcFolder, null);
                // 4 (no progress UI) | 16 (yes to all) | 1024 (no error UI)
                dstFolder.GetType().InvokeMember("CopyHere", BindingFlags.InvokeMethod, null, dstFolder, new object[] { items, 4 | 16 | 1024 });
                for (int i = 0; i < 40; i++)
                {
                    string[] found = Directory.GetFiles(destDir, "SumatraPDF*.exe", SearchOption.AllDirectories);
                    if (found.Length > 0)
                    {
                        FileInfo fi = new FileInfo(found[0]);
                        if (fi.Length > 100000) return true;
                    }
                    Thread.Sleep(250);
                }
            }
            catch { }
            return false;
        }

        private static readonly object sumatraLock = new object();

        public static string EnsureSumatraPdf()
        {
            string existing = FindSumatraPdf();
            if (!string.IsNullOrEmpty(existing)) return existing;

            lock (sumatraLock)
            {
                existing = FindSumatraPdf();
                if (!string.IsNullOrEmpty(existing)) return existing;

                try
                {
                    SystemIntegration.EnsureDirectories();
                    string zipPath = Path.Combine(SystemIntegration.InstallDir, "sumatra-tmp.zip");
                    string extractDir = Path.Combine(SystemIntegration.InstallDir, "sumatra-tmp");
                    string outExe = Path.Combine(SystemIntegration.InstallDir, "SumatraPDF.exe");

                    string[] urls = Environment.Is64BitOperatingSystem
                        ? new string[] {
                            "https://www.sumatrapdfreader.org/dl/rel/3.5.2/SumatraPDF-3.5.2-64.zip",
                            "https://www.sumatrapdfreader.org/dl/rel/3.5.2/SumatraPDF-3.5.2.zip"
                          }
                        : new string[] {
                            "https://www.sumatrapdfreader.org/dl/rel/3.5.2/SumatraPDF-3.5.2.zip"
                          };

                    try { ServicePointManager.SecurityProtocol = (SecurityProtocolType)(3072 | 768 | 192); } catch { }

                    bool downloaded = false;
                    foreach (string url in urls)
                    {
                        try
                        {
                            if (File.Exists(zipPath)) File.Delete(zipPath);
                            HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url);
                            req.UserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";
                            req.Timeout = 45000;
                            req.ReadWriteTimeout = 45000;
                            req.AllowAutoRedirect = true;
                            using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                            using (Stream st = resp.GetResponseStream())
                            using (FileStream fs = new FileStream(zipPath, FileMode.Create, FileAccess.Write))
                            {
                                byte[] buf = new byte[65536];
                                int n;
                                while ((n = st.Read(buf, 0, buf.Length)) > 0)
                                {
                                    fs.Write(buf, 0, n);
                                }
                            }
                            if (File.Exists(zipPath) && new FileInfo(zipPath).Length > 100000)
                            {
                                downloaded = true;
                                break;
                            }
                        }
                        catch { }
                    }

                    if (!downloaded) return null;

                    if (Directory.Exists(extractDir))
                    {
                        try { Directory.Delete(extractDir, true); } catch { }
                    }
                    Directory.CreateDirectory(extractDir);

                    bool extracted = ExtractZipWithShellCom(zipPath, extractDir);
                    if (!extracted)
                    {
                        ProcessStartInfo psi = new ProcessStartInfo();
                        psi.FileName = "powershell.exe";
                        psi.Arguments = string.Format(
                            "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command \"Expand-Archive -LiteralPath '{0}' -DestinationPath '{1}' -Force\"",
                            zipPath.Replace("'", "''"),
                            extractDir.Replace("'", "''")
                        );
                        psi.WindowStyle = ProcessWindowStyle.Hidden;
                        psi.CreateNoWindow = true;
                        using (Process p = Process.Start(psi))
                        {
                            if (p != null) p.WaitForExit(30000);
                        }
                    }

                    string[] found = Directory.GetFiles(extractDir, "SumatraPDF*.exe", SearchOption.AllDirectories);
                    if (found.Length > 0 && new FileInfo(found[0]).Length > 100000)
                    {
                        File.Copy(found[0], outExe, true);
                    }

                    try { if (File.Exists(zipPath)) File.Delete(zipPath); } catch { }
                    try { if (Directory.Exists(extractDir)) Directory.Delete(extractDir, true); } catch { }

                    if (File.Exists(outExe) && new FileInfo(outExe).Length > 100000) return outExe;
                }
                catch { }
                return null;
            }
        }

        private static string FindAdobeReader()
        {
            string[] candidates = new string[] {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Adobe\Acrobat DC\Acrobat\Acrobat.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Adobe\Acrobat Reader DC\Reader\AcroRd32.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Adobe\Acrobat Reader DC\Reader\AcroRd32.exe")
            };
            foreach (string c in candidates)
            {
                if (!string.IsNullOrEmpty(c) && File.Exists(c)) return c;
            }
            return null;
        }

        public static void PrintFile(string filePath, string printerName, int copies, bool isColor, bool isDuplex, string paperSize, int pageCount)
        {
            if (copies < 1) copies = 1;
            string targetPrinter = PickPhysicalPrinter(printerName);
            if (string.IsNullOrEmpty(targetPrinter))
            {
                throw new Exception("No physical printer found (virtual PDF/XPS/OneNote printers are blocked to prevent Save-As popups).");
            }

            string ext = (Path.GetExtension(filePath) ?? "").ToLowerInvariant();
            bool isImage = (ext == ".png" || ext == ".jpg" || ext == ".jpeg" || ext == ".bmp" || ext == ".gif");

            if (isImage)
            {
                using (Image img = Image.FromFile(filePath))
                using (PrintDocument doc = new PrintDocument())
                {
                    doc.PrinterSettings.PrinterName = targetPrinter;
                    doc.PrinterSettings.Copies = (short)Math.Min(99, copies);
                    doc.DefaultPageSettings.Color = isColor;
                    if (isDuplex && doc.PrinterSettings.CanDuplex)
                    {
                        doc.PrinterSettings.Duplex = Duplex.Vertical;
                    }
                    if (!string.IsNullOrEmpty(paperSize))
                    {
                        foreach (PaperSize ps in doc.PrinterSettings.PaperSizes)
                        {
                            if (string.Equals(ps.PaperName, paperSize, StringComparison.OrdinalIgnoreCase) ||
                                (paperSize == "A4" && ps.Kind == PaperKind.A4) ||
                                (paperSize == "Legal" && ps.Kind == PaperKind.Legal) ||
                                (paperSize == "A3" && ps.Kind == PaperKind.A3))
                            {
                                doc.DefaultPageSettings.PaperSize = ps;
                                break;
                            }
                        }
                    }
                    doc.DefaultPageSettings.Margins = new Margins(0, 0, 0, 0);
                    doc.PrintController = new StandardPrintController();
                    doc.PrintPage += delegate (object sender, PrintPageEventArgs e)
                    {
                        Rectangle m = e.PageBounds;
                        if (img.Width > img.Height && m.Height > m.Width)
                        {
                            e.PageSettings.Landscape = true;
                        }
                        float ratio = Math.Min((float)m.Width / img.Width, (float)m.Height / img.Height);
                        int w = (int)(img.Width * ratio);
                        int h = (int)(img.Height * ratio);
                        int x = m.Left + (m.Width - w) / 2;
                        int y = m.Top + (m.Height - h) / 2;
                        e.Graphics.DrawImage(img, new Rectangle(x, y, w, h));
                        e.HasMorePages = false;
                    };
                    doc.Print();
                }
                return;
            }

            if (ext == ".pdf")
            {
                int safePages = pageCount > 0 ? pageCount : 1;
                int waitMs = Math.Max(90000, Math.Min(600000, 60000 + (safePages * copies * 6000)));
                string normalizedPaper = "";
                if (!string.IsNullOrEmpty(paperSize))
                {
                    if (string.Equals(paperSize, "Legal", StringComparison.OrdinalIgnoreCase)) normalizedPaper = "legal";
                    else if (string.Equals(paperSize, "A4", StringComparison.OrdinalIgnoreCase)) normalizedPaper = "A4";
                    else normalizedPaper = paperSize;
                }

                string sumatra = EnsureSumatraPdf();
                if (!string.IsNullOrEmpty(sumatra))
                {
                    // Never specify a page range so SumatraPDF prints ALL pages sequentially.
                    string settings = copies + "x,fit";
                    settings += isColor ? ",color" : ",monochrome";
                    settings += isDuplex ? ",duplexlong" : ",simplex";
                    if (!string.IsNullOrEmpty(normalizedPaper)) settings += ",paper=" + normalizedPaper;

                    ProcessStartInfo psi = new ProcessStartInfo();
                    psi.FileName = sumatra;
                    psi.Arguments = string.Format("-print-to \"{0}\" -print-settings \"{1}\" -silent \"{2}\"", targetPrinter, settings, filePath);
                    psi.WindowStyle = ProcessWindowStyle.Hidden;
                    psi.CreateNoWindow = true;
                    using (Process proc = Process.Start(psi))
                    {
                        if (proc != null) proc.WaitForExit(waitMs);
                    }
                    return;
                }

                string adobe = FindAdobeReader();
                if (!string.IsNullOrEmpty(adobe))
                {
                    int adobeWaitMs = Math.Max(60000, Math.Min(300000, 45000 + (safePages * 5000)));
                    for (int i = 0; i < copies; i++)
                    {
                        ProcessStartInfo psi = new ProcessStartInfo();
                        psi.FileName = adobe;
                        psi.Arguments = string.Format("/n /t \"{0}\" \"{1}\"", filePath, targetPrinter);
                        psi.WindowStyle = ProcessWindowStyle.Hidden;
                        psi.CreateNoWindow = true;
                        using (Process proc = Process.Start(psi))
                        {
                            if (proc != null) proc.WaitForExit(adobeWaitMs);
                        }
                    }
                    return;
                }

                throw new Exception("Silent PDF engine (SumatraPDF) could not be downloaded. Check internet connection.");
            }

            throw new Exception("Unsupported file type for silent auto-print: " + ext);
        }
    }

    internal static class MudronApi
    {
        private static readonly JavaScriptSerializer Json = new JavaScriptSerializer();

        static MudronApi()
        {
            try
            {
                // Enable TLS 1.2 + TLS 1.1 + TLS 1.0
                ServicePointManager.SecurityProtocol = (SecurityProtocolType)(3072 | 768 | 192);
            }
            catch
            {
                try { ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072; } catch { }
            }
            // Turbo HTTP settings: reuse live TLS sockets, skip Expect:100-continue and Nagle delays
            try
            {
                ServicePointManager.DefaultConnectionLimit = 16;
                ServicePointManager.Expect100Continue = false;
                ServicePointManager.UseNagleAlgorithm = false;
                ServicePointManager.MaxServicePointIdleTime = 60000;
            }
            catch { }
            Json.MaxJsonLength = 20 * 1024 * 1024;
        }

        private static void ApplyAuthHeaders(HttpWebRequest req, string deviceId, string deviceToken)
        {
            if (!string.IsNullOrEmpty(deviceId))
            {
                req.Headers.Add("x-device-id", deviceId);
            }
            if (!string.IsNullOrEmpty(deviceToken))
            {
                req.Headers.Add("x-device-token", deviceToken);
                req.Headers.Add("Authorization", "Bearer " + deviceToken);
            }
        }

        public static Dictionary<string, object> PostJson(string url, object payload, string deviceId, string deviceToken, out string errorMsg)
        {
            errorMsg = "";
            try
            {
                string body = Json.Serialize(payload);
                byte[] bytes = Encoding.UTF8.GetBytes(body);
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url);
                req.Method = "POST";
                req.ContentType = "application/json; charset=utf-8";
                req.ContentLength = bytes.Length;
                req.KeepAlive = true;
                req.Proxy = null;
                req.Timeout = 15000;
                req.ReadWriteTimeout = 15000;
                ApplyAuthHeaders(req, deviceId, deviceToken);
                using (Stream st = req.GetRequestStream())
                {
                    st.Write(bytes, 0, bytes.Length);
                }
                using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                using (StreamReader sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
                {
                    string text = sr.ReadToEnd();
                    return Json.Deserialize<Dictionary<string, object>>(text);
                }
            }
            catch (WebException wex)
            {
                errorMsg = ExtractWebError(wex);
                return null;
            }
            catch (Exception ex)
            {
                errorMsg = ex.Message;
                return null;
            }
        }

        public static Dictionary<string, object> GetJson(string url, string deviceId, string deviceToken, out string errorMsg)
        {
            errorMsg = "";
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url);
                req.Method = "GET";
                req.KeepAlive = true;
                req.Proxy = null;
                req.Timeout = 10000;
                req.ReadWriteTimeout = 10000;
                ApplyAuthHeaders(req, deviceId, deviceToken);
                using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                using (StreamReader sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
                {
                    string text = sr.ReadToEnd();
                    return Json.Deserialize<Dictionary<string, object>>(text);
                }
            }
            catch (WebException wex)
            {
                errorMsg = ExtractWebError(wex);
                return null;
            }
            catch (Exception ex)
            {
                errorMsg = ex.Message;
                return null;
            }
        }

        public static string DownloadFile(string url, string outPath, string deviceId, string deviceToken)
        {
            HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url);
            req.Method = "GET";
            req.KeepAlive = true;
            req.Proxy = null;
            req.Timeout = 45000;
            req.ReadWriteTimeout = 45000;
            ApplyAuthHeaders(req, deviceId, deviceToken);
            using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
            using (Stream input = resp.GetResponseStream())
            using (FileStream output = new FileStream(outPath, FileMode.Create, FileAccess.Write, FileShare.None, 65536))
            {
                byte[] buf = new byte[65536];
                int n;
                while ((n = input.Read(buf, 0, buf.Length)) > 0)
                {
                    output.Write(buf, 0, n);
                }
            }
            return outPath;
        }

        private static string ExtractWebError(WebException wex)
        {
            try
            {
                if (wex.Response != null)
                {
                    using (StreamReader sr = new StreamReader(wex.Response.GetResponseStream(), Encoding.UTF8))
                    {
                        string text = sr.ReadToEnd();
                        try
                        {
                            Dictionary<string, object> obj = Json.Deserialize<Dictionary<string, object>>(text);
                            if (obj != null && obj.ContainsKey("error") && obj["error"] != null)
                            {
                                return Convert.ToString(obj["error"]);
                            }
                        }
                        catch { }
                        if (!string.IsNullOrEmpty(text)) return text;
                    }
                }
            }
            catch { }
            return wex.Message;
        }
    }

    public class PairingForm : Form
    {
        private TextBox txtServer;
        private TextBox txtCode;
        private Label lblError;
        private Button btnConnect;
        public AgentConfig ResultConfig;

        public PairingForm(AgentConfig initial)
        {
            Text = "Mudron Print Agent";
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(430, 260);
            BackColor = Color.White;
            Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);
            try { Icon = IconHelper.CreateTrayIcon(true); } catch { }

            Label lblTitle = new Label();
            lblTitle.Text = "Connect Computer to Mudron";
            lblTitle.Font = new Font("Segoe UI", 13f, FontStyle.Bold);
            lblTitle.ForeColor = Color.FromArgb(37, 99, 235);
            lblTitle.Location = new Point(24, 18);
            lblTitle.Size = new Size(380, 28);
            Controls.Add(lblTitle);

            Label lblSub = new Label();
            lblSub.Text = "One-time setup. After connecting, it runs automatically on startup.";
            lblSub.Font = new Font("Segoe UI", 8.5f, FontStyle.Regular);
            lblSub.ForeColor = Color.FromArgb(100, 116, 139);
            lblSub.Location = new Point(25, 46);
            lblSub.Size = new Size(380, 18);
            Controls.Add(lblSub);

            Label lblServer = new Label();
            lblServer.Text = "Server URL:";
            lblServer.Location = new Point(24, 76);
            lblServer.Size = new Size(380, 18);
            Controls.Add(lblServer);

            txtServer = new TextBox();
            txtServer.Text = string.IsNullOrEmpty(initial.serverUrl) ? "https://nextstudio-alpha.vercel.app" : initial.serverUrl;
            txtServer.Location = new Point(24, 96);
            txtServer.Size = new Size(382, 26);
            Controls.Add(txtServer);

            Label lblCode = new Label();
            lblCode.Text = "6-Digit Pairing Code (Devices -> + Connect Computer):";
            lblCode.Location = new Point(24, 130);
            lblCode.Size = new Size(380, 18);
            Controls.Add(lblCode);

            txtCode = new TextBox();
            txtCode.Text = initial.pairingCode ?? "";
            txtCode.Font = new Font("Consolas", 13f, FontStyle.Bold);
            txtCode.TextAlign = HorizontalAlignment.Center;
            txtCode.MaxLength = 8;
            txtCode.Location = new Point(24, 150);
            txtCode.Size = new Size(382, 30);
            Controls.Add(txtCode);

            lblError = new Label();
            lblError.Text = "";
            lblError.ForeColor = Color.FromArgb(220, 38, 38);
            lblError.Font = new Font("Segoe UI", 8.5f, FontStyle.Regular);
            lblError.Location = new Point(24, 184);
            lblError.Size = new Size(382, 20);
            Controls.Add(lblError);

            btnConnect = new Button();
            btnConnect.Text = "Connect Agent";
            btnConnect.BackColor = Color.FromArgb(37, 99, 235);
            btnConnect.ForeColor = Color.White;
            btnConnect.FlatStyle = FlatStyle.Flat;
            btnConnect.FlatAppearance.BorderSize = 0;
            btnConnect.Font = new Font("Segoe UI", 9.5f, FontStyle.Bold);
            btnConnect.Location = new Point(24, 208);
            btnConnect.Size = new Size(190, 36);
            btnConnect.Click += OnConnectClick;
            Controls.Add(btnConnect);

            Button btnCancel = new Button();
            btnCancel.Text = "Cancel";
            btnCancel.FlatStyle = FlatStyle.Flat;
            btnCancel.Location = new Point(226, 208);
            btnCancel.Size = new Size(180, 36);
            btnCancel.Click += delegate { DialogResult = DialogResult.Cancel; Close(); };
            Controls.Add(btnCancel);

            AcceptButton = btnConnect;
            CancelButton = btnCancel;
            ResultConfig = initial;
        }

        private void OnConnectClick(object sender, EventArgs e)
        {
            string server = txtServer.Text.Trim().TrimEnd('/');
            string code = txtCode.Text.Trim().Replace(" ", "").Replace("-", "");
            if (string.IsNullOrEmpty(server) || !server.StartsWith("http", StringComparison.OrdinalIgnoreCase))
            {
                lblError.Text = "Please enter a valid Server URL (https://...).";
                return;
            }
            if (code.Length != 6)
            {
                lblError.Text = "Please enter the 6-digit pairing code.";
                return;
            }

            btnConnect.Enabled = false;
            btnConnect.Text = "Connecting...";
            lblError.Text = "";
            Application.DoEvents();

            Dictionary<string, object> payload = new Dictionary<string, object>();
            payload["code"] = code;
            payload["deviceName"] = Environment.MachineName;
            payload["platform"] = "Windows";
            payload["agentVersion"] = "2.0";
            payload["printers"] = PrinterHelper.GetInstalledPrinters();

            string err;
            Dictionary<string, object> resp = MudronApi.PostJson(server + "/api/mudron/agent/pair", payload, "", "", out err);
            if (resp != null && resp.ContainsKey("deviceToken") && resp.ContainsKey("deviceId"))
            {
                ResultConfig.serverUrl = server;
                ResultConfig.deviceId = Convert.ToString(resp["deviceId"]);
                ResultConfig.deviceToken = Convert.ToString(resp["deviceToken"]);
                ResultConfig.pairingCode = "";
                if (resp.ContainsKey("shopName") && resp["shopName"] != null)
                {
                    ResultConfig.shopName = Convert.ToString(resp["shopName"]);
                }
                ConfigStore.Save(ResultConfig);
                SystemIntegration.RegisterPermanentInstall();
                DialogResult = DialogResult.OK;
                Close();
            }
            else
            {
                btnConnect.Enabled = true;
                btnConnect.Text = "Connect Agent";
                lblError.Text = string.IsNullOrEmpty(err) ? "Connection failed. Check code & internet." : err;
            }
        }
    }

    public class StatusForm : Form
    {
        private Label lblStatus;
        private Label lblPrinters;
        private Button btnPause;
        private AgentContext ctx;

        public StatusForm(AgentContext context)
        {
            ctx = context;
            Text = "Mudron Print Agent";
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(420, 290);
            BackColor = Color.White;
            Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);
            try { Icon = IconHelper.CreateTrayIcon(true); } catch { }

            PictureBox pb = new PictureBox();
            pb.Image = IconHelper.DrawPrinterBitmap(48, true, ctx.IsConnected && !ctx.Config.autoPrintPaused);
            pb.Location = new Point(20, 18);
            pb.Size = new Size(48, 48);
            pb.SizeMode = PictureBoxSizeMode.StretchImage;
            Controls.Add(pb);

            Label lblTitle = new Label();
            lblTitle.Text = "Mudron Print Agent";
            lblTitle.Font = new Font("Segoe UI", 13f, FontStyle.Bold);
            lblTitle.ForeColor = Color.FromArgb(15, 23, 42);
            lblTitle.Location = new Point(78, 18);
            lblTitle.Size = new Size(320, 26);
            Controls.Add(lblTitle);

            lblStatus = new Label();
            lblStatus.Location = new Point(78, 44);
            lblStatus.Size = new Size(320, 20);
            Controls.Add(lblStatus);

            Label lblInfo = new Label();
            lblInfo.Text = "PC: " + Environment.MachineName + "\r\nAuto-Start (Task Manager): " + (SystemIntegration.IsAutoStartRegistered() ? "Enabled" : "Not Registered") + "\r\nServer: " + ctx.Config.serverUrl;
            lblInfo.ForeColor = Color.FromArgb(71, 85, 105);
            lblInfo.Font = new Font("Segoe UI", 8.5f, FontStyle.Regular);
            lblInfo.Location = new Point(24, 82);
            lblInfo.Size = new Size(372, 50);
            Controls.Add(lblInfo);

            Label lblPrHeader = new Label();
            lblPrHeader.Text = "Detected Printers:";
            lblPrHeader.Font = new Font("Segoe UI", 9f, FontStyle.Bold);
            lblPrHeader.Location = new Point(24, 138);
            lblPrHeader.Size = new Size(372, 18);
            Controls.Add(lblPrHeader);

            lblPrinters = new Label();
            lblPrinters.Location = new Point(24, 158);
            lblPrinters.Size = new Size(372, 62);
            lblPrinters.ForeColor = Color.FromArgb(30, 41, 59);
            lblPrinters.Font = new Font("Segoe UI", 8.5f, FontStyle.Regular);
            Controls.Add(lblPrinters);

            Button btnDash = new Button();
            btnDash.Text = "Open Dashboard";
            btnDash.BackColor = Color.FromArgb(37, 99, 235);
            btnDash.ForeColor = Color.White;
            btnDash.FlatStyle = FlatStyle.Flat;
            btnDash.FlatAppearance.BorderSize = 0;
            btnDash.Location = new Point(24, 232);
            btnDash.Size = new Size(125, 36);
            btnDash.Click += delegate { ctx.OpenDashboard(); };
            Controls.Add(btnDash);

            btnPause = new Button();
            btnPause.FlatStyle = FlatStyle.Flat;
            btnPause.Location = new Point(158, 232);
            btnPause.Size = new Size(125, 36);
            btnPause.Click += delegate { ctx.TogglePause(); RefreshState(); };
            Controls.Add(btnPause);

            Button btnHide = new Button();
            btnHide.Text = "Hide to Tray";
            btnHide.FlatStyle = FlatStyle.Flat;
            btnHide.Location = new Point(292, 232);
            btnHide.Size = new Size(104, 36);
            btnHide.Click += delegate { Close(); };
            Controls.Add(btnHide);

            RefreshState();
        }

        public void RefreshState()
        {
            if (ctx.Config.autoPrintPaused)
            {
                lblStatus.Text = "Paused (Auto-print temporarily off)";
                lblStatus.ForeColor = Color.FromArgb(217, 119, 6);
                btnPause.Text = "Resume Print";
            }
            else if (ctx.IsConnected)
            {
                lblStatus.Text = "Connected & Running in Background";
                lblStatus.ForeColor = Color.FromArgb(5, 150, 105);
                btnPause.Text = "Pause Print";
            }
            else
            {
                lblStatus.Text = "Reconnecting to server...";
                lblStatus.ForeColor = Color.FromArgb(217, 119, 6);
                btnPause.Text = "Pause Print";
            }

            List<PrinterEntry> printers = PrinterHelper.GetInstalledPrinters();
            if (printers.Count == 0)
            {
                lblPrinters.Text = "No printers found.";
            }
            else
            {
                StringBuilder sb = new StringBuilder();
                int shown = 0;
                foreach (PrinterEntry p in printers)
                {
                    if (shown >= 4) break;
                    sb.AppendLine("• " + p.name + " [" + p.status + "]");
                    shown++;
                }
                lblPrinters.Text = sb.ToString();
            }
        }
    }

    public class AgentContext : ApplicationContext
    {
        public AgentConfig Config;
        public bool IsConnected;

        private NotifyIcon tray;
        private Icon onlineIcon;
        private Icon offlineIcon;
        private ToolStripMenuItem statusItem;
        private ToolStripMenuItem pauseItem;
        private Thread workerThread;
        private volatile bool stopRequested;
        private bool isSilentLaunch;
        private SynchronizationContext uiContext;

        public AgentContext(bool silent)
        {
            isSilentLaunch = silent;
            uiContext = SynchronizationContext.Current;
            Config = ConfigStore.Load();

            // Always ensure permanent install & auto-start on every launch
            SystemIntegration.RegisterPermanentInstall();

            onlineIcon = IconHelper.CreateTrayIcon(true);
            offlineIcon = IconHelper.CreateTrayIcon(false);

            tray = new NotifyIcon();
            tray.Icon = offlineIcon;
            tray.Text = "Mudron Print Agent";
            tray.Visible = true;
            tray.DoubleClick += delegate { ShowStatusWindow(); };

            ContextMenuStrip menu = new ContextMenuStrip();
            statusItem = new ToolStripMenuItem("Starting Mudron...");
            statusItem.Enabled = false;
            menu.Items.Add(statusItem);
            menu.Items.Add(new ToolStripSeparator());

            menu.Items.Add("Open Status Window", null, delegate { ShowStatusWindow(); });
            menu.Items.Add("Open Mudron Dashboard", null, delegate { OpenDashboard(); });

            pauseItem = new ToolStripMenuItem("Pause Auto-Print", null, delegate { TogglePause(); });
            menu.Items.Add(pauseItem);

            menu.Items.Add("Repair Auto-Start", null, delegate
            {
                SystemIntegration.RegisterPermanentInstall();
                tray.ShowBalloonTip(2500, "Mudron Print Agent", "Auto-start & desktop shortcut repaired.", ToolTipIcon.Info);
            });

            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Unpair / Enter New Code", null, delegate { RepaireFlow(); });
            menu.Items.Add("Exit Agent", null, delegate { ExitAgent(); });
            tray.ContextMenuStrip = menu;

            if (string.IsNullOrEmpty(Config.deviceToken))
            {
                // First time setup: show pairing window
                if (!PromptForPairing())
                {
                    tray.Visible = false;
                    Environment.Exit(0);
                    return;
                }
            }

            StartWorker();

            if (!isSilentLaunch)
            {
                tray.ShowBalloonTip(3000, "Mudron Print Agent", "Connected & running in background! It will auto-start whenever Windows turns on.", ToolTipIcon.Info);
            }
        }

        private bool PromptForPairing()
        {
            using (PairingForm form = new PairingForm(Config))
            {
                DialogResult dr = form.ShowDialog();
                if (dr == DialogResult.OK)
                {
                    Config = form.ResultConfig;
                    UpdateTray(true);
                    return true;
                }
            }
            return false;
        }

        private void RepaireFlow()
        {
            stopRequested = true;
            AgentConfig next = ConfigStore.Load();
            next.deviceId = "";
            next.deviceToken = "";
            using (PairingForm form = new PairingForm(next))
            {
                if (form.ShowDialog() == DialogResult.OK)
                {
                    Config = form.ResultConfig;
                    stopRequested = false;
                    StartWorker();
                }
                else
                {
                    stopRequested = false;
                    StartWorker();
                }
            }
        }

        public void OpenDashboard()
        {
            try
            {
                string url = string.IsNullOrEmpty(Config.serverUrl) ? "https://nextstudio-alpha.vercel.app" : Config.serverUrl;
                Process.Start(url);
            }
            catch { }
        }

        public void TogglePause()
        {
            Config.autoPrintPaused = !Config.autoPrintPaused;
            ConfigStore.Save(Config);
            pauseItem.Text = Config.autoPrintPaused ? "Resume Auto-Print" : "Pause Auto-Print";
            UpdateTray(IsConnected);
        }

        private void ShowStatusWindow()
        {
            using (StatusForm sf = new StatusForm(this))
            {
                sf.ShowDialog();
            }
        }

        private void UpdateTray(bool connected)
        {
            IsConnected = connected;
            if (uiContext != null && SynchronizationContext.Current != uiContext)
            {
                uiContext.Post(delegate { ApplyTrayState(connected); }, null);
                return;
            }
            ApplyTrayState(connected);
        }

        private void ApplyTrayState(bool connected)
        {
            bool showGreen = connected && !Config.autoPrintPaused;
            try
            {
                tray.Icon = showGreen ? onlineIcon : offlineIcon;
                if (Config.autoPrintPaused)
                {
                    statusItem.Text = "Paused (Auto-Print Off)";
                    tray.Text = "Mudron Print Agent (Paused)";
                }
                else if (connected)
                {
                    statusItem.Text = "Connected - " + Environment.MachineName;
                    tray.Text = "Mudron Print Agent (Online)";
                }
                else
                {
                    statusItem.Text = "Reconnecting...";
                    tray.Text = "Mudron Print Agent (Offline)";
                }
            }
            catch { }
        }

        private readonly object printLock = new object();
        private readonly Dictionary<string, bool> activeOrderIds = new Dictionary<string, bool>();
        private readonly Dictionary<string, DateTime> failedCooldownUntil = new Dictionary<string, DateTime>();
        private Thread heartbeatThread;

        private void StartWorker()
        {
            stopRequested = false;
            Thread pdfWarm = new Thread(new ThreadStart(delegate { try { PrinterHelper.EnsureSumatraPdf(); } catch { } }));
            pdfWarm.IsBackground = true;
            pdfWarm.Start();

            if (heartbeatThread == null || !heartbeatThread.IsAlive)
            {
                heartbeatThread = new Thread(new ThreadStart(HeartbeatLoop));
                heartbeatThread.IsBackground = true;
                heartbeatThread.Start();
            }

            if (workerThread != null && workerThread.IsAlive) return;
            workerThread = new Thread(new ThreadStart(WorkerLoop));
            workerThread.IsBackground = true;
            workerThread.Start();
        }

        // Instant printer status watcher + quota-friendly keep-alive heartbeat
        private void HeartbeatLoop()
        {
            string lastSignature = "";
            DateTime lastSentUtc = DateTime.MinValue;
            while (!stopRequested)
            {
                try
                {
                    if (string.IsNullOrEmpty(Config.deviceToken))
                    {
                        Thread.Sleep(1500);
                        continue;
                    }

                    List<PrinterEntry> printers = PrinterHelper.GetInstalledPrinters();
                    StringBuilder sigSb = new StringBuilder();
                    foreach (PrinterEntry pe in printers)
                    {
                        sigSb.Append(pe.name).Append(':').Append(pe.status).Append('|');
                    }
                    string signature = sigSb.ToString();
                    bool statusChanged = !string.Equals(signature, lastSignature, StringComparison.Ordinal);
                    bool keepAliveDue = (DateTime.UtcNow - lastSentUtc).TotalSeconds >= 25;

                    if (statusChanged || keepAliveDue)
                    {
                        Dictionary<string, object> hb = new Dictionary<string, object>();
                        hb["deviceId"] = Config.deviceId;
                        hb["agentVersion"] = "2.3";
                        hb["printers"] = printers;

                        string err;
                        Dictionary<string, object> resp = MudronApi.PostJson(
                            Config.serverUrl.TrimEnd('/') + "/api/mudron/agent/heartbeat",
                            hb,
                            Config.deviceId,
                            Config.deviceToken,
                            out err
                        );
                        bool ok = resp != null;
                        UpdateTray(ok);
                        if (ok)
                        {
                            lastSignature = signature;
                            lastSentUtc = DateTime.UtcNow;
                        }
                    }
                }
                catch
                {
                    UpdateTray(false);
                }

                // Check hardware printer status locally every 2s (0 network calls, 0 Firebase reads!)
                for (int i = 0; i < 2 && !stopRequested; i++)
                {
                    Thread.Sleep(1000);
                }
            }
        }

        // Fast & quota-safe job poller: 1500ms idle interval, 0ms immediate re-poll when jobs are active.
        private void WorkerLoop()
        {
            while (!stopRequested)
            {
                int nextSleepMs = 1500;
                try
                {
                    if (string.IsNullOrEmpty(Config.deviceToken) || Config.autoPrintPaused)
                    {
                        Thread.Sleep(1500);
                        continue;
                    }

                    bool hadJobs = PollAndPrintJobs();
                    if (hadJobs) nextSleepMs = 0;
                }
                catch
                {
                    nextSleepMs = 2000;
                }
                if (nextSleepMs > 0) Thread.Sleep(nextSleepMs);
            }
        }

        private bool PollAndPrintJobs()
        {
            string err;
            string url = Config.serverUrl.TrimEnd('/') + "/api/mudron/agent/jobs?deviceId=" + Uri.EscapeDataString(Config.deviceId);
            Dictionary<string, object> resp = MudronApi.GetJson(url, Config.deviceId, Config.deviceToken, out err);
            if (resp == null || !resp.ContainsKey("jobs")) return false;

            UpdateTray(true);
            object jobsObj = resp["jobs"];
            System.Collections.ArrayList arr = jobsObj as System.Collections.ArrayList;
            if (arr == null || arr.Count == 0) return false;

            bool dispatchedAny = false;
            foreach (object item in arr)
            {
                Dictionary<string, object> job = item as Dictionary<string, object>;
                if (job == null) continue;
                string orderId = GetString(job, "id");
                if (string.IsNullOrEmpty(orderId)) continue;

                lock (activeOrderIds)
                {
                    if (activeOrderIds.ContainsKey(orderId)) continue;
                    if (failedCooldownUntil.ContainsKey(orderId) && failedCooldownUntil[orderId] > DateTime.UtcNow) continue;
                    activeOrderIds[orderId] = true;
                }

                dispatchedAny = true;
                string fileName = GetString(job, "fileName");
                if (string.IsNullOrEmpty(fileName)) fileName = "mudron-job.pdf";
                string safeName = Path.GetFileName(fileName);
                string rawExt = (Path.GetExtension(safeName) ?? "").ToLowerInvariant();
                if (rawExt != ".pdf" && rawExt != ".jpg" && rawExt != ".jpeg" && rawExt != ".png" && rawExt != ".bmp" && rawExt != ".gif")
                {
                    rawExt = ".pdf";
                }
                // Always use clean ASCII temp filename so '~', spaces, or Bengali chars never break SumatraPDF CLI
                string cleanOrderKey = System.Text.RegularExpressions.Regex.Replace(orderId, @"[^a-zA-Z0-9_-]", "");
                if (string.IsNullOrEmpty(cleanOrderKey)) cleanOrderKey = Guid.NewGuid().ToString("N");
                string tempFile = Path.Combine(Path.GetTempPath(), "mudron-" + cleanOrderKey + rawExt);

                string printerName = GetString(job, "assignedPrinterName");
                if (string.IsNullOrEmpty(printerName))
                {
                    printerName = GetString(job, "printerName");
                }
                if (string.IsNullOrEmpty(printerName))
                {
                    try { printerName = (new PrinterSettings()).PrinterName; } catch { printerName = ""; }
                }
                int copies = GetInt(job, "copies", 1);
                int pageCount = GetInt(job, "pageCount", 1);
                bool isColor = string.Equals(GetString(job, "colorMode"), "color", StringComparison.OrdinalIgnoreCase);
                bool isDuplex = string.Equals(GetString(job, "sideMode"), "double", StringComparison.OrdinalIgnoreCase);
                string paperSize = GetString(job, "paperSize");

                // Download immediately, print serialized via printLock, report /complete without stalling next poll!
                string captureOrderId = orderId;
                string captureSafeName = safeName;
                string captureTempFile = tempFile;
                string capturePrinter = printerName;
                int captureCopies = copies;
                int capturePages = pageCount;
                bool captureColor = isColor;
                bool captureDuplex = isDuplex;
                string capturePaper = paperSize;

                ThreadPool.QueueUserWorkItem(delegate
                {
                    bool ok = false;
                    string printError = "";
                    try
                    {
                        string dlUrl = Config.serverUrl.TrimEnd('/') + "/api/mudron/agent/jobs/" + Uri.EscapeDataString(captureOrderId) + "/file?deviceId=" + Uri.EscapeDataString(Config.deviceId);
                        MudronApi.DownloadFile(dlUrl, captureTempFile, Config.deviceId, Config.deviceToken);
                        lock (printLock)
                        {
                            PrinterHelper.PrintFile(captureTempFile, capturePrinter, captureCopies, captureColor, captureDuplex, capturePaper, capturePages);
                        }
                        ok = true;
                        string tipMsg = captureSafeName + " (" + captureCopies + "x) sent to " + capturePrinter;
                        if (uiContext != null)
                        {
                            uiContext.Post(delegate { try { tray.ShowBalloonTip(2000, "Mudron Printed", tipMsg, ToolTipIcon.Info); } catch { } }, null);
                        }
                    }
                    catch (Exception ex)
                    {
                        printError = ex.Message;
                        ok = false;
                    }
                    finally
                    {
                        try { if (File.Exists(captureTempFile)) File.Delete(captureTempFile); } catch { }
                    }

                    try
                    {
                        Dictionary<string, object> donePayload = new Dictionary<string, object>();
                        donePayload["ok"] = ok;
                        donePayload["deviceId"] = Config.deviceId;
                        donePayload["printerName"] = capturePrinter;
                        if (!ok) donePayload["error"] = printError;
                        string completeUrl = Config.serverUrl.TrimEnd('/') + "/api/mudron/agent/jobs/" + Uri.EscapeDataString(captureOrderId) + "/complete";
                        int[] retryDelaysMs = new int[] { 0, 500, 1500, 3000 };
                        for (int attempt = 0; attempt < retryDelaysMs.Length; attempt++)
                        {
                            if (retryDelaysMs[attempt] > 0) Thread.Sleep(retryDelaysMs[attempt]);
                            string completeErr;
                            Dictionary<string, object> doneResp = MudronApi.PostJson(
                                completeUrl,
                                donePayload,
                                Config.deviceId,
                                Config.deviceToken,
                                out completeErr
                            );
                            if (doneResp != null) break;
                        }
                    }
                    finally
                    {
                        lock (activeOrderIds)
                        {
                            activeOrderIds.Remove(captureOrderId);
                            if (ok)
                            {
                                failedCooldownUntil.Remove(captureOrderId);
                            }
                            else
                            {
                                failedCooldownUntil[captureOrderId] = DateTime.UtcNow.AddSeconds(20);
                            }
                        }
                    }
                });
            }
            return dispatchedAny;
        }

        private static string GetString(Dictionary<string, object> d, string key)
        {
            if (d.ContainsKey(key) && d[key] != null) return Convert.ToString(d[key]);
            return "";
        }

        private static int GetInt(Dictionary<string, object> d, string key, int fallback)
        {
            if (!d.ContainsKey(key) || d[key] == null) return fallback;
            int v;
            if (int.TryParse(Convert.ToString(d[key]), out v)) return v;
            return fallback;
        }

        private void ExitAgent()
        {
            stopRequested = true;
            tray.Visible = false;
            Application.Exit();
        }
    }

    internal static class Program
    {
        private static Mutex appMutex;

        [STAThread]
        private static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            bool isUninstall = false;
            bool isSilent = false;
            if (args != null)
            {
                foreach (string a in args)
                {
                    if (string.Equals(a, "--uninstall", StringComparison.OrdinalIgnoreCase)) isUninstall = true;
                    if (string.Equals(a, "--silent", StringComparison.OrdinalIgnoreCase)) isSilent = true;
                }
            }

            if (isUninstall)
            {
                DialogResult res = MessageBox.Show(
                    "Remove Mudron Print Agent from Desktop, Start Menu, and Task Manager Startup?",
                    "Uninstall Mudron Print Agent",
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Question
                );
                if (res == DialogResult.Yes)
                {
                    SystemIntegration.RemovePermanentInstall();
                    MessageBox.Show("Mudron Print Agent auto-start & shortcuts removed.", "Mudron Print Agent", MessageBoxButtons.OK, MessageBoxIcon.Information);
                }
                return;
            }

            bool createdNew = false;
            appMutex = new Mutex(true, @"Global\NextStudioMudronAgentExeMutex", out createdNew);
            if (!createdNew)
            {
                if (!isSilent)
                {
                    MessageBox.Show(
                        "Mudron Print Agent is already running in the system tray (bottom-right near clock).",
                        "Mudron Print Agent",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Information
                    );
                }
                return;
            }

            try
            {
                Application.Run(new AgentContext(isSilent));
            }
            finally
            {
                try { if (appMutex != null) appMutex.ReleaseMutex(); } catch { }
            }
        }
    }
}
