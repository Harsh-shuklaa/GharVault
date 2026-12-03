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
} from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import DoxieIcon from './DoxieIcon';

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

  // Mobile Visual Viewport rect tracking for iPhone Safari keyboard-safe layout
  const [mobileViewportRect, setMobileViewportRect] = useState(null);

  const navigate = useNavigate();
  const { toast } = useToast();
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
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
    const userMsgId = 'user_' + Date.now();
    const newMsg = { id: userMsgId, role: 'user', text: '🎙️ [Voice Audio Query...]' };
    setMessages((prev) => [...prev, newMsg]);
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('audio', audioBlob, 'voice_query.webm');

      const res = await api.askVaultAIAudio(formData);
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
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      console.error('Audio query failed:', err);
      setMessages((prev) => [
        ...prev,
        { id: 'err_' + Date.now(), role: 'assistant', text: `⚠️ Voice search failed: ${err.message}` },
      ]);
    } finally {
      setLoading(false);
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

  const handleCopy = (val, msgId = null) => {
    if (!val) return;
    navigator.clipboard.writeText(val);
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
    setMessages([]);
    setQuery('');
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

  const handleStopGenerating = () => {
    activeRequestIdRef.current += 1;
    setLoading(false);
  };

  const handleSend = async (textToSend) => {
    const q = (textToSend || query).trim();
    if (!q || loading) return;

    stopSpeechRecognition();
    stopTextToSpeech();
    setShowQuickMenu(false);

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
      const res = await api.askVaultAI(q);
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
      if (activeRequestIdRef.current !== requestId) return;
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
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-4 sm:px-6 space-y-5 overscroll-contain no-scrollbar">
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
                  <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-br-sm px-3.5 sm:px-4 py-2.5 bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 text-white shadow-md shadow-sky-500/15">
                    <p className="text-[14px] sm:text-sm leading-relaxed whitespace-pre-wrap font-medium">
                      {msg.text}
                    </p>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 sm:gap-3 max-w-[96%] sm:max-w-[88%]">
                    <DoxieIcon size={28} className="mt-0.5 shadow-sm" />

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="rounded-2xl rounded-tl-sm px-3.5 sm:px-4 py-3 bg-white dark:bg-[#121622] border border-slate-200/80 dark:border-[#1E293B] shadow-xs">
                        <FormattedMessage text={msg.text} />
                      </div>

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
                          {msg.matchedDocs.map((doc, idx) => (
                            <button
                              key={doc.id || idx}
                              type="button"
                              onClick={() => {
                                onClose();
                                navigate(`/vault/documents/${doc.id}`);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-white dark:bg-[#182030] text-slate-700 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 border border-slate-200 dark:border-[#1E293B] transition-colors cursor-pointer"
                            >
                              <FileText size={11} className="text-sky-500" />
                              <span className="truncate max-w-[150px]">{doc.title}</span>
                              <ExternalLink size={10} className="opacity-60" />
                            </button>
                          ))}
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

          {/* ChatGPT 2-Row Composer Pill */}
          <div className="relative w-full rounded-[24px] border border-slate-300/90 dark:border-[#1E293B] bg-slate-50 dark:bg-[#121622] focus-within:border-sky-500 dark:focus-within:border-sky-500/60 focus-within:bg-white dark:focus-within:bg-[#141A29] focus-within:shadow-lg focus-within:shadow-sky-500/10 px-3.5 pt-2.5 pb-2 transition-all">
            {/* Quick Actions Popover Menu */}
            {showQuickMenu && (
              <div className="absolute bottom-full left-0 mb-2 w-60 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#121622] shadow-xl p-1.5 z-20 animate-fadeIn">
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickMenu(false);
                    onClose();
                    navigate('/vault/upload');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182030] transition-colors cursor-pointer text-left"
                >
                  <Upload size={14} className="text-sky-500 shrink-0" />
                  <span>Upload New Document</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSend('Family ke emergency blood group aur insurance details dikhao')}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182030] transition-colors cursor-pointer text-left"
                >
                  <Sparkles size={14} className="text-emerald-500 shrink-0" />
                  <span>Emergency & Insurance</span>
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
                  : loading
                  ? 'Doxie jawab likh rahi hai... agla sawal type kar sakte hain'
                  : 'Message Doxie... (docs ya app help puchiye)'
              }
              value={query}
              onChange={handleTextareaInput}
              onKeyDown={handleKeyDown}
              className="w-full bg-transparent outline-none text-[16px] sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none max-h-32 py-1 font-normal leading-relaxed"
            />

            {/* Bottom Toolbar Row: Left (+ Quick Actions) | Right (Mic + Send/Stop) */}
            <div className="flex items-center justify-between gap-2 pt-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowQuickMenu((prev) => !prev)}
                  title="Quick Actions & Upload"
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
                    showQuickMenu
                      ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400 rotate-45'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#182030]'
                  }`}
                >
                  <Plus size={17} strokeWidth={2.2} />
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
                    disabled={!query.trim()}
                    title="Send Message"
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                      query.trim()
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
    </div>,
    document.body
  );
}
