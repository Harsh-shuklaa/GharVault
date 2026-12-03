import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  FileText,
  Image as ImageIcon,
  Download,
  Upload,
  Loader2,
  Sparkles,
  Check,
  Minimize2,
} from 'lucide-react';
import {
  convertImageFormat,
  compressImageToTargetKB,
  imagesToPdf,
  pdfToImages,
  triggerBlobDownload,
} from '../../utils/docConverter';
import { useToast } from '../../context/ToastContext';

export default function DocConverterModal({ isOpen, onClose, initialSource = null }) {
  // initialSource: { url, name, isPdf } optional when opened from DocumentPreviewPage
  const [files, setFiles] = useState([]);
  const [sourceMeta, setSourceMeta] = useState(null);
  const [mode, setMode] = useState('pdf'); // 'pdf' | 'jpg' | 'png' | 'webp' | 'compress'
  const [targetKB, setTargetKB] = useState(200);
  const [pdfImgFormat, setPdfImgFormat] = useState('image/jpeg');
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState(null); // { single: { blob, fileName, sizeBytes }, pages: [...] }
  const [error, setError] = useState('');

  const fileInputRef = useRef(null);
  const { toast } = useToast();

  useEffect(() => {
    if (!isOpen) {
      setFiles([]);
      setSourceMeta(null);
      setResult(null);
      setError('');
      return;
    }
    if (initialSource) {
      setSourceMeta(initialSource);
      setFiles([]);
      setMode(initialSource.isPdf ? 'jpg' : 'pdf');
      setResult(null);
      setError('');
    }
  }, [isOpen, initialSource]);

  const isPdfMode = Boolean(
    sourceMeta?.isPdf ||
      (files.length === 1 && (files[0].type === 'application/pdf' || files[0].name?.toLowerCase().endsWith('.pdf')))
  );

  const hasSource = Boolean(sourceMeta?.url || files.length > 0);
  const activeName = sourceMeta?.name || (files.length === 1 ? files[0].name : `${files.length} images`);

  const formatKB = (bytes) => {
    if (!bytes) return '0 KB';
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const handleFilePick = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (picked.length === 0) return;
    setSourceMeta(null);
    setFiles(picked);
    setResult(null);
    setError('');

    const firstIsPdf = picked[0].type === 'application/pdf' || picked[0].name?.toLowerCase().endsWith('.pdf');
    setMode(firstIsPdf ? 'jpg' : 'pdf');
  };

  const handleConvert = async () => {
    if (!hasSource || processing) return;
    setProcessing(true);
    setError('');
    setResult(null);

    try {
      const primarySource = sourceMeta?.url || files[0];
      const baseName = sourceMeta?.name || files[0]?.name || 'document';

      if (isPdfMode) {
        const mime = pdfImgFormat;
        const pages = await pdfToImages(primarySource, mime, 2, baseName);
        setResult({ pages });
        toast.success(`Converted ${pages.length} PDF page${pages.length > 1 ? 's' : ''} to ${mime === 'image/png' ? 'PNG' : 'JPEG'}!`);
      } else if (mode === 'pdf') {
        const sources = sourceMeta?.url ? [sourceMeta.url] : files;
        const out = await imagesToPdf(sources, baseName);
        setResult({ single: out });
        toast.success('PDF ready to download!');
      } else if (mode === 'compress') {
        const out = await compressImageToTargetKB(primarySource, targetKB, baseName);
        setResult({ single: out });
        toast.success(`Compressed to ${formatKB(out.sizeBytes)}!`);
      } else {
        const mimeMap = {
          jpg: 'image/jpeg',
          png: 'image/png',
          webp: 'image/webp',
        };
        const out = await convertImageFormat(primarySource, mimeMap[mode] || 'image/jpeg', 0.92, baseName);
        setResult({ single: out });
        toast.success(`Converted to ${mode.toUpperCase()}!`);
      }
    } catch (err) {
      console.error('Conversion failed:', err);
      setError(err.message || 'Conversion failed. Please try another file.');
    } finally {
      setProcessing(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[90dvh] bg-white dark:bg-[#0B0F19] border border-slate-200 dark:border-[#1E293B] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E293B] flex items-center justify-between bg-slate-50/70 dark:bg-[#121622]/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-500 via-indigo-500 to-blue-600 text-white flex items-center justify-center shadow-md">
              <Sparkles size={18} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Document Format Converter
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                PDF ↔ JPEG/PNG/WEBP • Govt Form Size Compressor
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#182030] text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-[#222c42] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,application/pdf"
            className="hidden"
            onChange={handleFilePick}
          />

          {/* File Picker / Active Source */}
          <div className="p-3.5 rounded-2xl border border-dashed border-slate-300 dark:border-[#2A354A] bg-slate-50 dark:bg-[#121622] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {isPdfMode ? (
                <FileText size={20} className="text-rose-500 shrink-0" />
              ) : (
                <ImageIcon size={20} className="text-sky-500 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {hasSource ? activeName : 'Select Photo(s) or PDF'}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  {hasSource
                    ? isPdfMode
                      ? 'PDF ready to extract as JPEG/PNG'
                      : `${files.length > 1 ? `${files.length} images selected (merges into 1 PDF)` : 'Ready to convert or compress'}`
                    : '100% private — converts inside your browser'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#182030] border border-slate-200 dark:border-[#2A354A] text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-sky-500 flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Upload size={13} />
              <span>{hasSource ? 'Change' : 'Choose'}</span>
            </button>
          </div>

          {/* Conversion Options */}
          {hasSource && (
            <div className="space-y-3">
              {isPdfMode ? (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Convert PDF Pages To:
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'image/jpeg', label: 'JPEG (.jpg)' },
                      { id: 'image/png', label: 'PNG (.png)' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPdfImgFormat(opt.id)}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          pdfImgFormat === opt.id
                            ? 'bg-sky-500 text-white border-sky-500 shadow-sm'
                            : 'bg-slate-50 dark:bg-[#121622] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-[#1E293B]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Choose Output Format:
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                    {[
                      { id: 'pdf', label: 'PDF' },
                      { id: 'jpg', label: 'JPG' },
                      { id: 'png', label: 'PNG' },
                      { id: 'webp', label: 'WEBP' },
                      { id: 'compress', label: 'Compress' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMode(opt.id)}
                        className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1 ${
                          mode === opt.id
                            ? 'bg-sky-500 text-white border-sky-500 shadow-sm'
                            : 'bg-slate-50 dark:bg-[#121622] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-[#1E293B]'
                        }`}
                      >
                        {opt.id === 'compress' && <Minimize2 size={11} />}
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>

                  {mode === 'compress' && (
                    <div className="flex items-center gap-2 pt-1">
                      <span className="text-[11px] font-semibold text-slate-500">Target Size:</span>
                      {[100, 200, 500].map((kb) => (
                        <button
                          key={kb}
                          type="button"
                          onClick={() => setTargetKB(kb)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            targetKB === kb
                              ? 'bg-emerald-500 text-white border-emerald-500'
                              : 'bg-slate-50 dark:bg-[#121622] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#1E293B]'
                          }`}
                        >
                          &lt; {kb} KB
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={processing}
                onClick={handleConvert}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-xs font-bold shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {processing ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Converting...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={15} />
                    <span>Convert Now</span>
                  </>
                )}
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-600 dark:text-red-400 font-medium">
              {error}
            </div>
          )}

          {/* Output Results */}
          {result?.single && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  <Check size={14} />
                  <span className="truncate">{result.single.fileName}</span>
                </div>
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-mono mt-0.5">
                  Size: {formatKB(result.single.sizeBytes)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => triggerBlobDownload(result.single.blob, result.single.fileName)}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer shadow-sm"
              >
                <Download size={13} />
                <span>Download</span>
              </button>
            </div>
          )}

          {result?.pages && result.pages.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Extracted {result.pages.length} Page{result.pages.length > 1 ? 's' : ''}
                </span>
                {result.pages.length > 1 && (
                  <button
                    type="button"
                    onClick={() => result.pages.forEach((p) => triggerBlobDownload(p.blob, p.fileName))}
                    className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Download All
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                {result.pages.map((p) => (
                  <div
                    key={p.pageNum}
                    className="p-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#121622] space-y-2"
                  >
                    <img
                      src={p.previewUrl}
                      alt={`Page ${p.pageNum}`}
                      className="w-full h-24 object-contain rounded-lg bg-white"
                    />
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        Page {p.pageNum} ({formatKB(p.sizeBytes)})
                      </span>
                      <button
                        type="button"
                        onClick={() => triggerBlobDownload(p.blob, p.fileName)}
                        className="p-1.5 rounded-lg bg-sky-500 text-white hover:bg-sky-400 cursor-pointer"
                        title={`Download Page ${p.pageNum}`}
                      >
                        <Download size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
