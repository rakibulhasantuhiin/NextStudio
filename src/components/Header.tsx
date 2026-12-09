import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Camera,
  CheckCircle2,
  ChevronDown,
  Columns2,
  CreditCard,
  Download,
  FileDown,
  Files,
  FileText,
  FolderUp,
  Globe,
  HelpCircle,
  Home,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  Moon,
  MoreHorizontal,
  Printer,
  Redo2,
  RotateCcw,
  Save,
  ScrollText,
  Sparkles,
  Sun,
  Undo2,
} from 'lucide-react';
import { StudioMode } from '../types';
import { translations } from '../utils/translations';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  mode: StudioMode;
  setMode: (mode: StudioMode) => void;
  lang: 'bn' | 'en';
  setLang: (lang: 'bn' | 'en') => void;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
  onOpenShortcuts: () => void;
  onResizeClick?: () => void;
  isSaved: boolean;
  onPrint: () => void;
  onDownloadPdf: () => void;
  onDownloadPng: () => void;
  onDownloadJpg: () => void;
  onReset: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  zoom: number;
  setZoom: (updater: (prev: number) => number) => void;
  onFitZoom: () => void;
  isProcessing?: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  mode,
  setMode,
  lang,
  setLang,
  theme,
  setTheme,
  onOpenShortcuts,
  onResizeClick,
  isSaved,
  onPrint,
  onDownloadPdf,
  onDownloadPng,
  onDownloadJpg,
  onReset,
  onExportJson,
  onImportJson,
  isProcessing = false,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}) => {
  const t = translations[lang];
  const [showFileMenu, setShowFileMenu] = useState(false);
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [mobileMenu, setMobileMenu] = useState<'none' | 'download' | 'more'>('none');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onImportJson(e.target.files[0]);
      e.target.value = '';
    }
  };

  const navModes: {
    id: StudioMode;
    icon: React.ReactNode;
    labelEn: string;
    labelBn: string;
    shortEn: string;
    shortBn: string;
  }[] = [
    {
      id: 'custom',
      icon: <Sparkles className="w-3.5 h-3.5 shrink-0" />,
      labelEn: 'Custom',
      labelBn: 'কাস্টম',
      shortEn: 'Custom',
      shortBn: 'কাস্টম',
    },
    {
      id: 'passport',
      icon: <Camera className="w-3.5 h-3.5 shrink-0" />,
      labelEn: 'Passport',
      labelBn: 'পাসপোর্ট',
      shortEn: 'Passport',
      shortBn: 'পাসপোর্ট',
    },
    {
      id: 'photoprint',
      icon: <ImageIcon className="w-3.5 h-3.5 shrink-0" />,
      labelEn: 'Photo Print',
      labelBn: 'ছবি প্রিন্ট',
      shortEn: 'Photos',
      shortBn: 'ছবি',
    },
    {
      id: 'nid',
      icon: <CreditCard className="w-3.5 h-3.5 shrink-0" />,
      labelEn: 'NID Card',
      labelBn: 'এনআইডি',
      shortEn: 'NID',
      shortBn: 'এনআইডি',
    },
    {
      id: 'lamination',
      icon: <Columns2 className="w-3.5 h-3.5 shrink-0" />,
      labelEn: 'Laminate ID',
      labelBn: 'লেমিনেটিং কার্ড',
      shortEn: 'Laminate',
      shortBn: 'লেমিনেটিং',
    },
    {
      id: 'document',
      icon: <FileText className="w-3.5 h-3.5 shrink-0" />,
      labelEn: 'Paper Print',
      labelBn: 'পেপার প্রিন্ট',
      shortEn: 'Paper',
      shortBn: 'পেপার',
    },
    {
      id: 'cv',
      icon: <ScrollText className="w-3.5 h-3.5 shrink-0" />,
      labelEn: 'CV Maker',
      labelBn: 'সিভি তৈরি',
      shortEn: 'CV',
      shortBn: 'সিভি',
    },
    {
      id: 'readydocs',
      icon: <Files className="w-3.5 h-3.5 shrink-0" />,
      labelEn: 'Ready Docs',
      labelBn: 'রেডিমেড কাগজ',
      shortEn: 'Docs',
      shortBn: 'কাগজ',
    },
    {
      id: 'tools',
      icon: <Layers className="w-3.5 h-3.5 shrink-0" />,
      labelEn: 'Image & PDF Tools',
      labelBn: 'ছবি ও PDF টুলস',
      shortEn: 'Tools',
      shortBn: 'টুলস',
    },
  ];

  const activeModeObj = navModes.find((m) => m.id === mode) || navModes[0];

  return (
    <header className="no-print sticky top-0 z-40 canva-topbar-gradient text-white transition-colors">
      {/* Shared Hidden Backup File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* MOBILE-ONLY 2-TIER CANVA HEADER (< lg screens ONLY) */}
      <div className="lg:hidden flex flex-col w-full">
        <div className="w-full px-3 h-12 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 shrink-0 min-w-0">
            <button
              type="button"
              onClick={() => setMode('passport')}
              className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="NextStudio Home"
            >
              <Home className="w-4 h-4 text-white" />
            </button>
            <span className="text-[15px] font-extrabold tracking-tight text-white whitespace-nowrap">
              NextStudio
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton lang={lang} />

            {/* Undo / Redo */}
            <div className="flex items-center gap-0.5 bg-white/15 p-0.5 rounded-lg shrink-0">
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                className="p-1.5 rounded-md text-white hover:bg-white/15 active:scale-95 disabled:opacity-35 transition cursor-pointer"
                aria-label={lang === 'bn' ? 'পূর্বের অবস্থা' : 'Undo'}
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                className="p-1.5 rounded-md text-white hover:bg-white/15 active:scale-95 disabled:opacity-35 transition cursor-pointer"
                aria-label={lang === 'bn' ? 'পুনরায় ফিরিয়ে আনুন' : 'Redo'}
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Export Trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setMobileMenu((v) => (v === 'download' ? 'none' : 'download'))}
                disabled={isProcessing}
                className="bg-white/15 hover:bg-white/25 p-2 rounded-lg text-white active:scale-95 disabled:opacity-60 cursor-pointer flex items-center gap-0.5"
                aria-label={lang === 'bn' ? 'ডাউনলোড' : 'Export'}
              >
                {isProcessing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
              </button>

              {mobileMenu === 'download' && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setMobileMenu('none')}
                  />
                  <div className="glass-dropdown studio-dropdown-enter absolute right-0 mt-2 w-60 max-w-[calc(100vw-1.5rem)] rounded-xl py-1.5 z-40 text-slate-800 dark:text-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenu('none');
                        onDownloadPdf();
                      }}
                      className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-3 cursor-pointer"
                    >
                      <FileDown className="w-4 h-4 text-[#7D2AE8] dark:text-violet-400 shrink-0" />
                      <div>
                        <div className="font-semibold">{t.downloadPdf}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {lang === 'en' ? 'Print-ready millimeter PDF' : 'প্রিন্ট রেডি PDF'}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenu('none');
                        onDownloadPng();
                      }}
                      className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-3 cursor-pointer"
                    >
                      <ImageIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <div>
                        <div className="font-semibold">{t.downloadPng}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {lang === 'en' ? 'High-resolution PNG' : 'হাই-রেজোলিউশন PNG'}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenu('none');
                        onDownloadJpg();
                      }}
                      className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-3 cursor-pointer"
                    >
                      <ImageIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <div>
                        <div className="font-semibold">{t.downloadJpg}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {lang === 'en' ? 'Studio print JPG' : 'স্টুডিও প্রিন্ট JPG'}
                        </div>
                      </div>
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Theme Switcher */}
            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="bg-white/15 hover:bg-white/25 p-2 rounded-lg text-white active:scale-95 cursor-pointer shrink-0"
              aria-label="Toggle Light / Dark Theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-300" />
              ) : (
                <Moon className="w-4 h-4 text-white" />
              )}
            </button>

            {/* Language Switcher */}
            <button
              type="button"
              onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
              className="bg-white/15 hover:bg-white/25 px-2 py-2 rounded-lg text-white text-[11px] font-bold active:scale-95 cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0"
              aria-label="Toggle Language"
            >
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'bn' ? 'EN' : 'বাং'}</span>
            </button>

            {/* More Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setMobileMenu((v) => (v === 'more' ? 'none' : 'more'))}
                className="bg-white/15 hover:bg-white/25 p-2 rounded-lg text-white active:scale-95 cursor-pointer shrink-0"
                aria-label="More Options"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {mobileMenu === 'more' && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setMobileMenu('none')}
                  />
                  <div className="glass-dropdown studio-dropdown-enter absolute right-0 mt-2 w-56 max-w-[calc(100vw-1.5rem)] rounded-xl py-1.5 z-40 text-xs text-slate-800 dark:text-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenu('none');
                        onExportJson();
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{lang === 'bn' ? 'প্রজেক্ট ব্যাকআপ সেভ (JSON)' : 'Save Project Backup (JSON)'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenu('none');
                        fileInputRef.current?.click();
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <FolderUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{lang === 'bn' ? 'ব্যাকআপ লোড করুন' : 'Open Project Backup'}</span>
                    </button>
                    <div className="h-px bg-slate-200 dark:bg-slate-700 my-1" />
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenu('none');
                        onReset();
                      }}
                      className="w-full text-left px-3.5 py-2.5 text-red-600 dark:text-red-400 hover:bg-red-500/10 flex items-center gap-2.5 cursor-pointer font-medium"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                      <span>{lang === 'bn' ? 'সবকিছু রিসেট করুন' : 'Reset Workspace'}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Tier 2: Full-Width Scrollable Studio Mode Rail */}
        <nav
          aria-label="Mobile workspace modes"
          className="w-full px-2.5 pb-2 pt-0.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-white/15"
        >
          {navModes.map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors duration-150 active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-[#7D2AE8]'
                    : 'bg-white/12 text-white hover:bg-white/20'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobileStudioTabBg"
                    transition={{ type: 'spring', stiffness: 520, damping: 38, mass: 0.55 }}
                    className="absolute inset-0 rounded-lg bg-white shadow-sm"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  {item.icon}
                  <span>{lang === 'bn' ? item.shortBn : item.shortEn}</span>
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* DESKTOP SINGLE-ROW CANVA TOPBAR (lg: and above) */}
      <div className="hidden lg:flex w-full px-3 h-13 items-center justify-between gap-2">
        {/* Zone 1: Canva Left Controls (Home, File, Resize, Undo/Redo, Saved) */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setMode('passport')}
            className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg hover:bg-white/15 transition cursor-pointer shrink-0"
            title="NextStudio"
          >
            <div className="w-7 h-7 rounded-lg bg-white/18 border border-white/25 flex items-center justify-center shrink-0">
              <Home className="w-4 h-4 text-white" />
            </div>
            <span className="hidden xl:inline text-[15px] font-extrabold tracking-tight text-white whitespace-nowrap">
              NextStudio
            </span>
          </button>

          {/* File Dropdown (Save / Open / Export / Shortcuts / Reset) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowFileMenu((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{lang === 'bn' ? 'ফাইল' : 'File'}</span>
              <ChevronDown className="w-3 h-3 opacity-80" />
            </button>

            {showFileMenu && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setShowFileMenu(false)}
                />
                <div className="glass-dropdown studio-dropdown-enter absolute left-0 mt-2 w-60 rounded-xl py-1.5 z-40 text-xs text-slate-800 dark:text-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onExportJson();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>{lang === 'bn' ? 'প্রজেক্ট ব্যাকআপ সেভ (JSON)' : 'Save Project Backup'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      fileInputRef.current?.click();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                  >
                    <FolderUp className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>{lang === 'bn' ? 'ব্যাকআপ লোড করুন' : 'Open Project Backup'}</span>
                  </button>
                  <div className="h-px bg-slate-200 dark:bg-slate-700 my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onDownloadPdf();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5 text-[#7D2AE8] dark:text-violet-400 shrink-0" />
                    <span>{t.downloadPdf}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onDownloadPng();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{t.downloadPng}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onDownloadJpg();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>{t.downloadJpg}</span>
                  </button>
                  <div className="h-px bg-slate-200 dark:bg-slate-700 my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onOpenShortcuts();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>{lang === 'bn' ? 'কিবোর্ড শর্টকাট (?)' : 'Keyboard Shortcuts'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFileMenu(false);
                      onReset();
                    }}
                    className="w-full text-left px-3.5 py-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-2.5 cursor-pointer font-medium"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span>{lang === 'bn' ? 'সবকিছু রিসেট করুন' : 'Reset Workspace'}</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Resize Shortcut (Canva "Resize" button) */}
          {onResizeClick && mode !== 'tools' && (
            <button
              type="button"
              onClick={onResizeClick}
              className="px-2.5 py-1.5 rounded-lg hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
              title={lang === 'bn' ? 'পেপার ও ছবির সাইজ পরিবর্তন করুন' : 'Resize Paper & Photo Dimensions'}
            >
              <Maximize2 className="w-3.5 h-3.5 opacity-90" />
              <span className="hidden xl:inline">{lang === 'bn' ? 'রিসাইজ' : 'Resize'}</span>
            </button>
          )}

          <div className="h-4 w-px bg-white/25 mx-1" />

          {/* Undo / Redo / Saved Check */}
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              className="p-1.5 rounded-lg text-white hover:bg-white/15 disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors cursor-pointer"
              title={lang === 'bn' ? 'পূর্বের অবস্থা (Ctrl + Z)' : 'Undo (Ctrl + Z)'}
              aria-label={lang === 'bn' ? 'পূর্বের অবস্থা (Ctrl + Z)' : 'Undo (Ctrl + Z)'}
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              className="p-1.5 rounded-lg text-white hover:bg-white/15 disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors cursor-pointer"
              title={lang === 'bn' ? 'পুনরায় ফিরিয়ে আনুন (Ctrl + Y)' : 'Redo (Ctrl + Y)'}
              aria-label={lang === 'bn' ? 'পুনরায় ফিরিয়ে আনুন (Ctrl + Y)' : 'Redo (Ctrl + Y)'}
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <span
              className="hidden 2xl:inline-flex items-center justify-center p-1.5 text-white/90"
              title={
                isSaved
                  ? lang === 'bn'
                    ? 'অটো-সেভ করা হয়েছে'
                    : 'All changes saved offline'
                  : lang === 'bn'
                  ? 'সেভ হচ্ছে...'
                  : 'Saving...'
              }
            >
              <CheckCircle2 className={`w-4 h-4 ${isSaved ? 'opacity-95' : 'opacity-45'}`} />
            </span>
          </div>
        </div>

        {/* Zone 2: Clean Open Canva Center Spacer (Mode tabs live in left vertical rail) */}
        <div className="flex-1" />

        {/* Zone 3: Right Canva Title + Utilities + Primary White Share/Print CTA */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hidden 2xl:inline-block text-xs font-semibold text-white/90 px-2 truncate max-w-[140px]">
            {lang === 'bn' ? activeModeObj.labelBn : activeModeObj.labelEn}
          </span>

          <PWAInstallButton lang={lang} />

          {/* Theme Switcher */}
          <button
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="bg-white/15 hover:bg-white/25 p-2 rounded-lg text-white cursor-pointer shrink-0 transition"
            title={
              theme === 'dark'
                ? lang === 'bn'
                  ? 'লাইট মোড'
                  : 'Switch to Light Mode'
                : lang === 'bn'
                ? 'ডার্ক মোড'
                : 'Switch to Dark Mode'
            }
            aria-label="Toggle Light / Dark Theme"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-300" />
            ) : (
              <Moon className="w-4 h-4 text-white" />
            )}
          </button>

          {/* Language Switcher */}
          <button
            type="button"
            onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
            className="bg-white/15 hover:bg-white/25 px-2.5 py-1.5 rounded-lg text-white text-xs font-bold cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 transition"
            title={lang === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'bn' ? 'EN' : 'বাং'}</span>
          </button>

          {/* Export Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowDownloadMenu((v) => !v)}
              disabled={isProcessing}
              className="bg-white/15 hover:bg-white/25 flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-white font-semibold text-xs disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0 transition"
            >
              {isProcessing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Download className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden xl:inline">{lang === 'bn' ? 'ডাউনলোড' : 'Export'}</span>
              <ChevronDown className="w-3 h-3 opacity-80 shrink-0" />
            </button>

            {showDownloadMenu && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setShowDownloadMenu(false)}
                />
                <div className="glass-dropdown studio-dropdown-enter absolute right-0 mt-2 w-64 rounded-xl py-1.5 z-40 text-slate-800 dark:text-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDownloadMenu(false);
                      onDownloadPdf();
                    }}
                    className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <FileDown className="w-4 h-4 text-[#7D2AE8] dark:text-violet-400 shrink-0" />
                    <div>
                      <div className="font-semibold">{t.downloadPdf}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {lang === 'en' ? 'Exact millimeter print-ready PDF' : 'সঠিক মিলিমিটার সাইজের প্রিন্ট রেডি PDF'}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDownloadMenu(false);
                      onDownloadPng();
                    }}
                    className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div>
                      <div className="font-semibold">{t.downloadPng}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {lang === 'en' ? 'Lossless crisp high-resolution PNG' : 'সর্বোচ্চ শার্প হাই-রেজোলিউশন PNG'}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDownloadMenu(false);
                      onDownloadJpg();
                    }}
                    className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <div>
                      <div className="font-semibold">{t.downloadJpg}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {lang === 'en' ? 'Photo lab standard JPG sheet' : 'ল্যাব ও স্টুডিও প্রিন্ট JPG ফরম্যাট'}
                      </div>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Primary Canva-Style High-Contrast White Action CTA ("Print") */}
          <button
            type="button"
            onClick={onPrint}
            disabled={isProcessing}
            className="bg-white hover:bg-slate-50 text-slate-900 shadow-sm flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold text-xs disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 transition"
            title={lang === 'bn' ? 'সরাসরি প্রিন্ট (Ctrl + P)' : 'Direct Print (Ctrl + P)'}
          >
            <Printer className="w-3.5 h-3.5 text-[#7D2AE8] shrink-0" />
            <span>{lang === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
          </button>

          {/* More Utilities Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowMoreMenu((v) => !v)}
              className="bg-white/15 hover:bg-white/25 p-1.5 rounded-lg text-white cursor-pointer shrink-0 transition"
              title={lang === 'bn' ? 'আরও অপশন' : 'More Options'}
              aria-label="More Options"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {showMoreMenu && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setShowMoreMenu(false)}
                />
                <div className="glass-dropdown studio-dropdown-enter absolute right-0 mt-2 w-56 rounded-xl py-1.5 z-40 text-xs text-slate-800 dark:text-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      onExportJson();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer transition-colors"
                  >
                    <Save className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{lang === 'bn' ? 'প্রজেক্ট ব্যাকআপ সেভ (JSON)' : 'Save Project Backup (JSON)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      fileInputRef.current?.click();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer transition-colors"
                  >
                    <FolderUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{lang === 'bn' ? 'ব্যাকআপ লোড করুন' : 'Open Project Backup'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      onOpenShortcuts();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer transition-colors"
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{lang === 'bn' ? 'কিবোর্ড শর্টকাট (?)' : 'Keyboard Shortcuts (?)'}</span>
                  </button>
                  <div className="h-px bg-slate-200 dark:bg-slate-700 my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      onReset();
                    }}
                    className="w-full text-left px-3.5 py-2 text-red-600 dark:text-red-400 hover:bg-red-500/10 flex items-center gap-2.5 cursor-pointer font-medium transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span>{lang === 'bn' ? 'সবকিছু রিসেট করুন' : 'Reset Workspace'}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
