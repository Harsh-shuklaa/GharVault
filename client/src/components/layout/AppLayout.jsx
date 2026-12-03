import React, { useState, useEffect } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Files,
  IdCard,
  HeartPulse,
  Building2,
  Clock,
  Share2,
  History,
  Settings,
  LogOut,
  Shield,
  ShieldAlert,
  Search,
  Sun,
  Moon,
  Plus,
  Bell,
  Smartphone,
  Download,
  X,
  Palette,
  Sparkles,
  Flame,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { usePWAInstall } from '../../context/PWAInstallContext';
import GlobalSearchModal from '../common/GlobalSearchModal';
import EmergencyCardModal from '../common/EmergencyCardModal';
import LogoutModal from '../common/LogoutModal';
import InstallAppModal from '../common/InstallAppModal';
import AskVaultAIModal from '../common/AskVaultAIModal';
import AskVaultAIFloatingButton from '../common/AskVaultAIFloatingButton';
import NotificationsDropdown from '../common/NotificationsDropdown';
import DastavejLogo from '../common/DastavejLogo';
import DoxieIcon from '../common/DoxieIcon';
import { api } from '../../lib/api';

export default function AppLayout() {
  const {
    user,
    family,
    isEmergencyModalOpen,
    setIsEmergencyModalOpen,
    logout,
    isLogoutModalOpen,
    openLogoutModal,
    closeLogoutModal,
    isLoggingOut,
  } = useAuth();
  const { theme, isDark, toggleTheme, accentColor, isBlue, toggleAccentColor } = useTheme();
  const {
    isInstallable,
    isStandalone,
    isInstallModalOpen,
    openInstallModal,
    closeInstallModal,
    triggerNativeInstall,
    isBannerDismissed,
    dismissBanner,
  } = usePWAInstall();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isAskAIOpen, setIsAskAIOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Guard: If user is authenticated but has no family created/joined yet, redirect to setup
  useEffect(() => {
    if (user && !user.familyId && !family) {
      navigate('/family/setup', { replace: true });
    }
  }, [user, family, navigate]);

  // Notification states
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  const fetchNotifications = async () => {
    try {
      setLoadingNotifs(true);
      const res = await api.getNotifications();
      if (res?.notifications) {
        setNotifications(res.notifications);
        setUnreadNotifCount(res.unreadCount || res.notifications.filter((n) => !n.isRead).length);
      }
    } catch (err) {
      console.warn('Failed to fetch notifications:', err);
    } finally {
      setLoadingNotifs(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchNotifications();
    }
  }, [user, location.pathname]);

  const handleMarkAllNotifsRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadNotifCount(0);
    } catch (err) {
      console.warn('Failed to mark all notifications read:', err);
    }
  };

  const handleMarkItemNotifRead = async (id) => {
    try {
      await api.markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      setUnreadNotifCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.warn('Failed to mark notification read:', err);
    }
  };

  // Global Ctrl + K / Cmd + K shortcut to open search
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Navigation Groups matching exact Supabase & GharVault specifications
  const group1 = [
    { name: 'Home', path: '/dashboard', icon: LayoutDashboard, exact: true },
    { name: 'Family Directory', path: '/family', icon: Users },
    { name: 'Break-Glass SOS', path: '/break-glass', icon: ShieldAlert, badge: 'SOS' },
  ];

  const group2 = [
    { name: 'All Documents', path: '/vault', icon: Files, exactPath: true },
    { name: 'ID Cards', path: '/vault?category=ID Cards', icon: IdCard, search: 'category=ID' },
    { name: 'Medical & Health', path: '/vault?category=Medical & Health', icon: HeartPulse, search: 'Medical' },
    { name: 'Bank & Property', path: '/vault?category=Bank & Property', icon: Building2, search: 'Bank' },
  ];

  const group3 = [
    { name: 'Expiring Soon', path: '/vault?filter=expiring', icon: Clock, search: 'expiring', badge: 'Alert' },
    { name: 'Shared Links', path: '/vault?filter=shared', icon: Share2, search: 'shared' },
    { name: 'Recent Activity', path: '/activity', icon: History },
    { name: 'Gas Cylinder', path: '/gas', icon: Flame },
  ];

  const isItemActive = (item) => {
    if (item.exact) {
      return location.pathname === item.path && !location.search;
    }
    if (item.exactPath) {
      return location.pathname === item.path && !location.search;
    }
    if (item.path === '/family') {
      return (
        location.pathname.startsWith('/family') &&
        !location.pathname.includes('/setup') &&
        !location.pathname.includes('/manage')
      );
    }
    if (item.search) {
      const decoded = decodeURIComponent(location.search);
      return location.pathname === '/vault' && decoded.includes(item.search);
    }
    return location.pathname === item.path;
  };

  const renderNavItem = (item) => {
    const Icon = item.icon;
    const active = isItemActive(item);

    return (
      <Link
        key={item.path}
        to={item.path}
        title={!isHovered ? item.name : undefined}
        className={`group/item flex items-center h-9 px-2.5 rounded-md transition-all select-none ${
          active
            ? 'bg-sky-50 text-sky-700 font-semibold shadow-xs dark:bg-sky-500/15 dark:text-sky-300 dark:border dark:border-sky-500/30'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-normal dark:text-[#9CA3AF] dark:hover:text-[#F3F4F6] dark:hover:bg-white/[0.04]'
        }`}
      >
        <div className="w-5 h-5 flex items-center justify-center shrink-0">
          <Icon
            size={18}
            strokeWidth={1.75}
            className={`transition-colors ${
              active
                ? 'text-sky-600 dark:text-sky-400'
                : 'text-slate-500 group-hover/item:text-slate-900 dark:text-[#9CA3AF] dark:group-hover/item:text-[#F3F4F6]'
            }`}
          />
        </div>

        <span
          className={`whitespace-nowrap overflow-hidden transition-all duration-200 text-[13px] leading-tight ${
            isHovered
              ? 'opacity-100 max-w-[140px] ml-2.5'
              : 'opacity-0 max-w-0 ml-0 pointer-events-none'
          } ${
            active
              ? 'text-sky-700 dark:text-sky-200 font-semibold'
              : 'text-slate-600 group-hover/item:text-slate-900 dark:text-[#9CA3AF] dark:group-hover/item:text-[#F3F4F6] font-normal'
          }`}
        >
          {item.name}
        </span>

        {item.badge && (
          <span
            className={`ml-auto shrink-0 transition-all duration-200 ${
              isHovered ? 'opacity-100 scale-100' : 'opacity-0 scale-95 pointer-events-none'
            }`}
          >
            {item.badge === 'Alert' ? (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20 text-[10px] font-mono font-medium">
                Alert
              </span>
            ) : (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-medium bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30">
                {item.badge}
              </span>
            )}
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#121212] text-slate-900 dark:text-[#EDEDED] font-sans transition-colors duration-200">
      {/* ================= DESKTOP COLLAPSIBLE HOVER SIDEBAR ================= */}
      <aside
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`hidden md:flex fixed left-0 top-0 bottom-0 z-50 bg-white dark:bg-[#141414] border-r border-slate-200 dark:border-[#262626] flex-col justify-between transition-all duration-200 ease-in-out select-none px-3 py-3 overflow-y-auto overflow-x-hidden [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] ${
          isHovered ? 'w-60 shadow-2xl shadow-slate-300/60 dark:shadow-black/80' : 'w-16'
        }`}
      >
        <div className="flex flex-col">
          {/* Header Brand */}
          <div className="flex items-center px-1.5 py-1 mb-2">
            <Link to="/dashboard" className="flex items-center gap-2.5 min-w-0" title="Dastavej Home">
              <DastavejLogo size={32} />
              <div
                className={`flex flex-col min-w-0 transition-all duration-200 ${
                  isHovered ? 'opacity-100 max-w-[160px]' : 'opacity-0 max-w-0 pointer-events-none'
                }`}
              >
                <div className="flex items-center gap-1.5 leading-none">
                  <span className="font-headline font-extrabold text-sm tracking-tight text-slate-900 dark:text-white">
                    Dastavej
                  </span>
                  <span className="text-[8px] font-mono uppercase px-1.5 py-0.5 rounded font-bold tracking-wider bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400 border border-sky-200/80 dark:border-sky-500/30">
                    Vault
                  </span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-[#9CA3AF] font-normal truncate mt-1">
                  {family?.name || 'Family Vault'}
                </span>
              </div>
            </Link>
          </div>

          {/* Section Divider */}
          <div className="border-t border-slate-200 dark:border-[#262626] my-2" />

          {/* Group 1: Main Overview */}
          <nav className="space-y-1">
            {group1.map(renderNavItem)}
          </nav>

          {/* Section Divider */}
          <div className="border-t border-slate-200 dark:border-[#262626] my-2" />

          {/* Group 2: Vault Categories */}
          <nav className="space-y-1">
            {group2.map(renderNavItem)}
          </nav>

          {/* Section Divider */}
          <div className="border-t border-slate-200 dark:border-[#262626] my-2" />

          {/* Group 3: Activity & Filters */}
          <nav className="space-y-1">
            {group3.map(renderNavItem)}
          </nav>
        </div>

        {/* Bottom Pinned Menu */}
        <div className="pt-2">
          <div className="border-t border-slate-200 dark:border-[#262626] my-2" />

          <div className="space-y-1">
            {/* Emergency Hospital Card Trigger */}
            <button
              type="button"
              onClick={() => setIsEmergencyModalOpen(true)}
              title={!isHovered ? 'Emergency Card' : undefined}
              className="group/item w-full flex items-center h-9 px-2.5 rounded-md text-red-600 hover:text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:text-red-300 dark:hover:bg-red-500/10 transition-colors cursor-pointer select-none"
            >
              <div className="w-5 h-5 flex items-center justify-center shrink-0 relative">
                <HeartPulse size={18} strokeWidth={1.75} className="text-red-500" />
                <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
              </div>
              <span
                className={`whitespace-nowrap overflow-hidden transition-all duration-200 text-[13px] leading-tight font-medium ${
                  isHovered ? 'opacity-100 max-w-[140px] ml-2.5' : 'opacity-0 max-w-0 ml-0 pointer-events-none'
                }`}
              >
                Emergency Card
              </span>
              <span
                className={`ml-auto shrink-0 transition-all duration-200 ${
                  isHovered ? 'opacity-100 scale-100' : 'opacity-0 scale-95 pointer-events-none'
                }`}
              >
                <span className="px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200 dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/30 text-[10px] font-mono font-bold">
                  SOS
                </span>
              </span>
            </button>

            {/* Settings */}
            <Link
              to="/settings"
              title={!isHovered ? 'Settings' : undefined}
              className={`group/item flex items-center h-9 px-2.5 rounded-md transition-colors select-none ${
                location.pathname === '/settings'
                  ? 'bg-sky-50 text-sky-700 font-semibold dark:bg-sky-500/15 dark:text-sky-300 dark:border dark:border-sky-500/30'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-[#9CA3AF] dark:hover:text-[#F3F4F6] dark:hover:bg-white/[0.04] font-normal'
              }`}
            >
              <div className="w-5 h-5 flex items-center justify-center shrink-0">
                <Settings size={18} strokeWidth={1.75} />
              </div>
              <span
                className={`whitespace-nowrap overflow-hidden transition-all duration-200 text-[13px] leading-tight ${
                  isHovered ? 'opacity-100 max-w-[140px] ml-2.5' : 'opacity-0 max-w-0 ml-0 pointer-events-none'
                }`}
              >
                Settings
              </span>
            </Link>

            {/* User Profile & Logout */}
            <div className="pt-1">
              <div
                className={`flex items-center h-9 px-1 rounded-md text-slate-600 dark:text-[#9CA3AF] hover:bg-slate-100 dark:hover:bg-white/[0.04] transition-colors ${
                  isHovered ? 'justify-between' : 'justify-center'
                }`}
              >
                <Link
                  to={user?._id || user?.id ? `/family/${user._id || user.id}` : '/settings'}
                  title="View My Profile"
                  className="flex items-center gap-2 min-w-0 hover:opacity-80 transition-opacity cursor-pointer flex-1"
                >
                  <img
                    src={user?.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.name || 'User')}&background=3ECF8E&color=121212`}
                    alt={user?.name || 'User'}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover ring-1 ring-slate-300 dark:ring-neutral-700 shrink-0"
                  />
                  <span
                    className={`whitespace-nowrap overflow-hidden transition-all duration-200 text-[12px] font-medium text-slate-900 dark:text-white truncate ${
                      isHovered ? 'opacity-100 max-w-[110px]' : 'opacity-0 max-w-0 pointer-events-none'
                    }`}
                  >
                    {user?.name || 'Family Admin'}
                  </span>
                </Link>

                <button
                  type="button"
                  onClick={openLogoutModal}
                  title="Sign Out"
                  className={`p-1 text-slate-500 hover:text-red-600 dark:text-[#9CA3AF] dark:hover:text-red-400 transition-colors cursor-pointer ${
                    isHovered ? 'opacity-100' : 'opacity-0 max-w-0 pointer-events-none'
                  }`}
                >
                  <LogOut size={16} strokeWidth={1.75} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* ================= MAIN CONTENT WRAPPER ================= */}
      <div className="ml-0 md:ml-16 min-h-screen flex flex-col transition-all duration-200 overflow-x-hidden">
        {/* Fixed Topbar with iPhone Notch Safe Area Support */}
        <header className="fixed top-0 left-0 md:left-16 right-0 h-[calc(3.5rem+env(safe-area-inset-top,0px))] sm:h-16 pt-[env(safe-area-inset-top,0px)] bg-white/95 dark:bg-[#141414]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#262626] z-40 flex items-center justify-between px-2.5 sm:px-6 shadow-xs transition-colors duration-200">
          {/* Left: Mobile Brand / Desktop Breadcrumb */}
          <div className="flex items-center gap-2 min-w-0">
            {/* Mobile Brand Shield & Name */}
            <Link to="/dashboard" className="flex items-center gap-1.5 min-w-0" title="Dastavej">
              <DastavejLogo size={28} />
              <span className="font-headline font-extrabold text-xs sm:text-sm tracking-tight text-slate-900 dark:text-white truncate block md:hidden">
                Dastavej
              </span>
            </Link>

            {/* Desktop Family Details */}
            <div className="hidden md:block min-w-0">
              <span className="font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate block max-w-[200px] lg:max-w-none">
                {family?.name || 'My Family Vault'}
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-sky-600 dark:text-sky-400 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse"></span>
                <span>Private & Encrypted</span>
              </span>
            </div>
          </div>

          {/* Search Trigger */}
          <div className="flex-1 max-w-md mx-1.5 sm:mx-6 flex justify-end md:justify-center">
            {/* Mobile Search Button */}
            <button
              onClick={() => setIsSearchOpen(true)}
              className="md:hidden w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 hover:bg-sky-50 hover:text-sky-700 dark:bg-[#182030] dark:hover:bg-sky-500/15 dark:hover:text-sky-400 text-slate-500 dark:text-neutral-400 flex items-center justify-center border border-slate-200 dark:border-[#1E293B] transition-all cursor-pointer active:scale-95 shadow-2xs"
              title="Search Vault (Aadhaar, PAN, policies)"
            >
              <Search size={15} />
            </button>

            {/* Desktop Search Bar */}
            <button
              onClick={() => setIsSearchOpen(true)}
              className="hidden md:flex w-full h-10 px-3.5 bg-slate-100/90 hover:bg-slate-100 dark:bg-[#182030]/90 dark:hover:bg-[#1E293B] rounded-xl text-xs text-slate-500 dark:text-neutral-400 items-center justify-between border border-slate-200/90 dark:border-[#1E293B] hover:border-sky-500/50 dark:hover:border-sky-400/40 transition-all cursor-pointer shadow-2xs group"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Search size={15} className="text-slate-400 dark:text-neutral-500 group-hover:text-sky-600 dark:group-hover:text-sky-400 shrink-0 transition-colors" />
                <span className="truncate text-xs font-medium">Search Aadhaar, PAN, insurance, flat deed...</span>
              </div>
              <kbd className="hidden lg:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white dark:bg-[#262626] text-slate-600 dark:text-neutral-400 font-mono text-[10px] border border-slate-200 dark:border-[#333338] shadow-2xs">
                Ctrl + K
              </kbd>
            </button>
          </div>

          {/* Topbar Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Ask Doxie AI Trigger Button in Topbar (Visible on ALL screens including 320px mobile) */}
            <button
              type="button"
              onClick={() => setIsAskAIOpen(true)}
              title="Ask Doxie"
              className="flex h-8 sm:h-9 px-2 sm:px-3 rounded-xl border border-sky-200/80 dark:border-sky-500/30 bg-sky-50/80 dark:bg-[#121622] hover:bg-sky-100 dark:hover:bg-[#182030] text-sky-700 dark:text-sky-300 items-center gap-1.5 transition-all cursor-pointer shadow-2xs group active:scale-95 shrink-0"
            >
              <DoxieIcon size={18} />
              <span className="text-[11px] sm:text-xs font-extrabold tracking-tight">
                Doxie
              </span>
            </button>

            {/* Theme Accent Toggle: Hidden on tiny mobile (< sm:) to keep 320px topbar spacious */}
            <button
              type="button"
              onClick={toggleAccentColor}
              title={`Active: ${isBlue ? 'Stitch Royal Blue' : 'Theme Blue'}. Click to switch theme accent.`}
              className="hidden sm:flex h-8 sm:h-9 px-2 sm:px-2.5 rounded-xl border border-slate-200 dark:border-[#262626] bg-slate-50 dark:bg-[#1C1C1C] hover:bg-slate-100 dark:hover:bg-[#262626] items-center gap-1.5 transition-all cursor-pointer shadow-2xs group"
            >
              <span
                className="w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-[#141414] shadow-xs transition-transform group-hover:scale-110 shrink-0 swatch-blue"
              />
              <span className="text-[11px] font-bold text-slate-700 dark:text-neutral-300 hidden sm:inline">Theme</span>
            </button>

            {/* Dark / Light Mode Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              title={`Switch to ${isDark ? 'Light' : 'Dark'} Mode`}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl border border-slate-200 dark:border-[#262626] bg-slate-50 dark:bg-[#1C1C1C] hover:bg-slate-100 dark:hover:bg-[#262626] text-slate-600 dark:text-sky-400 flex items-center justify-center transition-all cursor-pointer shadow-2xs"
            >
              {isDark ? <Sun size={15} strokeWidth={2} /> : <Moon size={15} strokeWidth={2} />}
            </button>

            {/* Notification Bell with Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsNotificationsOpen((prev) => !prev);
                  if (!isNotificationsOpen) {
                    fetchNotifications();
                  }
                }}
                title={unreadNotifCount > 0 ? `${unreadNotifCount} unread notifications` : 'Notifications'}
                className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-xl border border-slate-200 dark:border-[#262626] bg-slate-50 dark:bg-[#1C1C1C] hover:bg-slate-100 dark:hover:bg-[#262626] text-slate-600 dark:text-neutral-300 flex items-center justify-center transition-all cursor-pointer shadow-2xs"
              >
                <Bell size={15} strokeWidth={1.8} />
                {unreadNotifCount > 0 ? (
                  <span className="absolute -top-1 -right-1 px-1.5 py-0.2 min-w-[17px] h-[17px] rounded-full bg-sky-500 text-white font-bold text-[9px] flex items-center justify-center shadow-xs ring-2 ring-white dark:ring-[#141414] animate-pulse">
                    {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                  </span>
                ) : (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-slate-300 dark:neutral-600" />
                )}
              </button>

              <NotificationsDropdown
                isOpen={isNotificationsOpen}
                onClose={() => setIsNotificationsOpen(false)}
                notifications={notifications}
                unreadCount={unreadNotifCount}
                onMarkAllRead={handleMarkAllNotifsRead}
                onMarkItemRead={handleMarkItemNotifRead}
                loading={loadingNotifs}
              />
            </div>

            {/* Mobile User Avatar */}
            <Link
              to={user?._id || user?.id ? `/family/${user._id || user.id}` : '/settings'}
              className="md:hidden block shrink-0"
              title="My Profile"
            >
              <img
                src={
                  user?.avatar ||
                  `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.name || 'User')}&background=${isBlue ? '2563EB' : '3ECF8E'}&color=121212`
                }
                alt={user?.name || 'User'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover ring-2 ring-slate-200 dark:ring-neutral-700"
              />
            </Link>

            {/* Mobile Install App Button */}
            {!isStandalone && (
              <button
                type="button"
                onClick={triggerNativeInstall}
                title="Install Dastavej App on Phone"
                className="md:hidden w-8 h-8 sm:w-9 sm:h-9 rounded-xl border border-sky-300 dark:border-sky-500/30 bg-sky-50/90 dark:bg-sky-500/10 text-sky-700 dark:text-sky-400 flex items-center justify-center transition-all cursor-pointer shadow-2xs active:scale-95"
              >
                <Download size={15} strokeWidth={2.2} />
              </button>
            )}

            {/* Desktop Install App Button */}
            {!isStandalone && (
              <button
                type="button"
                onClick={triggerNativeInstall}
                title="Install Dastavej App"
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/90 dark:bg-[#182030] dark:hover:bg-[#222c42] dark:text-sky-400 dark:border-[#1E293B] text-xs font-bold transition-all cursor-pointer shadow-2xs active:scale-98"
              >
                <Smartphone size={15} />
                <span>Install App</span>
              </button>
            )}

            {/* Desktop Quick Emergency Card Button */}
            <button
              type="button"
              onClick={() => setIsEmergencyModalOpen(true)}
              className="hidden md:inline-flex px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 dark:bg-red-500/10 dark:hover:bg-red-500/20 dark:text-red-400 dark:border-red-500/20 text-xs font-bold items-center gap-1.5 transition-colors cursor-pointer"
            >
              <HeartPulse size={15} className="text-red-600 dark:text-red-400 shrink-0" />
              <span>Emergency Card</span>
            </button>

            {/* Desktop Upload Document CTA */}
            <Link
              to="/vault/upload"
              className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 hover:from-sky-400 hover:via-indigo-400 hover:to-blue-500 text-white font-bold text-xs shadow-md shadow-sky-500/25 border border-sky-400/30 transition-all cursor-pointer active:scale-95"
            >
              <Plus size={16} strokeWidth={2.5} />
              <span>Upload</span>
            </Link>
          </div>
        </header>

        {/* Mobile Floating Quick-Install Banner */}
        {!isStandalone && !isBannerDismissed && (
          <div className="md:hidden fixed top-[calc(3.85rem+env(safe-area-inset-top,0px))] inset-x-2 sm:inset-x-4 z-30 p-2 sm:p-2.5 rounded-2xl bg-white/95 dark:bg-[#18181B]/95 backdrop-blur-md border border-slate-200 dark:border-[#1E293B] shadow-lg flex items-center justify-between gap-2 animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center gap-2 min-w-0 cursor-pointer" onClick={triggerNativeInstall}>
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-sky-500/25">
                <Smartphone size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs font-bold text-slate-900 dark:text-white truncate">Install Dastavej App</p>
                <p className="text-[9px] sm:text-[10px] text-slate-500 dark:text-neutral-400 truncate">1-tap fast access on your phone</p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={triggerNativeInstall}
                className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-bold text-[11px] shadow-sm shadow-sky-500/20 border border-sky-400/30 cursor-pointer active:scale-95 transition-all"
              >
                Install
              </button>
              <button
                type="button"
                onClick={dismissBanner}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:text-neutral-500 dark:hover:text-neutral-300 cursor-pointer"
                title="Dismiss"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* ================= PAGE OUTLET ================= */}
        <main
          className={`w-full pt-[calc(3.5rem+env(safe-area-inset-top,0px))] sm:pt-16 flex-1 min-w-0 overflow-x-hidden ${
            location.pathname === '/family'
              ? 'pb-0'
              : 'pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:pb-8'
          }`}
        >
          <Outlet />
        </main>
      </div>

      {/* ================= MOBILE BOTTOM NAVIGATION BAR (< 768px) with iPhone Safe Area ================= */}
      {/* Hide on Upload and Document Preview pages where full-width sticky action buttons (Save to Vault / Download) need the bottom bar space */}
      {!(location.pathname.startsWith('/vault/documents/') || location.pathname === '/vault/upload') && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 h-[calc(3.75rem+env(safe-area-inset-bottom,0px))] pb-[env(safe-area-inset-bottom,0px)] pt-0.5 bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-md border-t border-slate-200/90 dark:border-[#1E293B] flex items-center justify-between px-1 sm:px-4 shadow-lg select-none">
        {/* Home */}
        <Link
          to="/dashboard"
          className={`flex-1 min-w-0 max-w-[64px] flex flex-col items-center justify-center py-0.5 transition-colors ${
            location.pathname === '/dashboard'
              ? 'text-sky-600 dark:text-sky-400 font-semibold'
              : 'text-slate-500 dark:text-neutral-400'
          }`}
        >
          <LayoutDashboard size={19} strokeWidth={location.pathname === '/dashboard' ? 2.2 : 1.75} />
          <span className="text-[10px] leading-tight font-medium mt-0.5 truncate">Home</span>
        </Link>

        {/* All Documents / Vault */}
        <Link
          to="/vault"
          className={`flex-1 min-w-0 max-w-[64px] flex flex-col items-center justify-center py-0.5 transition-colors ${
            location.pathname === '/vault'
              ? 'text-sky-600 dark:text-sky-400 font-semibold'
              : 'text-slate-500 dark:text-neutral-400'
          }`}
        >
          <Files size={19} strokeWidth={location.pathname === '/vault' ? 2.2 : 1.75} />
          <span className="text-[10px] leading-tight font-medium mt-0.5 truncate">Docs</span>
        </Link>

        {/* Central Floating Action Button */}
        <div className="relative -top-3 sm:-top-3.5 flex items-center justify-center shrink-0 px-1">
          <Link
            to="/vault/upload"
            className="w-12 h-12 sm:w-[50px] sm:h-[50px] rounded-full flex items-center justify-center active:scale-95 transition-all bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 hover:from-sky-400 hover:via-indigo-400 hover:to-blue-500 text-white shadow-lg shadow-sky-500/35 ring-4 ring-white dark:ring-[#121622] border border-sky-400/30"
            title="Upload Document"
          >
            <Plus size={24} strokeWidth={2.8} />
          </Link>
        </div>

        {/* Family Directory */}
        <Link
          to="/family"
          className={`flex-1 min-w-0 max-w-[64px] flex flex-col items-center justify-center py-0.5 transition-colors ${
            location.pathname.startsWith('/family')
              ? 'text-sky-600 dark:text-sky-400 font-semibold'
              : 'text-slate-500 dark:text-neutral-400'
          }`}
        >
          <Users size={19} strokeWidth={location.pathname.startsWith('/family') ? 2.2 : 1.75} />
          <span className="text-[10px] leading-tight font-medium mt-0.5 truncate">Family</span>
        </Link>

        {/* Settings */}
        <Link
          to="/settings"
          className={`flex-1 min-w-0 max-w-[64px] flex flex-col items-center justify-center py-0.5 transition-colors ${
            location.pathname === '/settings'
              ? 'text-sky-600 dark:text-sky-400 font-semibold'
              : 'text-slate-500 dark:text-neutral-400'
          }`}
        >
          <Settings size={19} strokeWidth={location.pathname === '/settings' ? 2.2 : 1.75} />
          <span className="text-[10px] leading-tight font-medium mt-0.5 truncate">Settings</span>
        </Link>
      </nav>
      )}

      {/* Global Modals */}
      <AskVaultAIFloatingButton onClick={() => setIsAskAIOpen(true)} />
      <AskVaultAIModal isOpen={isAskAIOpen} onClose={() => setIsAskAIOpen(false)} />
      <GlobalSearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
      <EmergencyCardModal isOpen={isEmergencyModalOpen} onClose={() => setIsEmergencyModalOpen(false)} />
      <InstallAppModal isOpen={isInstallModalOpen} onClose={closeInstallModal} />
      <LogoutModal
        isOpen={isLogoutModalOpen}
        onClose={closeLogoutModal}
        onConfirm={logout}
        loading={isLoggingOut}
      />
    </div>
  );
}
