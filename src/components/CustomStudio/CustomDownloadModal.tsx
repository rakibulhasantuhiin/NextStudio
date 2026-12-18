import React, { useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  Download,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  Film,
  Loader2,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CustomDownloadFileType,
  CustomDownloadQualityMode,
  CustomDownloadSettings,
} from '../../types';
import { resolveTargetPageIndexes } from '../../utils/customStudioExport';

interface CustomDownloadModalProps {
  isOpen: boolean;
  lang: 'bn' | 'en';
  settings: CustomDownloadSettings;
  onUpdateSettings: (next: CustomDownloadSettings) => void;
  canvasWidthPx: number;
  canvasHeightPx: number;
  totalPages: number;
  activePageNumber: number;
  isProcessing: boolean;
  progressText?: string;
  onClose: () => void;
  onDownload: () => void;
  onPrintPages: (pageIndexes: number[]) => void;
}

const FILE_TYPE_OPTIONS: {
  id: CustomDownloadFileType;
  label: string;
  subEn: string;
  subBn: string;
  suggested?: boolean;
  supportsTransparency: boolean;
}[] = [
  {
    id: 'png',
    label: 'PNG',
    subEn: 'High quality crisp image',
    subBn: 'সর্বোচ্চ মানের স্পষ্ট ছবি',
    suggested: true,
    supportsTransparency: true,
  },
  {
    id: 'jpg',
    label: 'JPG',
    subEn: 'Best for sharing & photo lab',
    subBn: 'শেয়ারিং ও প্রিন্টের জন্য সেরা',
    supportsTransparency: false,
  },
  {
    id: 'pdf',
    label: 'PDF Standard / Print',
    subEn: 'Best for printing & documents',
    subBn: 'প্রিন্টিং ও ডকুমেন্টের জন্য',
    supportsTransparency: false,
  },
  {
    id: 'svg',
    label: 'SVG',
    subEn: 'Sharp scalable vector graphic',
    subBn: 'ভেক্টর গ্রাফিক (অসীম জুম)',
    supportsTransparency: true,
  },
  {
    id: 'webp',
    label: 'WebP',
    subEn: 'Compact modern web image',
    subBn: 'কম সাইজের আধুনিক ওয়েব ছবি',
    supportsTransparency: true,
  },
  {
    id: 'gif',
    label: 'GIF',
    subEn: 'Animated clip / multi-page loop',
    subBn: 'অ্যানিমেটেড ক্লিপ / স্লাইড GIF',
    supportsTransparency: true,
  },
  {
    id: 'mp4',
    label: 'MP4 video',
    subEn: 'High quality video export',
    subBn: 'হাই-কোয়ালিটি ভিডিও ফরম্যাট',
    supportsTransparency: false,
  },
  {
    id: 'pptx',
    label: 'PPTX',
    subEn: 'Microsoft PowerPoint slides',
    subBn: 'পাওয়ারপয়েন্ট প্রেজেন্টেশন স্লাইড',
    supportsTransparency: true,
  },
];

export const CustomDownloadModal: React.FC<CustomDownloadModalProps> = ({
  isOpen,
  lang,
  settings,
  onUpdateSettings,
  canvasWidthPx,
  canvasHeightPx,
  totalPages,
  activePageNumber,
  isProcessing,
  progressText = '',
  onClose,
  onDownload,
  onPrintPages,
}) => {
  const [showFileDropdown, setShowFileDropdown] = useState(false);

  if (!isOpen) return null;

  const activeTypeObj =
    FILE_TYPE_OPTIONS.find((f) => f.id === settings.fileType) || FILE_TYPE_OPTIONS[0];
  const outW = Math.max(10, Math.round(canvasWidthPx * settings.scaleMultiplier));
  const outH = Math.max(10, Math.round(canvasHeightPx * settings.scaleMultiplier));
  const targetIdxs = resolveTargetPageIndexes(
    settings,
    Math.max(1, totalPages),
    Math.max(0, activePageNumber - 1)
  );

  const renderTypeIcon = (id: CustomDownloadFileType) => {
    switch (id) {
      case 'pdf':
        return <FileText className="w-4 h-4 text-[#D97706]" />;
      case 'svg':
        return <FileCode2 className="w-4 h-4 text-emerald-600" />;
      case 'mp4':
      case 'gif':
        return <Film className="w-4 h-4 text-sky-600" />;
      case 'pptx':
        return <FileSpreadsheet className="w-4 h-4 text-orange-600" />;
      default:
        return <FileImage className="w-4 h-4 text-[#E58D00]" />;
    }
  };

  const isMultiFileFormat =
    settings.fileType === 'png' ||
    settings.fileType === 'jpg' ||
    settings.fileType === 'webp' ||
    settings.fileType === 'svg';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[400px] rounded-2xl bg-[#FFFFFF] dark:bg-slate-900 border border-[#E7E0D3] dark:border-slate-700 shadow-2xl overflow-visible text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="px-5 py-3.5 border-b border-[#EFEAE0] dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 -ml-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h2 className="text-base font-extrabold tracking-tight">
              {lang === 'bn' ? 'ডাউনলোড ও প্রিন্ট' : 'Download'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
          {/* 1. File type selector */}
          <div className="space-y-1.5 relative">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
              {lang === 'bn' ? 'ফাইল টাইপ' : 'File type'}
            </label>
            <button
              type="button"
              onClick={() => setShowFileDropdown((v) => !v)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D8D0C2] dark:border-slate-700 bg-[#FAF7F2] dark:bg-slate-800 hover:border-[#E58D00] flex items-center justify-between gap-2 text-left cursor-pointer transition"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {renderTypeIcon(activeTypeObj.id)}
                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {activeTypeObj.label}
                </span>
                {activeTypeObj.suggested && (
                  <span className="px-2 py-0.5 rounded-md bg-[#E58D00] text-white text-[10px] font-bold shrink-0">
                    {lang === 'bn' ? 'প্রস্তাবিত' : 'Suggested'}
                  </span>
                )}
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-500 transition-transform ${
                  showFileDropdown ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showFileDropdown && (
              <div className="glass-dropdown absolute left-0 right-0 top-full mt-1.5 rounded-xl py-1.5 z-50 max-h-64 overflow-y-auto shadow-xl">
                {FILE_TYPE_OPTIONS.map((opt) => {
                  const selected = settings.fileType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ ...settings, fileType: opt.id });
                        setShowFileDropdown(false);
                      }}
                      className={`w-full px-3.5 py-2 text-left flex items-center gap-2.5 cursor-pointer transition ${
                        selected
                          ? 'bg-[#FFF4E0] dark:bg-amber-950/50 text-[#B45309] dark:text-amber-300'
                          : 'hover:bg-slate-100/80 dark:hover:bg-slate-800'
                      }`}
                    >
                      {renderTypeIcon(opt.id)}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold">{opt.label}</span>
                          {opt.suggested && (
                            <span className="px-1.5 py-0.2 rounded bg-[#E58D00] text-white text-[9px] font-bold">
                              Suggested
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                          {lang === 'bn' ? opt.subBn : opt.subEn}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Size slider + multiplier box + px readout */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                {lang === 'bn' ? 'সাইজ' : 'Size'}
                <span className="text-[11px] font-semibold text-slate-400">×</span>
              </span>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {outW} × {outH} px
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0.5}
                max={4}
                step={0.25}
                value={settings.scaleMultiplier}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    scaleMultiplier: Number(e.target.value),
                  })
                }
                className="flex-1 canva-zoom-slider"
              />
              <input
                type="number"
                min={0.5}
                max={4}
                step={0.25}
                value={settings.scaleMultiplier}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    scaleMultiplier: Math.max(
                      0.5,
                      Math.min(4, Number(e.target.value) || 1)
                    ),
                  })
                }
                className="w-16 px-2.5 py-1.5 text-center text-xs font-bold rounded-xl glass-input tabular-nums"
              />
            </div>
          </div>

          {/* 3. Quality segmented pill bar + optional Limit size inputs */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
              {lang === 'bn' ? 'কোয়ালিটি' : 'Quality'}
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl glass-track">
              {(
                [
                  ['compress', lang === 'bn' ? 'কম্প্রেস' : 'Compress'],
                  ['high', lang === 'bn' ? 'হাই (High)' : 'High'],
                  ['limit', lang === 'bn' ? 'সীমিত সাইজ' : 'Limit size'],
                ] as [CustomDownloadQualityMode, string][]
              ).map(([qMode, label]) => {
                const active = settings.qualityMode === qMode;
                return (
                  <button
                    key={qMode}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ ...settings, qualityMode: qMode })
                    }
                    className={`py-2 px-2 rounded-lg text-xs font-bold cursor-pointer transition flex items-center justify-center gap-1 ${
                      active
                        ? 'bg-[#FFFFFF] dark:bg-slate-800 text-[#D97706] dark:text-amber-300 shadow-xs border border-[#E58D00]/40'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {qMode === 'limit' && <Sparkles className="w-3 h-3 text-[#E58D00]" />}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {settings.qualityMode === 'limit' && (
              <div className="p-2.5 rounded-xl bg-[#FAF7F2] dark:bg-slate-800/60 border border-[#E7E0D3] dark:border-slate-700 flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                  {lang === 'bn' ? 'সর্বোচ্চ সাইজ:' : 'Max file size:'}
                </span>
                <input
                  type="number"
                  min={10}
                  max={50000}
                  value={settings.limitSizeValue}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      limitSizeValue: Math.max(10, Number(e.target.value) || 200),
                    })
                  }
                  className="w-20 px-2 py-1 text-xs font-bold rounded-lg glass-input tabular-nums"
                />
                <select
                  value={settings.limitSizeUnit}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      limitSizeUnit: e.target.value as 'KB' | 'MB',
                    })
                  }
                  className="px-2 py-1 text-xs font-bold rounded-lg glass-input cursor-pointer"
                >
                  <option value="KB">KB</option>
                  <option value="MB">MB</option>
                </select>
              </div>
            )}
          </div>

          {/* 4. Checkboxes / Switches */}
          <div className="space-y-2.5 pt-0.5">
            <label
              className={`flex items-center gap-2.5 text-xs font-semibold ${
                activeTypeObj.supportsTransparency
                  ? 'cursor-pointer text-slate-800 dark:text-slate-200'
                  : 'opacity-50 cursor-not-allowed text-slate-500'
              }`}
            >
              <input
                type="checkbox"
                disabled={!activeTypeObj.supportsTransparency}
                checked={activeTypeObj.supportsTransparency && settings.transparentBg}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    transparentBg: e.target.checked,
                  })
                }
                className="w-4 h-4 rounded accent-[#E58D00] cursor-pointer"
              />
              <span>
                {lang === 'bn'
                  ? 'স্বচ্ছ ব্যাকগ্রাউন্ড (Transparent background)'
                  : 'Transparent background'}
              </span>
            </label>

            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.saveSettings}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    saveSettings: e.target.checked,
                  })
                }
                className="w-4 h-4 rounded accent-[#E58D00] cursor-pointer"
              />
              <span>
                {lang === 'bn'
                  ? 'ডাউনলোড সেটিংস মনে রাখুন'
                  : 'Save download settings'}
              </span>
            </label>
          </div>

          {/* 5. Select Pages */}
          <div className="space-y-2 pt-1 border-t border-[#EFEAE0] dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                {lang === 'bn' ? 'পেইজ নির্বাচন করুন' : 'Select pages'}
              </span>
              <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                {targetIdxs.length}/{Math.max(1, totalPages)}{' '}
                {lang === 'bn' ? 'টি পেইজ' : totalPages === 1 ? 'page' : 'pages'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ ...settings, pageScope: 'all' })
                }
                className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer transition ${
                  settings.pageScope === 'all'
                    ? 'border-[#E58D00] bg-[#FFF4E0] dark:bg-amber-950/40 text-[#B45309] dark:text-amber-300'
                    : 'glass-tile text-slate-700 dark:text-slate-200'
                }`}
              >
                {lang === 'bn' ? `সব পেইজ (${totalPages})` : `All (${totalPages})`}
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ ...settings, pageScope: 'current' })
                }
                className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer transition truncate ${
                  settings.pageScope === 'current'
                    ? 'border-[#E58D00] bg-[#FFF4E0] dark:bg-amber-950/40 text-[#B45309] dark:text-amber-300'
                    : 'glass-tile text-slate-700 dark:text-slate-200'
                }`}
              >
                {lang === 'bn'
                  ? `এই পেইজ (${activePageNumber})`
                  : `This page (${activePageNumber})`}
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ ...settings, pageScope: 'custom' })
                }
                className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer transition ${
                  settings.pageScope === 'custom'
                    ? 'border-[#E58D00] bg-[#FFF4E0] dark:bg-amber-950/40 text-[#B45309] dark:text-amber-300'
                    : 'glass-tile text-slate-700 dark:text-slate-200'
                }`}
              >
                {lang === 'bn' ? 'কাস্টম' : 'Custom'}
              </button>
            </div>

            {settings.pageScope === 'custom' && (
              <input
                type="text"
                value={settings.customPagesInput}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    customPagesInput: e.target.value,
                  })
                }
                placeholder={
                  lang === 'bn'
                    ? 'উদাহরণ: 1, 3 বা 1-3'
                    : 'e.g. 1, 3 or 1-3'
                }
                className="w-full px-3 py-2 text-xs rounded-xl glass-input"
              />
            )}

            {isMultiFileFormat && targetIdxs.length > 1 && (
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'সবগুলো পেইজ আলাদা আলাদা ফাইল হিসেবে সরাসরি ডাউনলোড হবে (জিপ ছাড়া)।'
                  : 'All selected pages will download directly as separate files (no ZIP).'}
              </p>
            )}
          </div>
        </div>

        {/* Footer Action Buttons: Download & Print */}
        <div className="px-5 py-4 border-t border-[#EFEAE0] dark:border-slate-800 flex items-center gap-2.5 bg-[#FAF7F2]/60 dark:bg-slate-900/80 rounded-b-2xl">
          <button
            type="button"
            disabled={isProcessing}
            onClick={onDownload}
            className="flex-1 py-2.5 px-4 rounded-xl bg-[#E58D00] hover:bg-[#D17D00] text-white font-bold text-xs shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{progressText || (lang === 'bn' ? 'তৈরি হচ্ছে...' : 'Exporting...')}</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>{lang === 'bn' ? 'ডাউনলোড করুন' : 'Download'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => onPrintPages(targetIdxs)}
            className="py-2.5 px-4 rounded-xl bg-[#111827] hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition shrink-0"
            title={lang === 'bn' ? 'নির্বাচিত পেইজ প্রিন্ট করুন' : 'Print selected pages'}
          >
            <Printer className="w-4 h-4" />
            <span>{lang === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
