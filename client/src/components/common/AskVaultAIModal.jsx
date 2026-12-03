import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  X,
  ArrowUp,
  Copy,
  Check,
  ExternalLink,
  FileText,
  Sparkles,
  RotateCcw,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Square,
  Globe,
  Plus,
  Upload,
  Paperclip,
  AlertTriangle,
  Loader2,
  Crop,
  Download,
  Image as ImageIcon,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import DoxieIcon from './DoxieIcon';
import DocumentCropperModal from '../DocumentCropperModal';
import { cropDocument } from '../../utils/documentCropper';
import {
  formatBytes,
  convertImageFormat,
  compressImageFile,
  convertImagesToPdf,
  parseDoxiePhotoInstruction,
} from '../../utils/doxieMediaTools';

// Clean, lightweight Markdown parser for ChatGPT-style text
function parseFormattedSegments(text) {
  if (!text) return '';
  const regex = /(\*\*.*?\*\*|`.*?`)/g;
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-neutral-900 dark:text-neutral-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="font-mono text-xs px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-[#1A1A1A] text-neutral-900 dark:text-neutral-200 border border-neutral-200/80 dark:border-[#2A2A2A]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function FormattedMessage({ text }) {
  if (!text) return null;
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-[14px] sm:text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        const isBullet = trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ');
        const content = isBullet ? trimmed.replace(/^[-*•]\s+/, '') : line;
        const rendered = parseFormattedSegments(content);

        if (isBullet) {
          return (
            <div key={idx} className="flex items-start gap-2 ml-1 text-[14px] sm:text-sm">
              <span className="text-emerald-500 select-none mt-1 text-[9px]">•</span>
              <span className="flex-1">{rendered}</span>
            </div>
          );
        }

        if (trimmed === '') {
          return <div key={idx} className="h-1.5" />;
        }

        return (
          <p key={idx} className="min-h-[1.25em]">
            {rendered}
          </p>
        );
      })}
    </div>
  );
}

export default function AskVaultAIModal({ isOpen, onClose }) {
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [copiedValue, setCopiedValue] = useState(null);
  const [copiedMsgId, setCopiedMsgId] = useState(null);

  // Audio / Speech Recognition states
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceLang, setVoiceLang] = useState('hi-IN'); // 'hi-IN' (Hindi/Hinglish) | 'en-IN' (Indian English)
  const [speechInterim, setSpeechInterim] = useState('');
  const [speakingMsgId, setSpeakingMsgId] = useState(null);
  const [familyMembers, setFamilyMembers] = useState([]);
  const [cropTargetMsgId, setCropTargetMsgId] = useState(null);
  const [attachedFiles, setAttachedFiles] = useState([]); // Max 3 photos in input tray

  // Mobile Visual Viewport rect tracking for iPhone Safari keyboard-safe layout
  const [mobileViewportRect, setMobileViewportRect] = useState(null);

  const navigate = useNavigate();
  const { toast } = useToast();
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const docFileInputRef = useRef(null);
  const photoToolInputRef = useRef(null);
  const backFileInputRef = useRef(null);
  const backTargetMsgIdRef = useRef(null);
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordingTimerRef = useRef(null);

  // ChatGPT-style clean prompt cards (Docs + App Help)
  const suggestionCards = [
    { title: "Papa's ID Numbers", query: "Papa ka PAN aur Voter ID number kya hai?" },
    { title: "Bills & Insurance", query: "Bijli ke bill ka CA number aur due date kya hai?" },
    { title: "2-Sided Upload Guide", query: "2-sided Aadhaar card kaise upload karein?" },
    { title: "App Use & Members", query: "Dastavej app kaise use karein aur family member kaise add karein?" },
  ];

  // Mobile keyboard visualViewport rect handler (pins header at offsetTop & composer above keyboard on iOS/Android)
  useEffect(() => {
    if (!isOpen) {
      setMobileViewportRect(null);
      return;
    }

    const handleViewportChange = () => {
      if (window.innerWidth < 640 && window.visualViewport) {
        setMobileViewportRect({
          height: window.visualViewport.height,
          offsetTop: window.visualViewport.offsetTop || 0,
        });
        requestAnimationFrame(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
        });
      } else {
        setMobileViewportRect(null);
      }
    };

    handleViewportChange();
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleViewportChange);
      window.visualViewport.addEventListener('scroll', handleViewportChange);
    }
    window.addEventListener('resize', handleViewportChange);

    return () => {
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleViewportChange);
        window.visualViewport.removeEventListener('scroll', handleViewportChange);
      }
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    api.getMembers()
      .then((res) => {
        if (Array.isArray(res?.members)) {
          setFamilyMembers(res.members);
        }
      })
      .catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      const scrollY = window.scrollY || window.pageYOffset || 0;
      document.body.style.overflow = 'hidden';
      document.body.style.position = 'fixed';
      document.body.style.top = `-${scrollY}px`;
      document.body.style.left = '0';
      document.body.style.right = '0';
      document.body.style.width = '100%';

      // Auto-focus textarea on open (mobile + desktop) without scrolling page underneath
      const focusTimer = setTimeout(() => {
        try {
          textareaRef.current?.focus({ preventScroll: true });
        } catch {
          textareaRef.current?.focus();
        }
      }, 60);

      return () => {
        clearTimeout(focusTimer);
        document.body.style.overflow = '';
        document.body.style.position = '';
        document.body.style.top = '';
        document.body.style.left = '';
        document.body.style.right = '';
        document.body.style.width = '';
        window.scrollTo(0, scrollY);
        stopSpeechRecognition();
        stopTextToSpeech();
      };
    }

    stopSpeechRecognition();
    stopTextToSpeech();
    return undefined;
  }, [isOpen]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, speechInterim]);

  // Voice recording timer
  useEffect(() => {
    if (isRecording) {
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      clearInterval(recordingTimerRef.current);
    }
    return () => clearInterval(recordingTimerRef.current);
  }, [isRecording]);

  // Speech Recognition (Web Speech API) Setup
  const startSpeechRecognition = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      // Fallback to MediaRecorder audio recording for Gemini backend transcription
      startMediaRecorderFallback();
      return;
    }

    try {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }

      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = voiceLang;

      recognition.onstart = () => {
        setIsRecording(true);
        setSpeechInterim('');
      };

      recognition.onresult = (event) => {
        let currentInterim = '';
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += transcript + ' ';
          } else {
            currentInterim += transcript;
          }
        }

        if (finalTranscript) {
          setQuery((prev) => (prev ? prev + ' ' : '') + finalTranscript.trim());
          setSpeechInterim('');
        } else {
          setSpeechInterim(currentInterim);
        }
      };

      recognition.onerror = (e) => {
        console.warn('[Speech Recognition Warning]:', e.error);
        if (e.error !== 'no-speech') {
          toast.error(`Mic access error: ${e.error}. Type or check mic permissions.`);
        }
        stopSpeechRecognition();
      };

      recognition.onend = () => {
        setIsRecording(false);
        setSpeechInterim('');
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.warn('SpeechRecognition start failed, trying MediaRecorder:', err);
      startMediaRecorderFallback();
    }
  };

  const stopSpeechRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {}
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.stop();
      } catch (e) {}
    }
    setIsRecording(false);
    setSpeechInterim('');
  };

  // MediaRecorder Fallback (Audio Upload to Backend Gemini Flash)
  const startMediaRecorderFallback = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        if (audioBlob.size > 1000) {
          await handleSendAudioClip(audioBlob);
        }
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      toast.info('🎙️ Recording voice... Bolna shuru karein');
    } catch (err) {
      toast.error('Microphone permission denied or not available. Please allow mic in browser settings.');
      setIsRecording(false);
    }
  };

  const handleSendAudioClip = async (audioBlob) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const requestId = ++activeRequestIdRef.current;

    const userMsgId = 'user_' + Date.now();
    const newMsg = { id: userMsgId, role: 'user', text: '🎙️ [Voice Audio Query...]' };
    setMessages((prev) => [...prev, newMsg]);
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('audio', audioBlob, 'voice_query.webm');

      const res = await api.askVaultAIAudio(formData, { signal: controller.signal });
      if (activeRequestIdRef.current !== requestId) return;
      const data = res?.data || {};
      const transcribed = res?.transcribedQuery;

      // Update user message with transcribed text if available
      if (transcribed) {
        setMessages((prev) =>
          prev.map((m) => (m.id === userMsgId ? { ...m, text: `🎙️ "${transcribed}"` } : m))
        );
      }

      const aiMsg = {
        id: 'ai_' + Date.now(),
        role: 'assistant',
        text: data.answer || 'Mujhe iska answer nahi mil saka.',
        copyableValue: data.copyableValue || null,
        sourceDocId: data.sourceDocId || null,
        sourceDocTitle: data.sourceDocTitle || null,
        matchedDocs: Array.isArray(data.matchedDocs) ? data.matchedDocs : [],
        suggestedAction: data.suggestedAction || null,
        navigationRoute: data.navigationRoute || null,
        navigationLabel: data.navigationLabel || null,
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      if (err?.name === 'AbortError' || activeRequestIdRef.current !== requestId) return;
      console.error('Audio query failed:', err);
      setMessages((prev) => [
        ...prev,
        { id: 'err_' + Date.now(), role: 'assistant', text: `⚠️ Voice search failed: ${err.message}` },
      ]);
    } finally {
      if (activeRequestIdRef.current === requestId) {
        setLoading(false);
        abortControllerRef.current = null;
      }
    }
  };

  const handleToggleVoice = () => {
    if (isRecording) {
      stopSpeechRecognition();
    } else {
      startSpeechRecognition();
    }
  };

  // Text-To-Speech (TTS) for AI Responses (Suno / Listen)
  const handleSpeakMessage = (text, msgId) => {
    if (!window.speechSynthesis) {
      toast.info('Text-to-speech is not supported on this device.');
      return;
    }

    if (speakingMsgId === msgId) {
      stopTextToSpeech();
      return;
    }

    window.speechSynthesis.cancel();
    // Strip markdown formatting for natural voice
    const cleanSpeechText = text
      .replace(/\*\*|`|#|\*|_/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .trim();

    const utterance = new SpeechSynthesisUtterance(cleanSpeechText);
    utterance.lang = voiceLang;
    utterance.rate = 1.0;

    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);

    setSpeakingMsgId(msgId);
    window.speechSynthesis.speak(utterance);
  };

  const stopTextToSpeech = () => {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMsgId(null);
  };

  const handleCopy = async (val, msgId = null) => {
    if (!val) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(val);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      try {
        const temp = document.createElement('textarea');
        temp.value = val;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      } catch {}
    }
    if (msgId) {
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId(null), 2000);
    } else {
      setCopiedValue(val);
      setTimeout(() => setCopiedValue(null), 2000);
    }
    toast.success('Copied to clipboard');
  };

  const handleClearChat = () => {
    activeRequestIdRef.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setLoading(false);
    setShowQuickMenu(false);
    setMessages([]);
    setQuery('');
    setAttachedFiles((prev) => {
      prev.forEach((f) => f.previewUrl && URL.revokeObjectURL(f.previewUrl));
      return [];
    });
    stopSpeechRecognition();
    stopTextToSpeech();
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      if (window.innerWidth >= 768) {
        textareaRef.current.focus();
      }
    }
  };

  const [showQuickMenu, setShowQuickMenu] = useState(false);
  const activeRequestIdRef = useRef(0);
  const abortControllerRef = useRef(null);

  const handleStopGenerating = () => {
    activeRequestIdRef.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setLoading(false);
    stopSpeechRecognition();
    stopTextToSpeech();
    setMessages((prev) =>
      prev.map((m) =>
        m.processingStage
          ? {
              ...m,
              processingStage: null,
              processingImageUrl: null,
              text: '⏹️ Stopped.',
            }
          : m
      )
    );
  };

  // Helper: Map AI raw category/docType to GharVault category
  const mapDetectedCategory = (rawCat = '', rawType = '') => {
    const combined = `${rawCat} ${rawType}`.toLowerCase();
    if (/medical|health|insurance|ayushman/.test(combined)) return 'Medical & Health';
    if (/id card|identity|aadhaar|pan|passport|license|voter/.test(combined)) return 'ID Cards';
    if (/education|academic|marksheet|degree|diploma|school|college|university|cbse|aktu|semester/.test(combined)) return 'Education';
    if (/legal|affidavit|agreement|will|stamp|court|deed/.test(combined)) return 'Legal';
    if (/bank|property|financial|registry|khasra/.test(combined)) return 'Bank & Property';
    return 'Other';
  };

  // Helper: Merge front & back images onto single JPEG for 2-sided docs
  const mergeFrontAndBackImages = (frontFile, backFile) =>
    new Promise((resolve) => {
      const frontImg = new Image();
      const backImg = new Image();
      const frontUrl = URL.createObjectURL(frontFile);
      const backUrl = URL.createObjectURL(backFile);

      let loaded = 0;
      const onBothLoaded = () => {
        loaded += 1;
        if (loaded < 2) return;
        try {
          const maxW = 1400;
          const fScale = Math.min(1, maxW / frontImg.width);
          const bScale = Math.min(1, maxW / backImg.width);
          const fw = Math.round(frontImg.width * fScale);
          const fh = Math.round(frontImg.height * fScale);
          const bw = Math.round(backImg.width * bScale);
          const bh = Math.round(backImg.height * bScale);

          const canvas = document.createElement('canvas');
          canvas.width = Math.max(fw, bw);
          canvas.height = fh + bh + 24;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(frontImg, (canvas.width - fw) / 2, 0, fw, fh);
          ctx.drawImage(backImg, (canvas.width - bw) / 2, fh + 24, bw, bh);

          canvas.toBlob(
            (blob) => {
              URL.revokeObjectURL(frontUrl);
              URL.revokeObjectURL(backUrl);
              if (blob) {
                const baseName = frontFile.name.replace(/\.[^.]+$/, '');
                resolve(new File([blob], `${baseName}_2sided.jpg`, { type: 'image/jpeg' }));
              } else {
                resolve(frontFile);
              }
            },
            'image/jpeg',
            0.88
          );
        } catch {
          URL.revokeObjectURL(frontUrl);
          URL.revokeObjectURL(backUrl);
          resolve(frontFile);
        }
      };

      frontImg.onload = onBothLoaded;
      backImg.onload = onBothLoaded;
      frontImg.onerror = () => {
        URL.revokeObjectURL(frontUrl);
        URL.revokeObjectURL(backUrl);
        resolve(frontFile);
      };
      backImg.onerror = () => {
        URL.revokeObjectURL(frontUrl);
        URL.revokeObjectURL(backUrl);
        resolve(frontFile);
      };
      frontImg.src = frontUrl;
      backImg.src = backUrl;
    });

  // Helper: Automatically AI-Detect Document Bounds & Crop + Magic Enhance in Doxie
  const autoCropAndEnhanceInChat = (file, onStage) =>
    new Promise((resolve) => {
      if (!file || !file.type?.startsWith('image/')) {
        resolve({ processedFile: file, autoCropped: false });
        return;
      }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = async () => {
        try {
          onStage?.('detecting');
          const targetW = Math.min(360, img.naturalWidth);
          const scale = targetW / img.naturalWidth;
          const targetH = Math.max(60, Math.round(img.naturalHeight * scale));
          const thumb = document.createElement('canvas');
          thumb.width = targetW;
          thumb.height = targetH;
          thumb.getContext('2d').drawImage(img, 0, 0, targetW, targetH);
          const b64 = thumb.toDataURL('image/jpeg', 0.78);

          const res = await api.detectDocumentBounds({ imageBase64: b64, mimeType: 'image/jpeg' });
          const b = res?.bounds;
          if (!b) {
            URL.revokeObjectURL(url);
            resolve({ processedFile: file, autoCropped: false });
            return;
          }

          onStage?.('enhancing');
          const x1 = (b.xmin / 1000) * img.naturalWidth;
          const y1 = (b.ymin / 1000) * img.naturalHeight;
          const x2 = (b.xmax / 1000) * img.naturalWidth;
          const y2 = (b.ymax / 1000) * img.naturalHeight;
          const corners = [
            { x: x1, y: y1 },
            { x: x2, y: y1 },
            { x: x2, y: y2 },
            { x: x1, y: y2 },
          ];
          const outCanvas = cropDocument(img, corners, 'magic');
          outCanvas.toBlob(
            (blob) => {
              URL.revokeObjectURL(url);
              if (blob) {
                const base = file.name.replace(/\.[^.]+$/, '');
                resolve({
                  processedFile: new File([blob], `${base}_scanned.jpg`, { type: 'image/jpeg' }),
                  autoCropped: true,
                });
              } else {
                resolve({ processedFile: file, autoCropped: false });
              }
            },
            'image/jpeg',
            0.88
          );
        } catch {
          URL.revokeObjectURL(url);
          resolve({ processedFile: file, autoCropped: false });
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve({ processedFile: file, autoCropped: false });
      };
      img.src = url;
    });

  // Attach 1-3 photos into input tray (does NOT auto-send)
  const handleAttachPhotos = (fileList) => {
    const incoming = Array.from(fileList || []).filter((f) => f && f.type?.startsWith('image/'));
    if (incoming.length === 0) {
      toast.info('Please select image files (JPG, PNG, WebP).');
      return;
    }
    setShowQuickMenu(false);
    setAttachedFiles((prev) => {
      const remaining = 3 - prev.length;
      if (remaining <= 0) {
        toast.info('Maximum 3 photos hi select kar sakte hain.');
        return prev;
      }
      if (incoming.length > remaining) {
        toast.info(`Maximum 3 photos allowed — pehli ${remaining} photo add ki gayi.`);
      }
      const nextItems = incoming.slice(0, remaining).map((file, idx) => ({
        id: `att_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        name: file.name || `photo_${prev.length + idx + 1}.jpg`,
        size: file.size || 0,
      }));
      return [...prev, ...nextItems];
    });
    setTimeout(() => textareaRef.current?.focus(), 60);
  };

  const removeAttachedPhoto = (attId) => {
    setAttachedFiles((prev) => {
      const target = prev.find((p) => p.id === attId);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== attId);
    });
  };

  // Process attached 1-3 photos according to user prompt or quick chip
  const handleProcessAttachedPhotos = async (instructionText = '', explicitAction = null) => {
    if (attachedFiles.length === 0 || loading) return;

    const currentItems = [...attachedFiles];
    const files = currentItems.map((item) => item.file);
    const labelText = instructionText.trim() || 'Attached photos';
    const parsed = explicitAction || parseDoxiePhotoInstruction(instructionText);

    // If user asked to scan/save to Vault, hand off to existing OCR upload flow
    if (parsed.action === 'vault') {
      setAttachedFiles([]);
      setQuery('');
      if (files.length >= 2) {
        const merged = await mergeFrontAndBackImages(files[0], files[1]);
        handleInChatFileSelected(merged);
      } else {
        handleInChatFileSelected(files[0]);
      }
      return;
    }

    // Clear input tray & add user message with thumbnails
    setAttachedFiles([]);
    setQuery('');
    setShowQuickMenu(false);
    if (textareaRef.current) textareaRef.current.style.height = 'auto';

    const userMsg = {
      id: 'user_photos_' + Date.now(),
      role: 'user',
      text: `${labelText} (${files.length} ${files.length === 1 ? 'photo' : 'photos'})`,
      imageUrl: currentItems[0]?.previewUrl || null,
      attachedThumbs: currentItems.map((c) => c.previewUrl),
    };
    setMessages((prev) => [...prev, userMsg]);

    if (parsed.action === 'ask') {
      setMessages((prev) => [
        ...prev,
        {
          id: 'ai_ask_' + Date.now(),
          role: 'assistant',
          text: `Maine aapki **${files.length} ${files.length === 1 ? 'photo' : 'photos'}** dekh li hain! Batayein inka kya karna hai?\n• **PDF banayein** (1–3 photos ko merge karke)\n• **Size Compress karein** (jaise \`200KB\` ya \`100KB\`)\n• **Format Convert karein** (JPG / PNG / WebP)`,
          pendingPhotoFiles: files,
        },
      ]);
      return;
    }

    setLoading(true);
    const requestId = ++activeRequestIdRef.current;

    try {
      let processedResults = [];
      let summaryText = '';

      if (parsed.action === 'pdf') {
        const res = await convertImagesToPdf(files, {
          targetKB: parsed.targetKB || null,
          outputName: files[0]?.name?.replace(/\.[^.]+$/, '') || 'Doxie_Photos',
        });
        if (activeRequestIdRef.current !== requestId) return;
        processedResults = [
          {
            file: res.file,
            downloadUrl: URL.createObjectURL(res.file),
            name: res.file.name,
            originalSize: res.originalSize,
            newSize: res.newSize,
            badge: `PDF • ${res.pageCount} ${res.pageCount === 1 ? 'Page' : 'Pages'}`,
          },
        ];
        summaryText = `✅ **${res.pageCount} ${res.pageCount === 1 ? 'photo' : 'photos'}** ko merge karke PDF bana di hai (**${formatBytes(res.originalSize)} → ${formatBytes(res.newSize)}**):`;
      } else if (parsed.action === 'compress') {
        const targetKB = parsed.targetKB || 200;
        for (const f of files) {
          const res = await compressImageFile(f, targetKB);
          if (activeRequestIdRef.current !== requestId) return;
          processedResults.push({
            file: res.file,
            downloadUrl: URL.createObjectURL(res.file),
            name: res.file.name,
            originalSize: res.originalSize,
            newSize: res.newSize,
            badge: `Compressed ≤ ${targetKB}KB`,
          });
        }
        summaryText = `✅ **${processedResults.length} ${processedResults.length === 1 ? 'photo' : 'photos'}** compress ho gayi hain (Target: **${targetKB} KB**):`;
      } else if (parsed.action === 'convert') {
        const fmt = parsed.format || 'jpeg';
        for (const f of files) {
          const res = await convertImageFormat(f, fmt);
          if (activeRequestIdRef.current !== requestId) return;
          processedResults.push({
            file: res.file,
            downloadUrl: URL.createObjectURL(res.file),
            name: res.file.name,
            originalSize: res.originalSize,
            newSize: res.newSize,
            badge: `${res.ext} Format`,
          });
        }
        summaryText = `✅ **${processedResults.length} ${processedResults.length === 1 ? 'photo' : 'photos'}** ko **${fmt.toUpperCase()}** format me convert kar diya hai:`;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: 'ai_media_' + Date.now(),
          role: 'assistant',
          text: summaryText,
          processedResults,
        },
      ]);
    } catch (err) {
      if (activeRequestIdRef.current !== requestId) return;
      setMessages((prev) => [
        ...prev,
        {
          id: 'err_media_' + Date.now(),
          role: 'assistant',
          text: `⚠️ Photo process karne me dikkat aayi: ${err.message || 'Please try again.'}`,
        },
      ]);
    } finally {
      if (activeRequestIdRef.current === requestId) {
        setLoading(false);
      }
    }
  };

  // In-Chat Document Upload: Automatic AI Crop + Laser Scan Animation + Save Card (Zero full-page modal!)
  const handleInChatFileSelected = async (file) => {
    if (!file || loading) return;
    setShowQuickMenu(false);

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const requestId = ++activeRequestIdRef.current;
    const rawPreviewUrl = file.type?.startsWith('image/') ? URL.createObjectURL(file) : null;
    const userMsg = {
      id: 'user_doc_' + Date.now(),
      role: 'user',
      text: file.name,
      imageUrl: rawPreviewUrl,
    };
    const progressMsgId = 'ai_progress_' + Date.now();
    const initialProgressMsg = {
      id: progressMsgId,
      role: 'assistant',
      text: '',
      processingImageUrl: rawPreviewUrl,
      processingStage: file.type?.startsWith('image/') ? 'detecting' : 'scanning',
    };

    setMessages((prev) => [...prev, userMsg, initialProgressMsg]);
    setLoading(true);

    const setStage = (stage) => {
      if (activeRequestIdRef.current !== requestId) return;
      setMessages((prev) =>
        prev.map((m) => (m.id === progressMsgId ? { ...m, processingStage: stage } : m))
      );
    };

    let processedFile = file;
    let autoCropped = false;
    try {
      const autoRes = await autoCropAndEnhanceInChat(file, setStage);
      if (activeRequestIdRef.current !== requestId) return;
      processedFile = autoRes.processedFile || file;
      autoCropped = Boolean(autoRes.autoCropped);
    } catch {}

    setStage('scanning');
    const previewUrl = processedFile.type?.startsWith('image/') ? URL.createObjectURL(processedFile) : null;
    if (previewUrl) {
      setMessages((prev) =>
        prev.map((m) => (m.id === progressMsgId ? { ...m, processingImageUrl: previewUrl } : m))
      );
    }

    try {
      const scanData = new FormData();
      scanData.append('file', processedFile);
      const res = await api.scanDocument(scanData, { signal: abortControllerRef.current?.signal });
      if (activeRequestIdRef.current !== requestId) return;

      const data = res?.data || {};
      const detectedTitle =
        data.suggestedTitle || data.docType || file.name.replace(/\.[^.]+$/, '') || 'Scanned Document';
      const detectedCategory = mapDetectedCategory(data.category, data.docType);

      // Resolve best matching family member
      let matchedMemberId = data.matchedMemberId || '';
      if (!matchedMemberId && data.holderName && familyMembers.length > 0) {
        const holderLower = data.holderName.toLowerCase().trim();
        const found = familyMembers.find((m) => {
          const mName = (m.name || '').toLowerCase().trim();
          const first = mName.split(' ')[0];
          return mName === holderLower || (first.length >= 3 && holderLower.includes(first));
        });
        if (found) matchedMemberId = (found._id || found.id)?.toString() || '';
      }

      const duplicateWarning = res?.duplicateWarning || data?.duplicateWarning || null;
      const summaryLines = [
        autoCropped
          ? `Maine **${detectedTitle}** ko automatically crop, enhance aur scan kar liya hai:`
          : `Maine **${detectedTitle}** scan kar liya hai:`,
        `• **Category:** ${detectedCategory}`,
        data.documentNumber ? `• **Number:** \`${data.documentNumber}\`` : null,
        data.holderName ? `• **Holder:** ${data.holderName}` : null,
        data.expiryDate ? `• **Expiry:** ${data.expiryDate}` : null,
      ]
        .filter(Boolean)
        .join('\n');

      setMessages((prev) =>
        prev.map((m) =>
          m.id === progressMsgId
            ? {
                ...m,
                processingStage: null,
                processingImageUrl: null,
                text: summaryLines,
                uploadDraft: {
                  rawFile: file,
                  file: processedFile,
                  previewUrl,
                  autoCropped,
                  backFile: null,
                  title: detectedTitle,
                  category: detectedCategory,
                  documentNumber: data.documentNumber || '',
                  holderName: data.holderName || '',
                  fatherOrSpouseName: data.fatherOrSpouseName || '',
                  expiryDate: data.expiryDate || '',
                  assignedMemberId: matchedMemberId,
                  ocrExtractedData: data,
                  duplicateWarning,
                  status: 'ready',
                  savedDocId: null,
                  error: '',
                },
              }
            : m
        )
      );
    } catch (err) {
      if (err?.name === 'AbortError' || activeRequestIdRef.current !== requestId) return;
      const fallbackTitle = file.name.replace(/\.[^.]+$/, '') || 'Uploaded Document';
      setMessages((prev) =>
        prev.map((m) =>
          m.id === progressMsgId
            ? {
                ...m,
                processingStage: null,
                processingImageUrl: null,
                text: `Document attach ho gaya hai (**${fallbackTitle}**). Member select karke seedha **Save to Vault** par tap karein:`,
                uploadDraft: {
                  rawFile: file,
                  file: processedFile,
                  previewUrl,
                  autoCropped,
                  backFile: null,
                  title: fallbackTitle,
                  category: 'Other',
                  documentNumber: '',
                  holderName: '',
                  fatherOrSpouseName: '',
                  expiryDate: '',
                  assignedMemberId: '',
                  ocrExtractedData: null,
                  duplicateWarning: null,
                  status: 'ready',
                  savedDocId: null,
                  error: '',
                },
              }
            : m
        )
      );
    } finally {
      if (activeRequestIdRef.current === requestId) {
        setLoading(false);
      }
    }
  };

  const updateUploadDraft = (msgId, patch) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId && m.uploadDraft ? { ...m, uploadDraft: { ...m.uploadDraft, ...patch } } : m))
    );
  };

  const handleConfirmInChatUpload = async (msgId, ignoreDuplicate = false) => {
    const targetMsg = messages.find((m) => m.id === msgId);
    const draft = targetMsg?.uploadDraft;
    if (!draft || draft.status === 'saving' || draft.status === 'saved') return;

    updateUploadDraft(msgId, { status: 'saving', error: '' });

    try {
      let finalFile = draft.file;
      if (draft.file?.type?.startsWith('image/') && draft.backFile?.type?.startsWith('image/')) {
        finalFile = await mergeFrontAndBackImages(draft.file, draft.backFile);
      }

      const data = new FormData();
      data.append('file', finalFile);
      data.append('title', (draft.title || finalFile.name || 'Document').trim());
      data.append('category', draft.category || 'Other');
      if (ignoreDuplicate || draft.duplicateWarning) data.append('ignoreDuplicate', 'true');
      if (draft.assignedMemberId) data.append('assignedMemberId', draft.assignedMemberId);
      if (draft.documentNumber) data.append('documentNumber', draft.documentNumber.trim().toUpperCase());
      if (draft.holderName) data.append('holderName', draft.holderName.trim());
      if (draft.fatherOrSpouseName) data.append('fatherOrSpouseName', draft.fatherOrSpouseName.trim());
      if (draft.expiryDate) data.append('expiryDate', draft.expiryDate);
      data.append('isMpinProtected', 'false');
      data.append('whoCanView', JSON.stringify(['ALL']));
      if (draft.ocrExtractedData) {
        data.append('ocrExtractedData', JSON.stringify(draft.ocrExtractedData));
      }

      const res = await api.uploadDocument(data);
      const savedDoc = res?.document;
      const savedId = savedDoc?._id || savedDoc?.id || null;

      updateUploadDraft(msgId, { status: 'saved', savedDocId: savedId, error: '' });
      toast.success(`"${draft.title}" vault me save ho gaya!`);
    } catch (err) {
      const dupWarning = err?.data?.duplicateWarning || (err?.status === 409 ? { message: err.message } : null);
      if (dupWarning) {
        updateUploadDraft(msgId, { status: 'ready', duplicateWarning: dupWarning, error: '' });
      } else {
        updateUploadDraft(msgId, { status: 'ready', error: err.message || 'Save failed. Dobara try karein.' });
      }
    }
  };

  const handleSend = async (textToSend) => {
    const q = (textToSend || query).trim();
    if (loading) return;

    // If photos are attached in the input tray, process them with the user's instruction
    if (attachedFiles.length > 0) {
      await handleProcessAttachedPhotos(q);
      return;
    }

    if (!q) return;

    stopSpeechRecognition();
    stopTextToSpeech();
    setShowQuickMenu(false);

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const requestId = ++activeRequestIdRef.current;
    const userMsgId = 'user_' + Date.now();
    const newMsg = { id: userMsgId, role: 'user', text: q };

    setMessages((prev) => [...prev, newMsg]);
    setQuery('');
    setSpeechInterim('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        textareaRef.current.blur();
      }
    }
    setLoading(true);

    try {
      const res = await api.askVaultAI(q, { signal: controller.signal });
      if (activeRequestIdRef.current !== requestId) return;
      const data = res?.data || {};

      const aiMsg = {
        id: 'ai_' + Date.now(),
        role: 'assistant',
        text: data.answer || 'Mujhe iska answer nahi mil saka.',
        copyableValue: data.copyableValue || null,
        sourceDocId: data.sourceDocId || null,
        sourceDocTitle: data.sourceDocTitle || null,
        matchedDocs: Array.isArray(data.matchedDocs) ? data.matchedDocs : [],
        suggestedAction: data.suggestedAction || null,
        navigationRoute: data.navigationRoute || null,
        navigationLabel: data.navigationLabel || null,
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      if (err?.name === 'AbortError' || activeRequestIdRef.current !== requestId) return;
      console.error('Doxie AI failed:', err);
      let errorDetail = err.message || 'Server connect nahi ho saka';
      if (err.message && (err.message.includes('Document not found') || err.message.includes('404'))) {
        errorDetail = 'Server connect ho raha hai, kripya thodi der me dubara try karein.';
      }
      const errorMsg = {
        id: 'err_' + Date.now(),
        role: 'assistant',
        text: `⚠️ ${errorDetail}`,
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      if (activeRequestIdRef.current === requestId) {
        setLoading(false);
        abortControllerRef.current = null;
        if (window.innerWidth >= 768) {
          setTimeout(() => {
            textareaRef.current?.focus();
          }, 50);
        }
      }
    }
  };

  const handleKeyDown = (e) => {
    const isMobileOrTouch =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)')?.matches || window.innerWidth < 768);

    if (e.key === 'Enter' && !e.shiftKey && !isMobileOrTouch) {
      e.preventDefault();
      if (!loading) handleSend();
    } else if (e.key === 'Escape') {
      if (showQuickMenu) {
        setShowQuickMenu(false);
      } else if (isRecording) {
        stopSpeechRecognition();
      } else {
        onClose();
      }
    }
  };

  const handleTextareaInput = (e) => {
    setQuery(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
  };

  const formatTimer = (sec) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${mins}:${s < 10 ? '0' : ''}${s}`;
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-stretch sm:items-center justify-center bg-black/75 sm:bg-black/80 sm:backdrop-blur-sm sm:p-4 overscroll-none"
      onClick={onClose}
    >
      <div
        style={
          mobileViewportRect
            ? {
                position: 'fixed',
                top: `${mobileViewportRect.offsetTop}px`,
                left: 0,
                right: 0,
                height: `${mobileViewportRect.height}px`,
              }
            : undefined
        }
        className="w-full sm:max-w-2xl h-[100dvh] sm:h-[86vh] sm:max-h-[780px] bg-[#F8FAFC] dark:bg-[#090A0F] border-0 sm:border border-slate-200 dark:border-[#1E293B] rounded-none sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden overscroll-contain"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ================= TOP MODERN CHATGPT HEADER (iPhone Safe-Area Aware) ================= */}
        <div className="shrink-0 min-h-[3.5rem] sm:h-14 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-2.5 sm:py-0 border-b border-slate-200/80 dark:border-[#1E293B] flex items-center justify-between px-3.5 sm:px-6 bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <DoxieIcon size={32} className="shadow-md shadow-sky-500/20" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                  Doxie
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse shrink-0" />
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                Documents &amp; App Guide Assistant
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Language toggle for Voice Recognition (Hindi <-> English) */}
            <button
              type="button"
              onClick={() => {
                const next = voiceLang === 'hi-IN' ? 'en-IN' : 'hi-IN';
                setVoiceLang(next);
                toast.info(`Voice input set to: ${next === 'hi-IN' ? '🇮🇳 Hindi / Hinglish' : '🌐 Indian English'}`);
              }}
              title="Voice Language (Tap to switch Hindi / English)"
              className="px-2 py-1 rounded-xl text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182030] border border-slate-200 dark:border-[#1E293B] transition-colors flex items-center gap-1 cursor-pointer"
            >
              <Globe size={11} className="text-sky-500" />
              <span>{voiceLang === 'hi-IN' ? 'हिन्दी' : 'English'}</span>
            </button>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearChat}
                title="New Chat / नया चैट"
                className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#182030] transition-colors cursor-pointer"
              >
                <RotateCcw size={15} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Close (Esc)"
              aria-label="Close Doxie"
              className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-[#182030] dark:hover:bg-[#222c42] text-slate-700 dark:text-white border border-slate-200/80 dark:border-[#2A354A] flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0"
            >
              <X size={18} strokeWidth={2.4} />
            </button>
          </div>
        </div>

        {/* ================= MESSAGES SCROLL CANVAS ================= */}
        <div
          onClick={() => showQuickMenu && setShowQuickMenu(false)}
          className="flex-1 min-h-0 overflow-y-auto px-3 py-4 sm:px-6 space-y-5 overscroll-contain no-scrollbar"
        >
          {/* Empty State / Welcome Screen */}
          {messages.length === 0 && (
            <div className="py-4 sm:py-10 flex flex-col items-center text-center max-w-lg mx-auto">
              <DoxieIcon size={52} className="mb-3 shadow-lg shadow-sky-500/25" />
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                Namaste! Main Doxie hoon
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm leading-relaxed">
                Apne parivaar ke documents (Aadhaar, PAN, Bills, Medical) ki details puchein ya app use karne me koi bhi help lein.
              </p>

              {/* Prompt Suggestion Chips */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full mt-5 text-left">
                {suggestionCards.map((card, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handleSend(card.query)}
                    className="p-3 rounded-2xl border border-slate-200/80 dark:border-[#1E293B] bg-white hover:bg-slate-50 dark:bg-[#121622] dark:hover:bg-[#182030] transition-all text-left group cursor-pointer active:scale-98 shadow-2xs"
                  >
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors flex items-center justify-between">
                      <span>{card.title}</span>
                      <ArrowUp size={12} className="rotate-45 opacity-40 group-hover:opacity-100 transition-opacity" />
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                      "{card.query}"
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Conversation History */}
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex w-full animate-fadeIn ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {isUser ? (
                  <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-br-sm px-3.5 sm:px-4 py-2.5 bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 text-white shadow-md shadow-sky-500/15 space-y-2">
                    {msg.attachedThumbs && msg.attachedThumbs.length > 1 ? (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {msg.attachedThumbs.map((thumbUrl, tIdx) => (
                          <img
                            key={tIdx}
                            src={thumbUrl}
                            alt={`Photo ${tIdx + 1}`}
                            className="w-16 h-16 rounded-xl border border-white/25 object-cover bg-black/20"
                          />
                        ))}
                      </div>
                    ) : msg.imageUrl ? (
                      <img
                        src={msg.imageUrl}
                        alt={msg.text}
                        className="max-h-44 w-auto rounded-xl border border-white/20 object-contain bg-black/20"
                      />
                    ) : null}
                    <p className="text-[14px] sm:text-sm leading-relaxed whitespace-pre-wrap font-medium">
                      {msg.text}
                    </p>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 sm:gap-3 max-w-[96%] sm:max-w-[88%]">
                    <DoxieIcon size={28} className="mt-0.5 shadow-sm" />

                    <div className="flex-1 min-w-0 space-y-2">
                      {msg.processingStage ? (
                        <div className="rounded-2xl rounded-tl-sm p-3.5 bg-white dark:bg-[#121622] border border-sky-200 dark:border-sky-500/30 shadow-xs space-y-3">
                          {/* Upload-Page Style Laser Scan Preview inside Chat */}
                          {msg.processingImageUrl && (
                            <div className="relative rounded-xl overflow-hidden border border-sky-400/40 bg-[#090A0F] h-44 flex items-center justify-center">
                              <img
                                src={msg.processingImageUrl}
                                alt="Scanning document"
                                className="w-full h-full object-contain opacity-80"
                              />
                              <div className="absolute inset-0 bg-[#090A0F]/45 flex flex-col items-center justify-center p-3 text-center">
                                <div
                                  className="pointer-events-none absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-sky-400 to-transparent shadow-[0_0_20px_rgba(56,189,248,0.95)] animate-laserScan"
                                  aria-hidden="true"
                                />
                                <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-300 bg-[#090A0F]/80 border border-sky-500/40 px-3 py-1 rounded-full shadow-lg">
                                  <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-ping" />
                                  <span>Doxie Smart Vision Active</span>
                                </div>
                              </div>
                            </div>
                          )}

                          <div className="flex items-center gap-2 text-xs font-bold text-sky-600 dark:text-sky-400">
                            <Loader2 size={14} className="animate-spin" />
                            <span>Doxie is analyzing your document...</span>
                          </div>
                          <div className="space-y-1.5 text-xs">
                            {[
                              { key: 'detecting', label: 'Detecting document edges (AI Snap)...' },
                              { key: 'enhancing', label: 'Cropping & enhancing clarity (Magic Clean)...' },
                              { key: 'scanning', label: 'Reading details & matching family member...' },
                            ].map((step, sIdx) => {
                              const order = ['detecting', 'enhancing', 'scanning'];
                              const currentIdx = order.indexOf(msg.processingStage);
                              const isDone = sIdx < currentIdx;
                              const isActive = sIdx === currentIdx;
                              return (
                                <div
                                  key={step.key}
                                  className={`flex items-center gap-2 ${
                                    isDone
                                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                      : isActive
                                      ? 'text-slate-900 dark:text-white font-semibold'
                                      : 'text-slate-400 dark:text-slate-600'
                                  }`}
                                >
                                  {isDone ? (
                                    <Check size={13} className="shrink-0" />
                                  ) : isActive ? (
                                    <Loader2 size={13} className="animate-spin shrink-0 text-sky-500" />
                                  ) : (
                                    <span className="w-3 h-3 rounded-full border border-slate-300 dark:border-slate-700 shrink-0" />
                                  )}
                                  <span>{step.label}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-2xl rounded-tl-sm px-3.5 sm:px-4 py-3 bg-white dark:bg-[#121622] border border-slate-200/80 dark:border-[#1E293B] shadow-xs space-y-2.5">
                          <FormattedMessage text={msg.text} />

                          {/* If Doxie asked what to do with attached photos, show 1-tap buttons */}
                          {msg.pendingPhotoFiles && msg.pendingPhotoFiles.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {[
                                { label: '📄 Make PDF', act: { action: 'pdf' }, text: 'PDF bana do' },
                                { label: '🗜️ Compress (<200KB)', act: { action: 'compress', targetKB: 200 }, text: '200KB compress karo' },
                                { label: '🔄 JPG', act: { action: 'convert', format: 'jpeg' }, text: 'JPG me convert karo' },
                                { label: '🔄 PNG', act: { action: 'convert', format: 'png' }, text: 'PNG me convert karo' },
                                { label: '🛡️ Save to Vault', act: { action: 'vault' }, text: 'Vault me save karo' },
                              ].map((btn) => (
                                <button
                                  key={btn.label}
                                  type="button"
                                  onClick={() => {
                                    setAttachedFiles(
                                      msg.pendingPhotoFiles.map((f, i) => ({
                                        id: `reatt_${Date.now()}_${i}`,
                                        file: f,
                                        previewUrl: URL.createObjectURL(f),
                                        name: f.name,
                                        size: f.size,
                                      }))
                                    );
                                    setTimeout(() => handleProcessAttachedPhotos(btn.text, btn.act), 20);
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#182030] dark:hover:bg-[#222c42] text-slate-800 dark:text-sky-400 border border-slate-200/90 dark:border-[#1E293B] text-[11px] font-bold transition-all cursor-pointer active:scale-95"
                                >
                                  {btn.label}
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Processed PDF / Compressed / Converted Results */}
                          {msg.processedResults && msg.processedResults.length > 0 && (
                            <div className="space-y-2 pt-1">
                              {msg.processedResults.map((resItem, rIdx) => (
                                <div
                                  key={rIdx}
                                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200/90 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-[200px]">
                                        {resItem.name}
                                      </span>
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30">
                                        {resItem.badge}
                                      </span>
                                    </div>
                                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                      {formatBytes(resItem.originalSize)} → <strong className="text-slate-800 dark:text-slate-200">{formatBytes(resItem.newSize)}</strong>
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <a
                                      href={resItem.downloadUrl}
                                      download={resItem.name}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-[11px] font-bold shadow-xs border border-sky-400/30 active:scale-95"
                                    >
                                      <Download size={12} />
                                      <span>Download</span>
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => handleInChatFileSelected(resItem.file)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#182030] dark:hover:bg-[#222c42] text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-[#1E293B] text-[11px] font-bold cursor-pointer active:scale-95"
                                    >
                                      <Upload size={11} className="text-sky-500" />
                                      <span>Save</span>
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* In-Chat 1-Tap Document Upload & Save Card */}
                      {msg.uploadDraft && (
                        <div className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#121622] p-3.5 shadow-sm space-y-3">
                          {msg.uploadDraft.status === 'saved' ? (
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                                <Check size={15} />
                                <span>Saved to Vault!</span>
                              </div>
                              {msg.uploadDraft.savedDocId && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    navigate(`/vault/documents/${msg.uploadDraft.savedDocId}`);
                                  }}
                                  className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/20 transition-colors cursor-pointer"
                                >
                                  <span>Open Document</span>
                                  <ExternalLink size={12} />
                                </button>
                              )}
                            </div>
                          ) : msg.uploadDraft.status === 'cancelled' ? (
                            <div className="text-xs text-slate-400 italic">Upload cancelled.</div>
                          ) : (
                            <>
                              {/* Cropped / Enhanced Image Preview (ChatGPT/Gemini Style) */}
                              {msg.uploadDraft.previewUrl && (
                                <div className="space-y-2">
                                  <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-[#1E293B] bg-white">
                                    <img
                                      src={msg.uploadDraft.previewUrl}
                                      alt={msg.uploadDraft.title}
                                      className="w-full max-h-56 object-contain bg-white"
                                    />
                                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/90 text-white shadow-sm">
                                      {msg.uploadDraft.autoCropped ? '✓ AI Cropped & Enhanced' : 'Attached Photo'}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-end">
                                    <button
                                      type="button"
                                      onClick={() => setCropTargetMsgId(msg.id)}
                                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                                    >
                                      <Crop size={11} />
                                      <span>Adjust Crop / White BG</span>
                                    </button>
                                  </div>
                                </div>
                              )}

                              {/* Editable Title + Category */}
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={msg.uploadDraft.title}
                                  onChange={(e) => updateUploadDraft(msg.id, { title: e.target.value })}
                                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B0F19] text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                                  placeholder="Document Title"
                                />
                                <span className="shrink-0 px-2 py-1 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 text-[10px] font-bold">
                                  {msg.uploadDraft.category}
                                </span>
                              </div>

                              {/* 1-Tap Family Member Pills */}
                              {familyMembers.length > 0 && (
                                <div className="space-y-1.5">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                    Save for Member:
                                  </span>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <button
                                      type="button"
                                      onClick={() => updateUploadDraft(msg.id, { assignedMemberId: '' })}
                                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${
                                        !msg.uploadDraft.assignedMemberId
                                          ? 'bg-sky-500 text-white border-sky-500 shadow-xs'
                                          : 'bg-slate-50 dark:bg-[#0B0F19] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#1E293B] hover:border-sky-400'
                                      }`}
                                    >
                                      Family / Joint
                                    </button>
                                    {familyMembers.map((fm) => {
                                      const fid = (fm._id || fm.id)?.toString();
                                      const isSelected = msg.uploadDraft.assignedMemberId?.toString() === fid;
                                      const firstName = (fm.name || 'Member').split(' ')[0];
                                      return (
                                        <button
                                          key={fid}
                                          type="button"
                                          onClick={() => updateUploadDraft(msg.id, { assignedMemberId: fid })}
                                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${
                                            isSelected
                                              ? 'bg-sky-500 text-white border-sky-500 shadow-xs'
                                              : 'bg-slate-50 dark:bg-[#0B0F19] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#1E293B] hover:border-sky-400'
                                          }`}
                                        >
                                          {firstName}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* Optional Back Side for 2-Sided Image Docs */}
                              {msg.uploadDraft.file?.type?.startsWith('image/') && (
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  {msg.uploadDraft.backFile ? (
                                    <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                                      <Check size={12} />
                                      <span className="truncate max-w-[170px]">Back: {msg.uploadDraft.backFile.name}</span>
                                      <button
                                        type="button"
                                        onClick={() => updateUploadDraft(msg.id, { backFile: null })}
                                        className="text-slate-400 hover:text-red-500 ml-1 cursor-pointer"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        backTargetMsgIdRef.current = msg.id;
                                        backFileInputRef.current?.click();
                                      }}
                                      className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 font-semibold hover:underline cursor-pointer"
                                    >
                                      <Plus size={12} />
                                      <span>Add Back Side (Optional)</span>
                                    </button>
                                  )}
                                </div>
                              )}

                              {/* Friendly Duplicate Warning */}
                              {msg.uploadDraft.duplicateWarning && (
                                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-300 space-y-2">
                                  <div className="flex items-start gap-1.5 font-semibold">
                                    <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-500" />
                                    <span>
                                      {msg.uploadDraft.duplicateWarning.message ||
                                        'Yeh document pehle se vault me saved lag raha hai.'}
                                    </span>
                                  </div>
                                  {msg.uploadDraft.duplicateWarning.existingDocId && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onClose();
                                        navigate(`/vault/documents/${msg.uploadDraft.duplicateWarning.existingDocId}`);
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#0B0F19] border border-amber-300 dark:border-amber-500/40 font-bold text-amber-700 dark:text-amber-300 cursor-pointer"
                                    >
                                      <span>View Existing</span>
                                      <ExternalLink size={11} />
                                    </button>
                                  )}
                                </div>
                              )}

                              {msg.uploadDraft.error && (
                                <p className="text-[11px] text-red-500 font-medium">{msg.uploadDraft.error}</p>
                              )}

                              {/* Save / Cancel Action Row */}
                              <div className="flex items-center gap-2 pt-0.5">
                                <button
                                  type="button"
                                  disabled={msg.uploadDraft.status === 'saving'}
                                  onClick={() => handleConfirmInChatUpload(msg.id, Boolean(msg.uploadDraft.duplicateWarning))}
                                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-xs font-bold shadow-sm cursor-pointer active:scale-98 disabled:opacity-60"
                                >
                                  {msg.uploadDraft.status === 'saving' ? (
                                    <>
                                      <Loader2 size={13} className="animate-spin" />
                                      <span>Saving...</span>
                                    </>
                                  ) : (
                                    <>
                                      <Check size={13} />
                                      <span>{msg.uploadDraft.duplicateWarning ? 'Save Anyway' : 'Save to Vault'}</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={msg.uploadDraft.status === 'saving'}
                                  onClick={() => updateUploadDraft(msg.id, { status: 'cancelled' })}
                                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#182030] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      )}

                      {/* 1-Tap Copyable Value Chip */}
                      {msg.copyableValue && (
                        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/30 text-sky-800 dark:text-sky-300 text-xs font-mono font-bold">
                          <span className="truncate max-w-[200px] sm:max-w-none">{msg.copyableValue}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.copyableValue)}
                            className="p-1 rounded-md hover:bg-sky-100 dark:hover:bg-sky-500/20 transition-colors cursor-pointer shrink-0"
                            title="Copy Value"
                          >
                            {copiedValue === msg.copyableValue ? <Check size={12} /> : <Copy size={12} />}
                          </button>
                        </div>
                      )}

                      {/* 1-Tap App Guide Navigation Button */}
                      {msg.navigationRoute && (
                        <div className="pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              navigate(msg.navigationRoute);
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl bg-gradient-to-r from-sky-500/10 to-indigo-500/10 hover:from-sky-500/20 hover:to-indigo-500/20 text-sky-700 dark:text-sky-300 border border-sky-300/60 dark:border-sky-500/30 transition-all cursor-pointer active:scale-95"
                          >
                            <span>{msg.navigationLabel || 'Open Page'}</span>
                            <ExternalLink size={12} />
                          </button>
                        </div>
                      )}

                      {/* Matched Documents Source Chips */}
                      {msg.matchedDocs && msg.matchedDocs.length > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap pt-1">
                          <span className="text-[10px] uppercase font-bold text-slate-400">Source:</span>
                          {msg.matchedDocs.map((doc, idx) => {
                            const docId = doc.id || doc._id;
                            if (!docId) return null;
                            return (
                              <button
                                key={docId || idx}
                                type="button"
                                onClick={() => {
                                  onClose();
                                  navigate(`/vault/documents/${docId}`);
                                }}
                                className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-white dark:bg-[#182030] text-slate-700 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 border border-slate-200 dark:border-[#1E293B] transition-colors cursor-pointer"
                              >
                                <FileText size={11} className="text-sky-500" />
                                <span className="truncate max-w-[150px]">{doc.title}</span>
                                <ExternalLink size={10} className="opacity-60" />
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Message Actions: Copy + Text-To-Speech (Listen / Suniye) */}
                      <div className="flex items-center gap-3 pt-0.5 pl-1">
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.text, msg.id)}
                          className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300 transition-colors cursor-pointer"
                        >
                          {copiedMsgId === msg.id ? (
                            <>
                              <Check size={12} className="text-sky-500" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy size={12} />
                              <span>Copy</span>
                            </>
                          )}
                        </button>

                        {/* Audio Read-Aloud (Text to Speech) */}
                        <button
                          type="button"
                          onClick={() => handleSpeakMessage(msg.text, msg.id)}
                          className={`inline-flex items-center gap-1 text-[11px] transition-colors cursor-pointer ${
                            speakingMsgId === msg.id
                              ? 'text-sky-600 dark:text-sky-400 font-bold'
                              : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300'
                          }`}
                        >
                          {speakingMsgId === msg.id ? (
                            <>
                              <Square size={11} className="fill-current text-red-500" />
                              <span className="text-red-500">Stop</span>
                            </>
                          ) : (
                            <>
                              <Volume2 size={12} />
                              <span>Listen</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Typing Indicator */}
          {loading && (
            <div className="w-full space-y-2 animate-fadeIn pl-1">
              <div className="flex items-center gap-2 mb-1">
                <DoxieIcon size={24} className="shadow-xs animate-pulse" />
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Doxie is thinking...
                </span>
              </div>
              <div className="pl-8 flex items-center gap-1.5 py-1">
                <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse" style={{ animationDelay: '0ms' }} />
                <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" style={{ animationDelay: '200ms' }} />
                <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" style={{ animationDelay: '400ms' }} />
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* ================= CHATGPT-GRADE INPUT CAPSULE (MOBILE KEYBOARD OPTIMIZED) ================= */}
        <div className="shrink-0 border-t border-slate-200/80 dark:border-[#1E293B] bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-md p-2.5 sm:p-4 pb-[max(0.65rem,env(safe-area-inset-bottom))]">
          {/* Active Voice Waveform HUD Banner */}
          {isRecording && (
            <div className="mb-2 p-2.5 rounded-2xl bg-gradient-to-r from-red-500/10 via-sky-500/10 to-indigo-500/10 border border-sky-500/30 flex items-center justify-between animate-fadeIn">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping shrink-0" />
                <div className="flex items-center gap-1 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <span>Listening... {formatTimer(recordingSeconds)}</span>
                  <span className="text-[10px] font-mono text-sky-600 dark:text-sky-400 ml-1">
                    ({voiceLang === 'hi-IN' ? 'हिन्दी' : 'English'})
                  </span>
                </div>
                {speechInterim && (
                  <span className="text-xs text-slate-500 truncate max-w-[120px] italic">
                    "{speechInterim}"
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={stopSpeechRecognition}
                className="px-2.5 py-1 rounded-xl bg-slate-200 dark:bg-[#182030] text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-300 dark:hover:bg-[#222c42] transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          )}

          {/* Hidden File Inputs for 1-Tap In-Chat Upload, Photo Tray (Max 3), & Optional Back Side */}
          <input
            ref={photoToolInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = e.target.files;
              if (files && files.length > 0) {
                handleAttachPhotos(files);
              }
              e.target.value = '';
            }}
          />
          <input
            ref={docFileInputRef}
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) handleInChatFileSelected(file);
            }}
          />
          <input
            ref={backFileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              const targetId = backTargetMsgIdRef.current;
              if (file && targetId) {
                updateUploadDraft(targetId, { backFile: file });
              }
            }}
          />

          {/* ChatGPT 2-Row Composer Pill */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const droppedFiles = Array.from(e.dataTransfer?.files || []);
              if (droppedFiles.length > 0 && droppedFiles.every((f) => f.type?.startsWith('image/'))) {
                handleAttachPhotos(droppedFiles);
              } else if (droppedFiles[0]) {
                handleInChatFileSelected(droppedFiles[0]);
              }
            }}
            className="relative w-full rounded-[24px] border border-slate-300/90 dark:border-[#1E293B] bg-slate-50 dark:bg-[#121622] focus-within:border-sky-500 dark:focus-within:border-sky-500/60 focus-within:bg-white dark:focus-within:bg-[#141A29] focus-within:shadow-lg focus-within:shadow-sky-500/10 px-3.5 pt-2.5 pb-2 transition-all"
          >
            {/* Quick Actions Popover Menu */}
            {showQuickMenu && (
              <div className="absolute bottom-full left-0 mb-2 w-72 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#121622] shadow-xl p-1.5 z-20 animate-fadeIn">
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickMenu(false);
                    photoToolInputRef.current?.click();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182030] transition-colors cursor-pointer text-left"
                >
                  <ImageIcon size={14} className="text-sky-500 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold">Select Photos (Max 3)</div>
                    <div className="text-[10px] text-slate-400">PDF banayein, compress ya convert karein</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickMenu(false);
                    docFileInputRef.current?.click();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182030] transition-colors cursor-pointer text-left"
                >
                  <Upload size={14} className="text-indigo-400 shrink-0" />
                  <span>Scan &amp; Save Doc to Vault</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSend('Family ke emergency blood group aur insurance details dikhao')}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182030] transition-colors cursor-pointer text-left"
                >
                  <Sparkles size={14} className="text-sky-400 shrink-0" />
                  <span>Emergency &amp; Insurance</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSend('Kaunse documents jald expire hone wale hain?')}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182030] transition-colors cursor-pointer text-left"
                >
                  <FileText size={14} className="text-amber-500 shrink-0" />
                  <span>Check Expiring Docs</span>
                </button>
              </div>
            )}

            {/* Attached Photos Input Tray (Max 3) — stays in input until user tells Doxie what to do */}
            {attachedFiles.length > 0 && (
              <div className="pb-2.5 mb-2 border-b border-slate-200/80 dark:border-[#1E293B] space-y-2">
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
                  {attachedFiles.map((item) => (
                    <div
                      key={item.id}
                      className="relative shrink-0 w-14 h-14 rounded-xl overflow-hidden border border-slate-300 dark:border-[#263248] bg-slate-200 dark:bg-[#0B0F19]"
                    >
                      <img
                        src={item.previewUrl}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-0 inset-x-0 bg-black/70 text-white text-[9px] font-mono text-center py-0.5 truncate px-0.5">
                        {formatBytes(item.size)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeAttachedPhoto(item.id)}
                        title="Remove photo"
                        className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/75 hover:bg-red-600 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X size={10} />
                      </button>
                    </div>
                  ))}
                  {attachedFiles.length < 3 && (
                    <button
                      type="button"
                      onClick={() => photoToolInputRef.current?.click()}
                      title="Add more photos (max 3)"
                      className="shrink-0 w-14 h-14 rounded-xl border border-dashed border-slate-300 dark:border-[#263248] text-slate-400 hover:text-sky-500 hover:border-sky-500/60 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors"
                    >
                      <Plus size={15} />
                      <span className="text-[9px] font-bold">{attachedFiles.length}/3</span>
                    </button>
                  )}
                </div>

                {/* 1-Tap Quick Action Chips */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {[
                    { label: '📄 PDF Banayein', act: { action: 'pdf' }, text: 'PDF bana do' },
                    { label: '🗜️ Compress (<200KB)', act: { action: 'compress', targetKB: 200 }, text: '200KB me compress karo' },
                    { label: '🔄 PNG', act: { action: 'convert', format: 'png' }, text: 'PNG me convert karo' },
                    { label: '🔄 JPG', act: { action: 'convert', format: 'jpeg' }, text: 'JPG me convert karo' },
                    { label: '🛡️ Save to Vault', act: { action: 'vault' }, text: 'Vault me save karo' },
                  ].map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      disabled={loading}
                      onClick={() => handleProcessAttachedPhotos(chip.text, chip.act)}
                      className="shrink-0 px-2.5 py-1 rounded-xl bg-white dark:bg-[#182030] hover:bg-sky-50 dark:hover:bg-[#222c42] text-slate-700 dark:text-sky-300 border border-slate-200 dark:border-[#263248] text-[11px] font-bold transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Top Row: Full-Width Auto-Expanding Textarea (Never disabled while loading) */}
            <textarea
              ref={textareaRef}
              rows={1}
              enterKeyHint="enter"
              autoCapitalize="sentences"
              autoCorrect="on"
              spellCheck={true}
              placeholder={
                isRecording
                  ? 'Listening... bol rahe hain...'
                  : attachedFiles.length > 0
                  ? 'Batayein kya karna hai (e.g. 200kb pdf bana do, png me convert karo)...'
                  : loading
                  ? 'Doxie jawab likh rahi hai... agla sawal type kar sakte hain'
                  : 'Message Doxie... (docs ya app help puchiye)'
              }
              value={query}
              onChange={handleTextareaInput}
              onKeyDown={handleKeyDown}
              onPaste={(e) => {
                const pastedFiles = Array.from(e.clipboardData?.files || []);
                if (pastedFiles.length > 0) {
                  e.preventDefault();
                  if (pastedFiles.every((f) => f.type?.startsWith('image/'))) {
                    handleAttachPhotos(pastedFiles);
                  } else {
                    handleInChatFileSelected(pastedFiles[0]);
                  }
                }
              }}
              className="w-full bg-transparent outline-none text-[16px] sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none max-h-32 py-1 font-normal leading-relaxed"
            />

            {/* Bottom Toolbar Row: Left (+ Quick Actions & Attach) | Right (Mic + Send/Stop) */}
            <div className="flex items-center justify-between gap-2 pt-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowQuickMenu((prev) => !prev)}
                  title="Quick Actions & Photos (Max 3)"
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
                    showQuickMenu
                      ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400 rotate-45'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#182030]'
                  }`}
                >
                  <Plus size={17} strokeWidth={2.2} />
                </button>
                <button
                  type="button"
                  onClick={() => photoToolInputRef.current?.click()}
                  disabled={loading}
                  title="Select Photos (Max 3) — PDF / Compress / Convert"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-sky-600 dark:text-slate-400 dark:hover:text-sky-400 hover:bg-slate-200/70 dark:hover:bg-[#182030] transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  <Paperclip size={16} />
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  title={isRecording ? 'Stop Listening' : 'Speak your query (Hindi ya English)'}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
                    isRecording
                      ? 'bg-red-500 text-white animate-pulse shadow-md shadow-red-500/30'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#182030]'
                  }`}
                >
                  {isRecording ? <MicOff size={16} /> : <Mic size={17} />}
                </button>

                {loading ? (
                  <button
                    type="button"
                    onClick={handleStopGenerating}
                    title="Stop Generating"
                    className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 active:scale-95 transition-all cursor-pointer shadow-md"
                  >
                    <Square size={12} fill="currentColor" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSend()}
                    disabled={!query.trim() && attachedFiles.length === 0}
                    title="Send Message"
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                      query.trim() || attachedFiles.length > 0
                        ? 'bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white active:scale-95 shadow-md shadow-sky-500/25 border border-sky-400/30 cursor-pointer'
                        : 'bg-slate-200 dark:bg-[#182030] text-slate-400 dark:text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    <ArrowUp size={17} strokeWidth={2.6} />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="text-center text-[10px] text-slate-400 dark:text-slate-500 mt-1.5 font-normal select-none truncate">
            Doxie • Encrypted Family Vault &amp; App Guide
          </div>
        </div>
      </div>

      {/* Optional Manual Crop / White BG Adjust Modal (Only if user clicks Adjust Crop) */}
      {(() => {
        const cropMsg = cropTargetMsgId ? messages.find((m) => m.id === cropTargetMsgId) : null;
        const cropDraft = cropMsg?.uploadDraft;
        if (!cropDraft) return null;
        return (
          <DocumentCropperModal
            isOpen={true}
            file={cropDraft.rawFile || cropDraft.file}
            onApplyCrop={(croppedFile) => {
              const newPreview = URL.createObjectURL(croppedFile);
              updateUploadDraft(cropTargetMsgId, {
                file: croppedFile,
                previewUrl: newPreview,
                autoCropped: true,
              });
              setCropTargetMsgId(null);
            }}
            onSkip={() => setCropTargetMsgId(null)}
            onClose={() => setCropTargetMsgId(null)}
          />
        );
      })()}
    </div>,
    document.body
  );
}
