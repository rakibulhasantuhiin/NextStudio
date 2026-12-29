import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  ChevronDown,
  Download,
  FileDown,
  FolderUp,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Moon,
  MoreHorizontal,
  Printer,
  Redo2,
  RotateCcw,
  Save,
  Sun,
  Undo2,
} from 'lucide-react';
import { StudioMode } from '../types';
import { translations } from '../utils/translations';
import { PWAInstallButton } from './PWAInstallButton';
import { ClayIconBubble, StudioServiceIcon } from './ui/StudioIcons';
import { ClayIcon } from './ui/ClayIcons';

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
  onOpenCustomDownload?: () => void;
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
  onOpenCustomDownload,
}) => {
  const t = translations[lang];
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
    labelEn: string;
    labelBn: string;
    shortEn: string;
    shortBn: string;
  }[] = [
    {
      id: 'custom',
      labelEn: 'Custom',
      labelBn: 'কাস্টম',
      shortEn: 'Custom',
      shortBn: 'কাস্টম',
    },
    {
      id: 'mudron',
      labelEn: 'Mudron',
      labelBn: 'মুদ্রণ',
      shortEn: 'Mudron',
      shortBn: 'মুদ্রণ',
    },
    {
      id: 'photo-editor',
      labelEn: 'AI Photo Editor',
      labelBn: 'ফটো এডিটর',
      shortEn: 'Photo Editor',
      shortBn: 'ফটো এডিটর',
    },
    {
      id: 'passport',
      labelEn: 'Manual Studio',
      labelBn: 'ম্যানুয়াল এডিটর',
      shortEn: 'Passport',
      shortBn: 'ম্যানুয়াল',
    },
    {
      id: 'bg-remover',
      labelEn: 'Remove BG',
      labelBn: 'ব্যাকগ্রাউন্ড রিমুভ',
      shortEn: 'Remove BG',
      shortBn: 'রিমোভ বিজি',
    },
    {
      id: 'photoprint',
      labelEn: 'Studio Print',
      labelBn: 'স্টুডিও এডিটর',
      shortEn: 'Studio Print',
      shortBn: 'স্টুডিও',
    },
    {
      id: 'nid',
      labelEn: 'NID Card',
      labelBn: 'এনআইডি কার্ড',
      shortEn: 'NID Card',
      shortBn: 'এনআইডি',
    },
    {
      id: 'lamination',
      labelEn: 'Laminate ID',
      labelBn: 'লেমিনেটিং',
      shortEn: 'Laminate',
      shortBn: 'লেমিনেটিং',
    },
    {
      id: 'document',
      labelEn: 'My Files & Print',
      labelBn: 'আমার ফাইল',
      shortEn: 'Files',
      shortBn: 'আমার ফাইল',
    },
    {
      id: 'cv',
      labelEn: 'Job & CV Maker',
      labelBn: 'চাকরি ও সিভি',
      shortEn: 'CV Maker',
      shortBn: 'চাকরি',
    },
    {
      id: 'readydocs',
      labelEn: 'Ready Docs',
      labelBn: 'রেডি কাগজ',
      shortEn: 'Docs',
      shortBn: 'রেডি কাগজ',
    },
    {
      id: 'tools',
      labelEn: 'Studio Tools',
      labelBn: 'সহজটুলস',
      shortEn: 'Tools',
      shortBn: 'সহজটুলস',
    },
  ];

  const activeModeObj = navModes.find((m) => m.id === mode) || navModes[0];

  return (
    <header className="no-print sticky top-0 z-40 canva-topbar-gradient text-slate-900 dark:text-slate-100 transition-colors">
      {/* Shared Hidden Backup File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* MOBILE-ONLY 2-TIER HEADER (< lg screens ONLY) */}
      <div className="lg:hidden flex flex-col w-full">
        <div className="w-full px-3 h-12 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 shrink-0 min-w-0">
            <button
              type="button"
              onClick={() => setMode('photo-editor')}
              className="w-7 h-7 rounded-xl bg-gradient-to-b from-[#3B82F6] to-[#2563EB] hover:brightness-105 text-white flex items-center justify-center shrink-0 cursor-pointer shadow-[0_3px_10px_-2px_rgba(37,99,235,0.48),inset_0_1px_0_rgba(255,255,255,0.3)] font-extrabold text-xs transition"
              aria-label="NextStudio Home"
            >
              Ns
            </button>
            <span className="text-[15px] font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              {lang === 'bn' ? 'নেক্সট স্টুডিও' : 'NextStudio'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton lang={lang} />

            {/* Undo / Redo */}
            <div className="flex items-center gap-0.5 bg-[#F4F7FC] dark:bg-slate-800 border border-[#E4EBF5] dark:border-slate-700 p-0.5 rounded-full shrink-0">
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                className="p-1 rounded-full hover:bg-blue-50 dark:hover:bg-slate-700 active:scale-95 disabled:opacity-35 transition cursor-pointer"
                aria-label={lang === 'bn' ? 'পূর্বের অবস্থা' : 'Undo'}
              >
                <ClayIcon name="undo" className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                className="p-1 rounded-full hover:bg-blue-50 dark:hover:bg-slate-700 active:scale-95 disabled:opacity-35 transition cursor-pointer"
                aria-label={lang === 'bn' ? 'পুনরায় ফিরিয়ে আনুন' : 'Redo'}
              >
                <ClayIcon name="redo" className="w-4 h-4" />
              </button>
            </div>

            {/* Export Trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  if (mode === 'custom' && onOpenCustomDownload) {
                    onOpenCustomDownload();
                  } else {
                    setMobileMenu((v) => (v === 'download' ? 'none' : 'download'));
                  }
                }}
                disabled={isProcessing}
                className="bg-[#F4F7FC] dark:bg-slate-800 border border-[#E4EBF5] dark:border-slate-700 hover:border-blue-400 p-1.5 rounded-full active:scale-95 disabled:opacity-60 cursor-pointer flex items-center gap-0.5 transition"
                aria-label={lang === 'bn' ? 'ডাউনলোড' : 'Export'}
              >
                {isProcessing ? (
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                ) : (
                  <ClayIcon name="download" className="w-4.5 h-4.5" />
                )}
              </button>

              {mobileMenu === 'download' && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setMobileMenu('none')}
                  />
                  <div className="glass-dropdown studio-dropdown-enter absolute right-0 mt-2 w-60 max-w-[calc(100vw-1.5rem)] rounded-2xl py-1.5 z-40 text-slate-800 dark:text-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenu('none');
                        onDownloadPdf();
                      }}
                      className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-blue-50/80 dark:hover:bg-slate-800 flex items-center gap-3 cursor-pointer"
                    >
                      <ClayIcon name="file-pdf" className="w-6 h-6 shrink-0" />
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
                      className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-blue-50/80 dark:hover:bg-slate-800 flex items-center gap-3 cursor-pointer"
                    >
                      <ClayIcon name="image" className="w-6 h-6 shrink-0" />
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
                      className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-blue-50/80 dark:hover:bg-slate-800 flex items-center gap-3 cursor-pointer"
                    >
                      <ClayIcon name="image" className="w-6 h-6 shrink-0" />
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
              className="bg-[#F4F7FC] dark:bg-slate-800 border border-[#E4EBF5] dark:border-slate-700 hover:border-blue-400 p-1.5 rounded-full active:scale-95 cursor-pointer shrink-0 transition"
              aria-label="Toggle Light / Dark Theme"
            >
              {theme === 'dark' ? (
                <ClayIcon name="sun" className="w-4.5 h-4.5" />
              ) : (
                <ClayIcon name="moon" className="w-4.5 h-4.5" />
              )}
            </button>

            {/* Language Switcher */}
            <button
              type="button"
              onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
              className="bg-[#F4F7FC] dark:bg-slate-800 border border-[#E4EBF5] dark:border-slate-700 hover:border-blue-400 pl-1.5 pr-2.5 py-1 rounded-full text-slate-900 dark:text-slate-100 text-[11px] font-bold active:scale-95 cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 transition"
              aria-label="Toggle Language"
            >
              <ClayIcon name="globe" className="w-4.5 h-4.5 shrink-0" />
              <span>{lang === 'bn' ? 'EN' : 'বাংলা'}</span>
            </button>

            {/* More Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setMobileMenu((v) => (v === 'more' ? 'none' : 'more'))}
                className="bg-[#F4F7FC] dark:bg-slate-800 border border-[#E4EBF5] dark:border-slate-700 hover:border-blue-400 p-1.5 rounded-full active:scale-95 cursor-pointer shrink-0 transition"
                aria-label="More Options"
              >
                <ClayIcon name="more" className="w-4.5 h-4.5" />
              </button>

              {mobileMenu === 'more' && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setMobileMenu('none')}
                  />
                  <div className="glass-dropdown studio-dropdown-enter absolute right-0 mt-2 w-56 max-w-[calc(100vw-1.5rem)] rounded-2xl py-1.5 z-40 text-xs text-slate-800 dark:text-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenu('none');
                        onExportJson();
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-blue-50/80 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <ClayIcon name="save" className="w-5 h-5 shrink-0" />
                      <span>{lang === 'bn' ? 'প্রজেক্ট ব্যাকআপ সেভ (JSON)' : 'Save Project Backup (JSON)'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenu('none');
                        fileInputRef.current?.click();
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-blue-50/80 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <ClayIcon name="folder-open" className="w-5 h-5 shrink-0" />
                      <span>{lang === 'bn' ? 'ব্যাকআপ লোড করুন' : 'Open Project Backup'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenu('none');
                        onOpenShortcuts();
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-blue-50/80 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <ClayIcon name="help" className="w-5 h-5 shrink-0" />
                      <span>{lang === 'bn' ? 'কিবোর্ড শর্টকাট (?)' : 'Keyboard Shortcuts (?)'}</span>
                    </button>
                    <div className="h-px bg-[#E6EDF7] dark:bg-slate-800 my-1" />
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenu('none');
                        onReset();
                      }}
                      className="w-full text-left px-3.5 py-2.5 text-red-600 dark:text-red-400 hover:bg-red-500/10 flex items-center gap-2.5 cursor-pointer font-medium"
                    >
                      <ClayIcon name="reset" className="w-5 h-5 shrink-0" />
                      <span>{lang === 'bn' ? 'সবকিছু রিসেট করুন' : 'Reset Workspace'}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Tier 2: Full-Width Scrollable Studio Mode Rail with 3D Clay Oval Bubbles */}
        <nav
          aria-label="Mobile workspace modes"
          className="w-full px-2.5 pb-2 pt-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-[#E6EDF7] dark:border-slate-800"
        >
          {navModes.map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                className={`group relative flex flex-col items-center gap-1 px-2 py-1 rounded-2xl text-[10.5px] font-bold transition-colors duration-150 active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-[#1D4ED8] dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobileStudioTabBg"
                    transition={{ type: 'spring', stiffness: 520, damping: 38, mass: 0.55 }}
                    className="absolute inset-0 rounded-2xl bg-[#EEF4FF] dark:bg-blue-950/50 border border-[#C7DCFD] dark:border-blue-800/70"
                    aria-hidden="true"
                  />
                )}
                <ClayIconBubble size="sm" active={active} className="relative z-10">
                  <StudioServiceIcon mode={item.id} className="w-5 h-5" />
                </ClayIconBubble>
                <span className="relative z-10 leading-none">{lang === 'bn' ? item.shortBn : item.shortEn}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* DESKTOP SINGLE-ROW STUDIO TOPBAR (lg: and above — Left Vertical Rail holds Service Tabs) */}
      <div className="hidden lg:flex w-full px-3.5 h-14 items-center justify-between gap-4">
        {/* Zone 1: Brand + Resize + Undo/Redo */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMode('photo-editor')}
            className="flex items-center gap-2.5 px-1.5 py-1 rounded-2xl hover:bg-[#F0F4FC] dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
            title="NextStudio"
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-b from-[#3B82F6] to-[#2563EB] text-white flex items-center justify-center font-extrabold text-sm shadow-[0_4px_12px_-3px_rgba(37,99,235,0.52),inset_0_1px_0_rgba(255,255,255,0.3)] shrink-0">
              Ns
            </div>
            <span className="text-[15px] font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              {lang === 'bn' ? 'নেক্সট স্টুডিও' : 'NextStudio'}
            </span>
          </button>

          <div className="h-5 w-px bg-[#E6EDF7] dark:bg-slate-700 mx-1" />

          {/* Resize Shortcut */}
          {onResizeClick && mode !== 'tools' && mode !== 'photo-editor' && mode !== 'bg-remover' && mode !== 'mudron' && (
            <button
              type="button"
              onClick={onResizeClick}
              className="pl-1.5 pr-2.5 py-1 rounded-full bg-[#F4F7FC] dark:bg-slate-800 border border-[#E4EBF5] dark:border-slate-700 hover:border-blue-400 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              title={lang === 'bn' ? 'পেপার ও ছবির সাইজ পরিবর্তন করুন' : 'Resize Paper & Photo Dimensions'}
            >
              <ClayIcon name="resize" className="w-5 h-5 shrink-0" />
              <span className="hidden xl:inline">{lang === 'bn' ? 'রিসাইজ' : 'Resize'}</span>
            </button>
          )}

          {/* Undo / Redo / Saved Check */}
          <div className="flex items-center gap-0.5 shrink-0 bg-[#F4F7FC] dark:bg-slate-800 border border-[#E4EBF5] dark:border-slate-700 rounded-full p-0.5">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              className="p-1 rounded-full hover:bg-white dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
              title={lang === 'bn' ? 'পূর্বের অবস্থা (Ctrl + Z)' : 'Undo (Ctrl + Z)'}
              aria-label={lang === 'bn' ? 'পূর্বের অবস্থা (Ctrl + Z)' : 'Undo (Ctrl + Z)'}
            >
              <ClayIcon name="undo" className="w-4.5 h-4.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              className="p-1 rounded-full hover:bg-white dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
              title={lang === 'bn' ? 'পুনরায় ফিরিয়ে আনুন (Ctrl + Y)' : 'Redo (Ctrl + Y)'}
              aria-label={lang === 'bn' ? 'পুনরায় ফিরিয়ে আনুন (Ctrl + Y)' : 'Redo (Ctrl + Y)'}
            >
              <ClayIcon name="redo" className="w-4.5 h-4.5" />
            </button>
            <span
              className="hidden 2xl:inline-flex items-center justify-center p-0.5 pr-1"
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
              <ClayIcon name="check" className={`w-4.5 h-4.5 ${isSaved ? 'opacity-100' : 'opacity-40'}`} />
            </span>
          </div>
        </div>

        {/* Zone 2: Active Mode Breadcrumb Pill with Soft 3D Clay Icon */}
        <div className="flex-1 flex items-center justify-center min-w-0">
          <div className="flex items-center gap-2 pl-1.5 pr-3.5 py-1 rounded-full bg-[#F0F4FC] dark:bg-slate-800/90 border border-[#E2EAF6] dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-none">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-white dark:bg-slate-900/80 shadow-xs">
              <StudioServiceIcon mode={activeModeObj.id} className="w-4.5 h-4.5 shrink-0" />
            </span>
            <span>{lang === 'bn' ? activeModeObj.labelBn : activeModeObj.labelEn}</span>
          </div>
        </div>

        {/* Zone 3: Utilities + Primary Cobalt Print CTA */}
        <div className="flex items-center gap-1.5 shrink-0">
          <PWAInstallButton lang={lang} />

          {/* Theme Switcher */}
          <button
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="bg-[#F4F7FC] dark:bg-slate-800 border border-[#E4EBF5] dark:border-slate-700 hover:border-blue-400 p-1.5 rounded-full cursor-pointer shrink-0 transition"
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
              <ClayIcon name="sun" className="w-5 h-5" />
            ) : (
              <ClayIcon name="moon" className="w-5 h-5" />
            )}
          </button>

          {/* Language Switcher */}
          <button
            type="button"
            onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
            className="bg-[#F4F7FC] dark:bg-slate-800 border border-[#E4EBF5] dark:border-slate-700 hover:border-blue-400 pl-1.5 pr-3 py-1 rounded-full text-slate-900 dark:text-slate-100 text-xs font-bold cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
            title={lang === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
          >
            <ClayIcon name="globe" className="w-5 h-5 shrink-0" />
            <span>{lang === 'bn' ? 'EN' : 'বাংলা'}</span>
          </button>

          {/* Export Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                if (mode === 'custom' && onOpenCustomDownload) {
                  onOpenCustomDownload();
                } else {
                  setShowDownloadMenu((v) => !v);
                }
              }}
              disabled={isProcessing}
              className="bg-[#EEF3FA] hover:bg-[#E2ECFB] dark:bg-slate-800 dark:hover:bg-slate-700 border border-[#DCE6F5] dark:border-slate-700 flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full text-slate-800 dark:text-white font-bold text-xs disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0 transition"
            >
              {isProcessing ? (
                <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
              ) : (
                <ClayIcon name="download" className="w-5 h-5 shrink-0" />
              )}
              <span className="hidden xl:inline">{lang === 'bn' ? 'ডাউনলোড' : 'Export'}</span>
              <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
            </button>

            {showDownloadMenu && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setShowDownloadMenu(false)}
                />
                <div className="glass-dropdown studio-dropdown-enter absolute right-0 mt-2 w-64 rounded-2xl py-1.5 z-40 text-slate-800 dark:text-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDownloadMenu(false);
                      onDownloadPdf();
                    }}
                    className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-blue-50/80 dark:hover:bg-slate-800 flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <ClayIcon name="file-pdf" className="w-6 h-6 shrink-0" />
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
                    className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-blue-50/80 dark:hover:bg-slate-800 flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <ClayIcon name="image" className="w-6 h-6 shrink-0" />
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
                    className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-blue-50/80 dark:hover:bg-slate-800 flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <ClayIcon name="image" className="w-6 h-6 shrink-0" />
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

          {/* Primary Cobalt Action CTA ("Print") with 3D Clay Printer */}
          <button
            type="button"
            onClick={onPrint}
            disabled={isProcessing}
            className="glass-btn-primary text-white flex items-center gap-1.5 pl-1.5 pr-3.5 py-1 rounded-full font-bold text-xs disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            title={lang === 'bn' ? 'সরাসরি প্রিন্ট (Ctrl + P)' : 'Direct Print (Ctrl + P)'}
          >
            <span className="w-6 h-6 rounded-full bg-white/95 shadow-xs flex items-center justify-center shrink-0">
              <ClayIcon name="print" className="w-4.5 h-4.5" />
            </span>
            <span>{lang === 'bn' ? 'প্রিন্ট করুন' : 'Print'}</span>
          </button>

          {/* More Utilities Menu (3D Clay 3-dot orbs) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowMoreMenu((v) => !v)}
              className="bg-[#F4F7FC] dark:bg-slate-800 border border-[#E4EBF5] dark:border-slate-700 hover:border-blue-400 p-1.5 rounded-full cursor-pointer shrink-0 transition"
              title={lang === 'bn' ? 'আরও অপশন' : 'More Options'}
              aria-label="More Options"
            >
              <ClayIcon name="more" className="w-5 h-5" />
            </button>

            {showMoreMenu && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setShowMoreMenu(false)}
                />
                <div className="glass-dropdown studio-dropdown-enter absolute right-0 mt-2 w-56 rounded-2xl py-1.5 z-40 text-xs text-slate-800 dark:text-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      onExportJson();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-blue-50/80 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer transition-colors"
                  >
                    <ClayIcon name="save" className="w-5 h-5 shrink-0" />
                    <span>{lang === 'bn' ? 'প্রজেক্ট ব্যাকআপ সেভ (JSON)' : 'Save Project Backup (JSON)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      fileInputRef.current?.click();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-blue-50/80 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer transition-colors"
                  >
                    <ClayIcon name="folder-open" className="w-5 h-5 shrink-0" />
                    <span>{lang === 'bn' ? 'ব্যাকআপ লোড করুন' : 'Open Project Backup'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      onOpenShortcuts();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-blue-50/80 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer transition-colors"
                  >
                    <ClayIcon name="help" className="w-5 h-5 shrink-0" />
                    <span>{lang === 'bn' ? 'কিবোর্ড শর্টকাট (?)' : 'Keyboard Shortcuts (?)'}</span>
                  </button>
                  <div className="h-px bg-[#E6EDF7] dark:bg-slate-800 my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      onReset();
                    }}
                    className="w-full text-left px-3.5 py-2 text-red-600 dark:text-red-400 hover:bg-red-500/10 flex items-center gap-2.5 cursor-pointer font-medium transition-colors"
                  >
                    <ClayIcon name="reset" className="w-5 h-5 shrink-0" />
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
