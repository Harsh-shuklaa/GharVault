import React, { useEffect, useState } from 'react';
import {
  Flame,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  IndianRupee,
  Clock,
  Trash2,
  Play,
  PackageCheck,
  Phone,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  X,
  Truck,
} from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';

const OFFICIAL_BOOKING = {
  Indane: { call: '8454955555', whatsapp: '7588888824', label: 'Indane Missed Call' },
  'HP Gas': { call: '9493602222', whatsapp: '9222201122', label: 'HP Gas Missed Call' },
  'Bharat Gas': { call: '7710955555', whatsapp: '1800224344', label: 'Bharat Gas Missed Call' },
  Other: { call: '', whatsapp: '', label: 'Agency Phone' },
};

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function todayInputValue() {
  return new Date().toISOString().split('T')[0];
}

export default function GasTrackerPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);
  const [cylinders, setCylinders] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBookingOpen, setIsBookingOpen] = useState(false);
  const [showOptional, setShowOptional] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  const [form, setForm] = useState({
    provider: 'Indane',
    status: 'in_use',
    deliveredDate: todayInputValue(),
    startedUsingDate: todayInputValue(),
    expectedDays: 45,
    pricePaid: 850,
    consumerNumber: '',
    agencyPhone: '',
    notes: '',
  });

  const loadGasData = async () => {
    try {
      setLoading(true);
      const res = await api.getGasSummary();
      setSummary(res.summary || null);
      setCylinders(res.cylinders || []);

      const saved = res.summary?.savedProfile;
      setForm((prev) => ({
        ...prev,
        provider: saved?.provider || prev.provider,
        consumerNumber: saved?.consumerNumber || prev.consumerNumber,
        agencyPhone: saved?.agencyPhone || prev.agencyPhone,
        pricePaid: saved?.lastPrice || prev.pricePaid,
        expectedDays: res.summary?.avgDurationDays || prev.expectedDays,
      }));
    } catch (err) {
      toast?.error?.(err.message || 'Gas cylinder data load nahi ho paya');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGasData();
  }, []);

  const openModalWithPreset = (presetStatus = 'in_use') => {
    const saved = summary?.savedProfile;
    setForm((prev) => ({
      ...prev,
      status: presetStatus,
      provider: saved?.provider || prev.provider,
      consumerNumber: saved?.consumerNumber || prev.consumerNumber,
      agencyPhone: saved?.agencyPhone || prev.agencyPhone,
      pricePaid: saved?.lastPrice || prev.pricePaid,
      expectedDays: summary?.avgDurationDays || 45,
      deliveredDate: todayInputValue(),
      startedUsingDate: todayInputValue(),
      notes: '',
    }));
    setShowOptional(false);
    setIsModalOpen(true);
  };

  const handleAddCylinder = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      await api.addGasCylinder({
        ...form,
        deliveredDate: form.status === 'in_use' ? form.startedUsingDate : form.deliveredDate,
        expectedDays: Number(form.expectedDays) || 45,
        pricePaid: Number(form.pricePaid) || 0,
      });

      if (form.status === 'in_use') {
        toast?.success?.('Naya cylinder chalu ho gaya!');
      } else if (form.status === 'spare') {
        toast?.success?.('Spare cylinder ghar ke stock me add ho gaya!');
      } else {
        toast?.success?.('Refill booking save ho gayi!');
      }

      setIsModalOpen(false);
      await loadGasData();
    } catch (err) {
      toast?.error?.(err.message || 'Save nahi ho paya');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkEmpty = async (id) => {
    try {
      const res = await api.markGasCylinderEmpty(id, { autoStartSpare: true });
      if (res.startedSpare) {
        toast?.success?.('Purana khatam! Aapka spare cylinder automatically chalu ho gaya.');
      } else {
        toast?.success?.('Cylinder khatam mark ho gaya & history me save ho gaya!');
      }
      await loadGasData();
    } catch (err) {
      toast?.error?.(err.message || 'Update nahi ho paya');
    }
  };

  const handleMarkDelivered = async (id) => {
    try {
      await api.deliverGasCylinder(id, { deliveredDate: new Date().toISOString() });
      toast?.success?.('Cylinder ghar aa gaya (Spare me save ho gaya)!');
      await loadGasData();
    } catch (err) {
      toast?.error?.(err.message || 'Update nahi ho paya');
    }
  };

  const handleStartSpare = async (id) => {
    try {
      await api.startGasCylinder(id, { startedUsingDate: new Date().toISOString() });
      toast?.success?.('Cylinder ab kitchen me chalu (In Use) ho gaya!');
      await loadGasData();
    } catch (err) {
      toast?.error?.(err.message || 'Start nahi ho paya');
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.deleteGasCylinder(id);
      toast?.success?.('Record delete ho gaya');
      await loadGasData();
    } catch (err) {
      toast?.error?.(err.message || 'Delete nahi ho paya');
    }
  };

  const handleCopyConsumerId = (idText) => {
    if (!idText) return;
    navigator.clipboard.writeText(idText);
    setCopiedId(true);
    toast?.success?.('Consumer ID copy ho gaya!');
    setTimeout(() => setCopiedId(false), 2000);
  };

  const active = summary?.activeCylinder;
  const metrics = summary?.activeMetrics;
  const sparesAndBooked = cylinders.filter((c) => c.status === 'spare' || c.status === 'booked');
  const history = cylinders.filter((c) => c.status === 'empty');
  const hasSpare = sparesAndBooked.some((c) => c.status === 'spare');

  const progressColor =
    metrics?.alertLevel === 'critical'
      ? 'bg-gradient-to-r from-red-500 to-rose-600'
      : metrics?.alertLevel === 'warning'
        ? 'bg-gradient-to-r from-amber-400 to-orange-500'
        : 'bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600';

  const activeProvider = active?.provider || summary?.savedProfile?.provider || 'Indane';
  const bookingInfo = OFFICIAL_BOOKING[activeProvider] || OFFICIAL_BOOKING.Other;
  const displayConsumerNo = active?.consumerNumber || summary?.savedProfile?.consumerNumber;
  const displayAgencyPhone = active?.agencyPhone || summary?.savedProfile?.agencyPhone;

  return (
    <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5 tracking-tight">
            <span className="p-2 rounded-xl bg-orange-500/15 border border-orange-500/25 text-orange-500">
              <Flame size={20} />
            </span>
            <span>Gas Cylinder Tracker</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Aaj kaun sa cylinder chal raha hai, kitne din bache hain, aur kab book karna hai — sab 1 jagah.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openModalWithPreset('in_use')}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 hover:from-sky-400 hover:via-indigo-400 hover:to-blue-500 text-white text-xs font-bold shadow-md shadow-sky-500/25 border border-sky-400/30 transition-all cursor-pointer active:scale-95 min-h-[44px]"
        >
          <Plus size={16} strokeWidth={2.5} />
          <span>Naya Cylinder Add Karein</span>
        </button>
      </div>

      {/* ================= 1. ACTIVE CYLINDER HERO CARD ================= */}
      {loading ? (
        <div className="p-8 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#121622] text-center text-xs text-slate-500 dark:text-slate-400">
          Gas cylinder status load ho raha hai...
        </div>
      ) : active && metrics ? (
        <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#121622] shadow-sm space-y-5 relative overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600" />

          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" />
                  ABHI CHAL RAHA HAI
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-[#182030] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#1E293B]">
                  {active.provider}
                </span>
                {active.consumerNumber && (
                  <button
                    type="button"
                    onClick={() => handleCopyConsumerId(active.consumerNumber)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#182030] hover:bg-slate-200 dark:hover:bg-[#222c42] border border-slate-200 dark:border-[#1E293B] cursor-pointer"
                    title="Copy Consumer ID"
                  >
                    <span>ID: {active.consumerNumber}</span>
                    {copiedId ? <Check size={11} className="text-sky-500" /> : <Copy size={11} />}
                  </button>
                )}
              </div>

              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {metrics.daysRemaining > 0
                    ? `~${metrics.daysRemaining} din bache hain`
                    : metrics.daysRemaining === 0
                      ? 'Aaj khatam hone wala hai!'
                      : `${Math.abs(metrics.daysRemaining)} din extra chal gaya!`}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Lagaya tha: <strong className="text-slate-800 dark:text-slate-200">{formatDate(active.startedUsingDate || active.deliveredDate)}</strong>
                  {' • '}
                  Lagbhag khatam hoga: <strong className="text-slate-800 dark:text-slate-200">{formatDate(metrics.expectedEmptyDate)}</strong>
                </p>
              </div>
            </div>

            {/* 1-Tap Action Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              {metrics.alertLevel !== 'normal' && (
                <span
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border ${
                    metrics.alertLevel === 'critical'
                      ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30'
                      : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                  }`}
                >
                  <AlertTriangle size={14} />
                  <span>Refill Book Karein!</span>
                </span>
              )}

              <button
                type="button"
                onClick={() => setIsBookingOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#182030] dark:hover:bg-[#222c42] text-slate-800 dark:text-neutral-200 border border-slate-200/90 dark:border-[#1E293B] text-xs font-bold transition-all cursor-pointer active:scale-95 min-h-[42px]"
              >
                <Phone size={14} className="text-sky-500" />
                <span>Book Refill</span>
              </button>

              <button
                type="button"
                onClick={() => handleMarkEmpty(active._id)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 hover:from-sky-400 hover:via-indigo-400 hover:to-blue-500 text-white text-xs font-bold shadow-md shadow-sky-500/25 border border-sky-400/30 transition-all cursor-pointer active:scale-95 min-h-[42px]"
              >
                <CheckCircle2 size={14} />
                <span>{hasSpare ? 'Khatam! Spare Lagao' : 'Gas Khatam Ho Gayi'}</span>
              </button>
            </div>
          </div>

          {/* Fuel Gauge Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{metrics.daysUsed} din use ho chuka (Avg ~{metrics.expectedDays} din)</span>
              <span className="font-mono font-bold text-slate-700 dark:text-slate-200">{metrics.progressPct}% used</span>
            </div>
            <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-[#0B0F19] border border-slate-200/60 dark:border-[#1E293B] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${progressColor}`}
                style={{ width: `${metrics.progressPct}%` }}
              />
            </div>
          </div>
        </div>
      ) : (
        /* Super Simple Onboarding Card when no active cylinder */
        <div className="p-6 sm:p-8 rounded-2xl border border-dashed border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#121622] text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-orange-500/15 border border-orange-500/25 text-orange-500 flex items-center justify-center mx-auto">
            <Flame size={24} />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Abhi koi cylinder active nahi hai
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Bas itna batayein ki kitchen wala cylinder kab lagaya tha — baki din aur refill reminder hum khud track kar lenge!
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => openModalWithPreset('in_use')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-xs font-bold shadow-md shadow-sky-500/25 border border-sky-400/30 transition-all cursor-pointer active:scale-95 min-h-[44px]"
            >
              <Flame size={15} />
              <span>Abhi Wala Cylinder Add Karein</span>
            </button>
            <button
              type="button"
              onClick={() => openModalWithPreset('spare')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#182030] dark:hover:bg-[#222c42] text-slate-800 dark:text-neutral-200 border border-slate-200/90 dark:border-[#1E293B] text-xs font-bold transition-all cursor-pointer active:scale-95 min-h-[44px]"
            >
              <PackageCheck size={15} className="text-sky-500" />
              <span>Extra Spare Add Karein</span>
            </button>
          </div>
        </div>
      )}

      {/* ================= 2. SIMPLE 3-CARD STATS ROW ================= */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#121622] flex items-center justify-between sm:block">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
              <Clock size={13} className="text-sky-500" />
              <span>Avg Kitne Din Chalta Hai</span>
            </div>
            <div className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 sm:hidden">Purane records se auto</div>
          </div>
          <div className="text-right sm:text-left sm:mt-1.5">
            <div className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              {summary?.avgDurationDays ?? 45} din
            </div>
            <div className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Purane cylinders se auto-calculate
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#121622] flex items-center justify-between sm:block">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
              <PackageCheck size={13} className="text-indigo-400" />
              <span>Ghar Me Stock</span>
            </div>
            <div className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 sm:hidden">Extra aur booked</div>
          </div>
          <div className="text-right sm:text-left sm:mt-1.5">
            <div className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              {summary?.spareCount ?? 0} Spare • {summary?.bookedCount ?? 0} Booked
            </div>
            <div className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Purana khatam hone par spare auto-start
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#121622] flex items-center justify-between sm:block">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
              <IndianRupee size={13} className="text-amber-400" />
              <span>Is Saal Ka Kharch ({new Date().getFullYear()})</span>
            </div>
            <div className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 sm:hidden">
              {summary?.yearlyCount ?? 0} cylinders
            </div>
          </div>
          <div className="text-right sm:text-left sm:mt-1.5">
            <div className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              ₹{summary?.yearlySpent ?? 0}
            </div>
            <div className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {summary?.yearlyCount ?? 0} cylinders logged
            </div>
          </div>
        </div>
      </div>

      {/* ================= 3. SPARE & BOOKED CYLINDERS ================= */}
      <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#121622] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Ghar Me Extra (Spare) & Booked Cylinders
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Extra cylinder rakha hai ya booking ki hai toh yahan dikhega.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openModalWithPreset('booked')}
              className="flex-1 sm:flex-none px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#182030] dark:hover:bg-[#222c42] text-slate-800 dark:text-neutral-200 border border-slate-200/90 dark:border-[#1E293B] text-xs font-bold transition-all cursor-pointer active:scale-95 text-center"
            >
              + Book Kiya
            </button>
            <button
              type="button"
              onClick={() => openModalWithPreset('spare')}
              className="flex-1 sm:flex-none px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#182030] dark:hover:bg-[#222c42] text-slate-800 dark:text-neutral-200 border border-slate-200/90 dark:border-[#1E293B] text-xs font-bold transition-all cursor-pointer active:scale-95 text-center"
            >
              + Spare Aaya
            </button>
          </div>
        </div>

        {sparesAndBooked.length === 0 ? (
          <div className="py-4 px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-dashed border-slate-200 dark:border-[#1E293B] text-center text-xs text-slate-500 dark:text-slate-400">
            Abhi koi spare ya booked cylinder nahi hai. Upar se 1 tap me add kar sakte hain.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
            {sparesAndBooked.map((c) => (
              <div key={c._id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                        c.status === 'booked'
                          ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                          : 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30'
                      }`}
                    >
                      {c.status === 'booked' ? '📞 Booked' : '📦 Spare Full'}
                    </span>
                    <span className="font-bold text-sm text-slate-900 dark:text-white">{c.provider}</span>
                    {c.pricePaid > 0 && (
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">₹{c.pricePaid}</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {c.status === 'booked'
                      ? `Booked on: ${formatDate(c.createdAt)}`
                      : `Delivered: ${formatDate(c.deliveredDate)}`}
                    {c.notes ? ` • ${c.notes}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {c.status === 'booked' && (
                    <button
                      type="button"
                      onClick={() => handleMarkDelivered(c._id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#182030] dark:hover:bg-[#222c42] text-slate-800 dark:text-neutral-200 border border-slate-200/90 dark:border-[#1E293B] text-xs font-bold transition-all cursor-pointer active:scale-95"
                    >
                      <Truck size={13} className="text-sky-500" />
                      <span>Ghar Aaya (Spare)</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleStartSpare(c._id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-xs font-bold shadow-xs border border-sky-400/30 transition-all cursor-pointer active:scale-95"
                  >
                    <Play size={12} />
                    <span>Abhi Lagao</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(c._id)}
                    className="p-2 rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ================= 4. PAST REFILL HISTORY (Mobile Cards + Desktop Table) ================= */}
      <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#121622] space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Calendar size={15} className="text-sky-500" />
          <span>Purane Cylinders Ka Record (History)</span>
        </h3>

        {history.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            Abhi koi purana cylinder record nahi hai. Jab aap active cylinder ko khatam mark karenge, woh yahan save hoga.
          </p>
        ) : (
          <>
            {/* Mobile View: Clean Stacked Cards */}
            <div className="md:hidden space-y-2.5">
              {history.map((c) => (
                <div
                  key={c._id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200/80 dark:border-[#1E293B] flex items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-slate-900 dark:text-white">{c.provider}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                        {c.daysLasted ? `${c.daysLasted} din chala` : '—'}
                      </span>
                      {c.pricePaid > 0 && (
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">₹{c.pricePaid}</span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {formatDate(c.startedUsingDate || c.deliveredDate)} → {formatDate(c.emptyDate)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(c._id)}
                    className="p-2 text-slate-400 hover:text-red-500 shrink-0 cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>

            {/* Desktop View: Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1E293B] text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3">Company</th>
                    <th className="py-2 pr-3">Delivered</th>
                    <th className="py-2 pr-3">Lagaya</th>
                    <th className="py-2 pr-3">Khatam Hua</th>
                    <th className="py-2 pr-3">Kitne Din Chala</th>
                    <th className="py-2 pr-3">Price</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {history.map((c) => (
                    <tr key={c._id} className="text-slate-700 dark:text-slate-300">
                      <td className="py-2.5 pr-3 font-semibold">{c.provider}</td>
                      <td className="py-2.5 pr-3">{formatDate(c.deliveredDate)}</td>
                      <td className="py-2.5 pr-3">{formatDate(c.startedUsingDate)}</td>
                      <td className="py-2.5 pr-3">{formatDate(c.emptyDate)}</td>
                      <td className="py-2.5 pr-3 font-bold text-sky-600 dark:text-sky-400">
                        {c.daysLasted ? `${c.daysLasted} din` : '—'}
                      </td>
                      <td className="py-2.5 pr-3 font-mono">{c.pricePaid ? `₹${c.pricePaid}` : '—'}</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(c._id)}
                          className="p-1.5 text-slate-400 hover:text-red-500 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* ================= 5. SIMPLE 3-STEP ADD MODAL ================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#121622] border border-slate-200 dark:border-[#1E293B] p-5 sm:p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto pb-[max(1.25rem,env(safe-area-inset-bottom,20px))]">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  Cylinder Add Karein
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Bas 2 tap me save karein
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-[#182030] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddCylinder} className="space-y-4 text-sm">
              {/* Step 1: What happened? */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  1. Kya hua? (Select one)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'in_use', emoji: '🔥', title: 'Abhi Lagaya', sub: 'Kitchen me' },
                    { id: 'spare', emoji: '📦', title: 'Spare Aaya', sub: 'Extra full' },
                    { id: 'booked', emoji: '📞', title: 'Book Kiya', sub: 'Aane wala hai' },
                  ].map((opt) => {
                    const selected = form.status === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setForm({ ...form, status: opt.id })}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer active:scale-95 ${
                          selected
                            ? 'bg-gradient-to-br from-sky-500/15 to-indigo-500/15 border-sky-500 text-slate-900 dark:text-white ring-1 ring-sky-500/40'
                            : 'bg-slate-50 dark:bg-[#0B0F19] border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#182030]'
                        }`}
                      >
                        <div className="text-base">{opt.emoji}</div>
                        <div className="text-xs font-bold mt-0.5 leading-tight">{opt.title}</div>
                        <div className="text-[10px] opacity-75 leading-tight">{opt.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Company */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  2. Gas Company
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {['Indane', 'HP Gas', 'Bharat Gas', 'Other'].map((comp) => (
                    <button
                      key={comp}
                      type="button"
                      onClick={() => setForm({ ...form, provider: comp })}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer active:scale-95 ${
                        form.provider === comp
                          ? 'bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 text-white border-sky-400/30 shadow-xs'
                          : 'bg-slate-50 dark:bg-[#0B0F19] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {comp === 'Bharat Gas' ? 'Bharat' : comp}
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 3: Only essential date + price */}
              <div className="grid grid-cols-2 gap-3">
                {form.status === 'in_use' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Kab Lagaya?
                    </label>
                    <input
                      type="date"
                      value={form.startedUsingDate}
                      onChange={(e) => setForm({ ...form, startedUsingDate: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white text-xs font-medium"
                    />
                  </div>
                )}

                {form.status === 'spare' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Ghar Kab Aaya?
                    </label>
                    <input
                      type="date"
                      value={form.deliveredDate}
                      onChange={(e) => setForm({ ...form, deliveredDate: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white text-xs font-medium"
                    />
                  </div>
                )}

                <div className={form.status === 'booked' ? 'col-span-2' : ''}>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Price Paid (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.pricePaid}
                    onChange={(e) => setForm({ ...form, pricePaid: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white text-xs font-mono font-bold"
                  />
                </div>
              </div>

              {/* Optional Collapsible Details */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowOptional((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                >
                  {showOptional ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  <span>More Details (Consumer ID, Agency Phone, Days)</span>
                </button>

                {showOptional && (
                  <div className="mt-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-[#1E293B] space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Consumer No.
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. 7001234567"
                          value={form.consumerNumber}
                          onChange={(e) => setForm({ ...form, consumerNumber: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#121622] text-slate-900 dark:text-white text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Agency Phone
                        </label>
                        <input
                          type="tel"
                          placeholder="Local agency no."
                          value={form.agencyPhone}
                          onChange={(e) => setForm({ ...form, agencyPhone: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#121622] text-slate-900 dark:text-white text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Expected Days
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="365"
                          value={form.expectedDays}
                          onChange={(e) => setForm({ ...form, expectedDays: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#121622] text-slate-900 dark:text-white text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Notes
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Kitchen / Ground floor"
                          value={form.notes}
                          onChange={(e) => setForm({ ...form, notes: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#121622] text-slate-900 dark:text-white text-xs"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#182030] dark:hover:bg-[#222c42] text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-xs font-bold shadow-md shadow-sky-500/25 border border-sky-400/30 disabled:opacity-50 cursor-pointer active:scale-95"
                >
                  {submitting ? 'Saving...' : 'Save Karein'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= 6. 1-TAP QUICK BOOK REFILL SHEET ================= */}
      {isBookingOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#121622] border border-slate-200 dark:border-[#1E293B] p-5 space-y-4 shadow-2xl pb-[max(1.25rem,env(safe-area-inset-bottom,20px))]">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  1-Tap Refill Booking ({activeProvider})
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Registered mobile se call ya WhatsApp karein
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBookingOpen(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-[#182030] text-slate-500 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {displayConsumerNo && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Consumer ID</span>
                  <span className="text-sm font-mono font-bold text-slate-900 dark:text-white">{displayConsumerNo}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyConsumerId(displayConsumerNo)}
                  className="px-3 py-1.5 rounded-lg bg-slate-200/80 dark:bg-[#182030] text-xs font-bold text-slate-800 dark:text-sky-400 flex items-center gap-1 cursor-pointer"
                >
                  {copiedId ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedId ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            )}

            <div className="space-y-2">
              {bookingInfo.call && (
                <a
                  href={`tel:${bookingInfo.call}`}
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 text-white font-bold text-xs flex items-center justify-between shadow-md shadow-sky-500/25"
                >
                  <span className="flex items-center gap-2">
                    <Phone size={15} />
                    <span>{bookingInfo.label}</span>
                  </span>
                  <span className="font-mono">{bookingInfo.call}</span>
                </a>
              )}

              {bookingInfo.whatsapp && (
                <a
                  href={`https://wa.me/91${bookingInfo.whatsapp}?text=REFILL`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#182030] dark:hover:bg-[#222c42] text-slate-800 dark:text-white border border-slate-200 dark:border-[#1E293B] font-bold text-xs flex items-center justify-between"
                >
                  <span>WhatsApp Booking (REFILL)</span>
                  <span className="font-mono text-sky-600 dark:text-sky-400">{bookingInfo.whatsapp}</span>
                </a>
              )}

              {displayAgencyPhone && (
                <a
                  href={`tel:${displayAgencyPhone}`}
                  className="w-full py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#182030] dark:hover:bg-[#222c42] text-slate-800 dark:text-white border border-slate-200 dark:border-[#1E293B] font-bold text-xs flex items-center justify-between"
                >
                  <span>Call Local Gas Agency</span>
                  <span className="font-mono">{displayAgencyPhone}</span>
                </a>
              )}

              <button
                type="button"
                onClick={() => {
                  setIsBookingOpen(false);
                  openModalWithPreset('booked');
                }}
                className="w-full py-2.5 px-4 rounded-xl border border-dashed border-sky-500/40 text-sky-600 dark:text-sky-400 font-bold text-xs hover:bg-sky-500/10 transition-colors cursor-pointer"
              >
                Maine Book Kar Diya → Log Karein
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
