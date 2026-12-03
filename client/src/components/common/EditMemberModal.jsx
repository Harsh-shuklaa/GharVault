import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, User, Camera, AlertCircle, Check, ShieldAlert } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function EditMemberModal({ isOpen, onClose, member, onMemberUpdated, familyMembers = [] }) {
  const { user, family, updateUser } = useAuth();
  const { toast } = useToast();
  const eligibleSpouses = (familyMembers || []).filter(
    (m) => (m._id || m.id)?.toString() !== (member?._id || member?.id)?.toString()
  );
  const headAdminId = (family?.adminId?._id || family?.adminId)?.toString();
  const headMember = (familyMembers || []).find(
    (m) => (m._id || m.id)?.toString() === headAdminId || m.role === 'ADMIN'
  );
  const isEditingHead = Boolean(
    member && headAdminId && (member._id || member.id)?.toString() === headAdminId
  );
  const headFirstName = headMember?.name?.split(' ')[0] || 'Head';
  const [formData, setFormData] = useState({
    name: '',
    relationship: 'Family Member',
    dateOfBirth: '',
    bloodGroup: '',
    phone: '',
    email: '',
    healthInsurancePolicy: '',
    tpaNumber: '',
    emergencyContactPhone: '',
    allergies: '',
    isEmergencyContact: false,
    avatar: '',
    fatherOrSpouseName: '',
    spouseName: '',
  });

  const [loading, setLoading] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = '';
      };
    }
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (member) {
      setFormData({
        name: member.name || '',
        relationship: member.relationship || 'Family Member',
        dateOfBirth: member.dateOfBirth || '',
        bloodGroup: member.bloodGroup || '',
        phone: member.phone || '',
        email: member.email || '',
        healthInsurancePolicy: member.healthInsurancePolicy || '',
        tpaNumber: member.tpaNumber || '',
        emergencyContactPhone: member.emergencyContactPhone || '',
        allergies: member.allergies || '',
        isEmergencyContact: Boolean(member.isEmergencyContact),
        avatar: member.avatar || '',
        fatherId: member.fatherId?._id || member.fatherId || '',
        motherId: member.motherId?._id || member.motherId || '',
        spouseId: member.spouseId?._id || member.spouseId || '',
        fatherOrSpouseName: member.fatherOrSpouseName || '',
        spouseName: member.spouseName || '',
      });
      setError('');
    }
  }, [member, isOpen]);

  if (!isOpen || !member) return null;

  const relationshipOptions = [
    'Father',
    'Mother',
    'Chacha',
    'Chachi',
    'Tauji',
    'Taiji',
    'Spouse',
    'Son',
    'Daughter',
    'Brother',
    'Sister',
    'Cousin Brother',
    'Cousin Sister',
    'Cousin',
    'Bhabhi',
    'Jija',
    'Nephew',
    'Niece',
    'Grandfather',
    'Grandmother',
    'Grandson',
    'Granddaughter',
    'Uncle',
    'Aunt',
    'Head of Family',
    'Self',
    'Family Member',
    'Other',
  ];

  const bloodGroups = ['', 'O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'B-', 'AB-'];

  const getAgeYears = (dobStr) => {
    if (!dobStr) return null;
    const dob = new Date(dobStr);
    if (Number.isNaN(dob.getTime())) return null;
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const m = today.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
      age--;
    }
    return age;
  };

  const memberAge = getAgeYears(formData.dateOfBirth);
  const isUnderSpouseAge = memberAge !== null && memberAge < 20;

  const currentMemberId = (member?._id || member?.id)?.toString();
  const eligibleMothers = eligibleSpouses.filter((m) => {
    const cid = (m._id || m.id)?.toString();
    if (!cid || cid === currentMemberId) return false;
    if (formData.fatherId && cid === formData.fatherId.toString()) return false;
    if (formData.spouseId && cid === formData.spouseId.toString()) return false;
    return true;
  });

  const eligibleSpouseCandidates = eligibleSpouses.filter((m) => {
    const cid = (m._id || m.id)?.toString();
    if (!cid || cid === currentMemberId) return false;
    if (formData.fatherId && cid === formData.fatherId.toString()) return false;
    if (formData.motherId && cid === formData.motherId.toString()) return false;
    if (currentMemberId && (m.fatherId?.toString() === currentMemberId || m.motherId?.toString() === currentMemberId)) {
      return false;
    }
    const candAge = getAgeYears(m.dateOfBirth);
    if (candAge !== null && candAge < 20 && cid !== formData.spouseId?.toString()) {
      return false;
    }
    return true;
  });

  const selectedSpouseObj = eligibleSpouseCandidates.find(
    (m) => (m._id || m.id)?.toString() === formData.spouseId?.toString()
  );
  const selectedSpouseExistingPartner =
    selectedSpouseObj?.spouseId &&
    selectedSpouseObj.spouseId.toString() !== currentMemberId
      ? (familyMembers || []).find((m) => (m._id || m.id)?.toString() === selectedSpouseObj.spouseId.toString())
      : null;

  const handleAvatarFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setError('Photo exceeds 10MB limit. Please choose a smaller image.');
      return;
    }

    try {
      setUploadingAvatar(true);
      setError('');
      const data = new FormData();
      data.append('avatar', file);
      const targetMemberId = member?._id || member?.id;
      if (targetMemberId) {
        data.append('memberId', targetMemberId);
      }
      const res = await api.uploadAvatar(data);
      if (res?.avatarUrl) {
        setFormData((prev) => ({ ...prev, avatar: res.avatarUrl }));
        toast.success('Profile photo updated successfully!');
      } else {
        throw new Error(res?.error || 'Failed to upload photo');
      }
    } catch (err) {
      setError(err.message || 'Avatar upload failed');
      toast.error(err.message || 'Failed to upload photo');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setError('Member name is required');
      return;
    }

    try {
      setLoading(true);
      setError('');
      const targetId = member._id || member.id;
      const res = await api.updateMember(targetId, formData);
      if (res?.success && res?.member) {
        toast.success(`${formData.name}'s profile saved successfully!`);
        const myId = (user?._id || user?.id)?.toString();
        if (myId && targetId?.toString() === myId && updateUser) {
          updateUser(res.member);
        }
        if (onMemberUpdated) {
          onMemberUpdated(res.member);
        }
        onClose();
      } else {
        throw new Error(res?.error || 'Failed to update member profile');
      }
    } catch (err) {
      setError(err.message || 'Failed to save member profile');
      toast.error(err.message || 'Failed to save member profile');
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end md:items-center justify-center p-0 md:p-4 bg-black/80 backdrop-blur-xs animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl bg-white dark:bg-[#182030] border-t md:border border-slate-200 dark:border-[#1E293B] rounded-t-2xl md:rounded-2xl shadow-2xl flex flex-col max-h-[85vh] md:max-h-[85vh] overflow-hidden transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Drag Handle Pill */}
        <div className="md:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-neutral-600" />
        </div>

        {/* Fixed Header */}
        <div className="flex items-center justify-between px-3.5 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-[#1E293B] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-sky-500/10 text-emerald-600 dark:text-sky-400 flex items-center justify-center border border-emerald-100 dark:border-sky-500/20 shrink-0">
              <User size={20} />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Edit Member Profile
              </h2>
              <p className="text-xs text-slate-500 dark:text-neutral-400">
                Update personal, relationship, and medical directives
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-[#27272A] text-slate-400 hover:text-slate-700 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Container */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden min-h-0">
          {/* Scrollable Form Body */}
          <div className="flex-1 overflow-y-auto px-3.5 sm:px-6 py-3.5 sm:py-4 space-y-3.5 sm:space-y-4">
            {error && (
              <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/40 text-red-700 dark:text-red-400 text-xs font-semibold flex items-center gap-2">
                <AlertCircle size={16} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

          {/* Avatar Upload Banner */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-[#121622] border border-slate-200/80 dark:border-[#1E293B] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative shrink-0">
                <img
                  src={
                    formData.avatar ||
                    `https://ui-avatars.com/api/?name=${encodeURIComponent(formData.name || 'Member')}&background=3ECF8E&color=121212`
                  }
                  alt={formData.name}
                  className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl object-cover ring-2 ring-emerald-500/20 shadow-xs"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingAvatar}
                  className="absolute -bottom-1 -right-1 w-5 h-5 rounded-md bg-[#10B981] dark:bg-sky-500 text-white dark:text-[#121212] flex items-center justify-center shadow-sm hover:scale-105 transition-all cursor-pointer"
                  title="Upload profile photo"
                >
                  <Camera size={11} strokeWidth={2.2} />
                </button>
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-slate-900 dark:text-white block truncate">
                  Profile Photo
                </span>
                <span className="text-[11px] text-slate-500 dark:text-neutral-400 block mt-0.5 truncate">
                  Encrypted Family Vault
                </span>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/webp"
              className="hidden"
              onChange={handleAvatarFile}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
              className="px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#182030] hover:bg-slate-50 dark:hover:bg-[#27272A] text-slate-700 dark:text-neutral-300 text-xs font-bold transition-colors cursor-pointer shrink-0"
            >
              {uploadingAvatar ? 'Uploading...' : 'Change Photo'}
            </button>
          </div>

          {/* Row 1: Name & Relationship */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-neutral-300 uppercase tracking-wider mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#121622] focus:border-[#10B981] dark:focus:border-[#3ECF8E] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                placeholder="e.g. Ramesh Sharma"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-neutral-300 uppercase tracking-wider mb-1.5">
                {isEditingHead ? 'Role in Family *' : `Relation with ${headFirstName} (Head) *`}
              </label>
              <select
                value={formData.relationship}
                onChange={(e) => setFormData({ ...formData, relationship: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#121622] focus:border-[#10B981] dark:focus:border-[#3ECF8E] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
              >
                {relationshipOptions.map((rel) => (
                  <option key={rel} value={rel}>
                    {rel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 2: Date of Birth & Blood Group */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-neutral-300 uppercase tracking-wider mb-1.5">
                Date of Birth
              </label>
              <input
                type="date"
                value={formData.dateOfBirth}
                onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#121622] focus:border-[#10B981] dark:focus:border-[#3ECF8E] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-neutral-300 uppercase tracking-wider mb-1.5">
                Blood Group (Emergency)
              </label>
              <select
                value={formData.bloodGroup}
                onChange={(e) => setFormData({ ...formData, bloodGroup: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#121622] focus:border-[#10B981] dark:focus:border-[#3ECF8E] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
              >
                <option value="">Select Blood Group</option>
                {bloodGroups.filter(Boolean).map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 2.5: Smart Family Tree Linkage */}
          {(() => {
            const showMotherField = eligibleMothers.length > 0 || Boolean(formData.motherId);
            const showSpouseField =
              (!isUnderSpouseAge && eligibleSpouseCandidates.length > 0) ||
              Boolean(formData.spouseId || formData.spouseName);
            const isFatherOnly = !showMotherField && !showSpouseField;
            return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-3 rounded-xl bg-slate-50 dark:bg-[#141824] border border-slate-200 dark:border-[#1E293B]">
            <div className={isFatherOnly ? 'sm:col-span-2' : ''}>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-neutral-300 uppercase tracking-wider mb-1">
                Father / Parent (Pita)
              </label>
              {eligibleSpouses.length > 0 ? (
                <div className="space-y-1.5">
                  <select
                    value={formData.fatherId || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      const matched = eligibleSpouses.find((m) => (m._id || m.id)?.toString() === val);
                      setFormData((prev) => ({
                        ...prev,
                        fatherId: val || '',
                        fatherOrSpouseName: matched ? matched.name : prev.fatherOrSpouseName,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#121622] focus:border-sky-500 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                  >
                    <option value="">-- Select Parent from Family --</option>
                    {eligibleSpouses.map((m) => (
                      <option key={m._id || m.id} value={m._id || m.id}>
                        {m.name} ({m.relationship || 'Member'})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={formData.fatherOrSpouseName}
                    onChange={(e) => setFormData({ ...formData, fatherOrSpouseName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#121622] focus:border-sky-500 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                    placeholder="Or type father's name..."
                  />
                </div>
              ) : (
                <input
                  type="text"
                  value={formData.fatherOrSpouseName}
                  onChange={(e) => setFormData({ ...formData, fatherOrSpouseName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#121622] focus:border-sky-500 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                  placeholder="e.g. Ramesh Sharma..."
                />
              )}
              <span className="text-[10px] text-slate-400">Apni parent branch me jodne ke liye (optional)</span>
            </div>

            {showMotherField && (
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-neutral-300 uppercase tracking-wider mb-1">
                  Mother (Mata)
                </label>
                <select
                  value={formData.motherId || ''}
                  onChange={(e) => setFormData((prev) => ({ ...prev, motherId: e.target.value || '' }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#121622] focus:border-sky-500 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                >
                  <option value="">-- Select Mother from Family --</option>
                  {eligibleMothers.map((m) => (
                    <option key={m._id || m.id} value={m._id || m.id}>
                      {m.name} ({m.relationship || 'Member'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {showSpouseField && (
              <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-neutral-300 uppercase tracking-wider mb-1 flex items-center justify-between">
                <span>Spouse (Pati / Patni)</span>
                <span className="text-[10px] text-pink-500 font-normal">💍 Couple Link</span>
              </label>
              {eligibleSpouseCandidates.length > 0 ? (
                <div className="space-y-1.5">
                  <select
                    value={
                      selectedSpouseObj
                        ? (selectedSpouseObj._id || selectedSpouseObj.id)?.toString()
                        : formData.spouseName
                        ? '__custom__'
                        : ''
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__custom__') {
                        setFormData((prev) => ({ ...prev, spouseId: '' }));
                        return;
                      }
                      if (!val) {
                        setFormData((prev) => ({ ...prev, spouseId: '', spouseName: '' }));
                        return;
                      }
                      const matched = eligibleSpouseCandidates.find((m) => (m._id || m.id)?.toString() === val);
                      setFormData((prev) => ({
                        ...prev,
                        spouseName: matched ? matched.name : '',
                        spouseId: matched ? (matched._id || matched.id) : '',
                        relativeTo: matched ? (matched._id || matched.id) : prev.relativeTo,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#121622] focus:border-sky-500 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                  >
                    <option value="">-- Select Spouse (or None) --</option>
                    {eligibleSpouseCandidates.map((m) => {
                      const mid = (m._id || m.id)?.toString();
                      const existingPartner =
                        m.spouseId && m.spouseId.toString() !== currentMemberId
                          ? (familyMembers || []).find((p) => (p._id || p.id)?.toString() === m.spouseId.toString())
                          : null;
                      return (
                        <option key={mid} value={mid}>
                          {m.name} ({m.relationship || 'Member'})
                          {existingPartner ? ` • Linked with ${existingPartner.name}` : ''}
                        </option>
                      );
                    })}
                    <option value="__custom__">Spouse not in vault (Type Name)...</option>
                  </select>
                  {selectedSpouseExistingPartner && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                      Note: {selectedSpouseObj?.name} is currently linked with {selectedSpouseExistingPartner.name}. Saving will update both links cleanly.
                    </p>
                  )}
                  {!formData.spouseId && (
                    <input
                      type="text"
                      value={formData.spouseName}
                      onChange={(e) => setFormData({ ...formData, spouseId: '', spouseName: e.target.value })}
                      placeholder="Or type external spouse name..."
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B0F19] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                    />
                  )}
                </div>
              ) : (
                <input
                  type="text"
                  value={formData.spouseName}
                  onChange={(e) => setFormData({ ...formData, spouseId: '', spouseName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#121622] focus:border-[#10B981] dark:focus:border-[#3ECF8E] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                  placeholder="e.g. Sunita, Pooja..."
                />
              )}
              <span className="text-[10px] text-slate-400">💍 Tree me dono ki couple jodi banegi</span>
              </div>
            )}
          </div>
            );
          })()}

          {/* Row 3: Phone & Emergency Contact Phone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-neutral-300 uppercase tracking-wider mb-1.5">
                Primary Phone Number
              </label>
              <input
                type="tel"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#121622] focus:border-[#10B981] dark:focus:border-[#3ECF8E] text-xs font-semibold text-slate-900 dark:text-white font-mono focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-neutral-300 uppercase tracking-wider mb-1.5">
                Emergency Contact Phone
              </label>
              <input
                type="tel"
                value={formData.emergencyContactPhone}
                onChange={(e) => setFormData({ ...formData, emergencyContactPhone: e.target.value })}
                placeholder="+91 98765 00000"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#121622] focus:border-[#10B981] dark:focus:border-[#3ECF8E] text-xs font-semibold text-slate-900 dark:text-white font-mono focus:outline-none"
              />
            </div>
          </div>

          {/* Row 4: Health Insurance & Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-neutral-300 uppercase tracking-wider mb-1.5">
                Health Insurance Policy / Card #
              </label>
              <input
                type="text"
                value={formData.healthInsurancePolicy}
                onChange={(e) => setFormData({ ...formData, healthInsurancePolicy: e.target.value })}
                placeholder="e.g. Star Health #SH1029384"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#121622] focus:border-[#10B981] dark:focus:border-[#3ECF8E] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-neutral-300 uppercase tracking-wider mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="member@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#121622] focus:border-[#10B981] dark:focus:border-[#3ECF8E] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
          </div>

          {/* Allergies / Medical Notes */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-neutral-300 uppercase tracking-wider mb-1.5 flex items-center justify-between">
              <span>Allergies / Critical Medical Directives</span>
              <span className="text-[10px] text-red-600 dark:text-red-400 font-semibold normal-case">
                Syncs with Hospital Emergency Card
              </span>
            </label>
            <textarea
              rows={2}
              value={formData.allergies}
              onChange={(e) => setFormData({ ...formData, allergies: e.target.value })}
              placeholder="e.g. Severe Penicillin allergy, Type-2 Diabetic, Asthmatic"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#121622] focus:border-[#10B981] dark:focus:border-[#3ECF8E] text-xs font-medium text-slate-900 dark:text-white focus:outline-none"
            />
          </div>

          {/* Emergency Nominee Checkbox */}
          <div className="pt-1">
            <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#121622] cursor-pointer">
              <input
                type="checkbox"
                checked={formData.isEmergencyContact}
                onChange={(e) => setFormData({ ...formData, isEmergencyContact: e.target.checked })}
                className="mt-0.5 rounded text-sky-600 dark:text-sky-400 border-slate-300 dark:border-[#1E293B] focus:ring-[#3ECF8E]"
              />
              <div>
                <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldAlert size={14} className="text-red-600 dark:text-red-400" />
                  Primary Emergency Contact
                </span>
                <span className="text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5 block leading-relaxed">
                  Badged prominently on the family dashboard and receives fast hospital admission directives.
                </span>
              </div>
            </label>
          </div>
          </div>

          {/* Fixed Footer */}
          <div className="px-4 sm:px-6 py-3.5 bg-slate-50 dark:bg-[#121622] border-t border-slate-100 dark:border-[#1E293B] flex flex-col-reverse sm:flex-row items-center sm:justify-end gap-2.5 shrink-0 pb-[max(1.25rem,env(safe-area-inset-bottom,20px))]">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-300 dark:border-[#1E293B] hover:bg-slate-100 dark:hover:bg-[#27272A] text-slate-700 dark:text-neutral-300 font-bold text-xs transition-colors cursor-pointer text-center"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 hover:from-sky-400 hover:via-indigo-400 hover:to-blue-500 text-white font-bold text-xs shadow-md shadow-sky-500/25 border border-sky-400/30 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
            >
              <Check size={15} strokeWidth={2.5} />
              <span>{loading ? 'Saving Profile...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
