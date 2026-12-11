import React, { useState } from 'react';
import {
  Award,
  Bell,
  BellRing,
  CheckCircle2,
  CreditCard,
  Gamepad2,
  Headphones,
  Home,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Send,
  Settings,
  Shield,
  Swords,
  Trophy,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import { useStb } from '../context/StbContext';
import { AppView } from '../types/stb';

const STB_EMBLEM = '/src/assets/images/stb_emblem_avatar_1796929023912.jpg';

interface NavItem {
  id: AppView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PLAYER_NAV: NavItem[] = [
  { id: 'home', label: 'হোম', icon: Home },
  { id: 'tournaments', label: 'টুর্নামেন্ট', icon: Swords },
  { id: 'my-matches', label: 'মাই ম্যাচ', icon: Gamepad2 },
  { id: 'wallet', label: 'ওয়ালেট', icon: Wallet },
  { id: 'results', label: 'ফলাফল', icon: Trophy },
  { id: 'leaderboard', label: 'র‍্যাংকিং', icon: Award },
  { id: 'support', label: 'হেল্পলাইন', icon: Headphones },
  { id: 'profile', label: 'প্রোফাইল', icon: User },
];

const ADMIN_NAV: NavItem[] = [
  { id: 'admin-overview', label: 'অ্যাডমিন ওভারভিউ', icon: LayoutDashboard },
  { id: 'admin-tournaments', label: 'ম্যাচ ম্যানেজার', icon: Swords },
  { id: 'admin-payments', label: 'পেমেন্ট অ্যাপ্রুভাল', icon: CreditCard },
  { id: 'admin-users', label: 'ইউজার ও রোল', icon: Users },
  { id: 'admin-settings', label: 'গেটওয়ে ও সেটিংস', icon: Settings },
];

function formatNotifAge(createdAt: unknown): string {
  const ms = createdAt instanceof Timestamp ? createdAt.toMillis() : 0;
  if (!ms) return 'এইমাত্র';
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  if (diffMin < 1) return 'এইমাত্র';
  if (diffMin < 60) return `${diffMin} মি. আগে`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} ঘণ্টা আগে`;
  return `${Math.floor(diffHr / 24)} দিন আগে`;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    profile,
    isAdmin,
    activeView,
    setActiveView,
    settings,
    notifications,
    activeTopBanner,
    dismissTopBanner,
    unreadNotifCount,
    markNotificationsRead,
    notifPermission,
    requestBrowserNotifPermission,
    locationTime,
    logout,
  } = useStb();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const totalBalance = (profile?.balance || 0) + (profile?.winningBalance || 0);
  const isAdminView = activeView.startsWith('admin-');

  const navigate = (view: AppView) => {
    setActiveView(view);
    setDrawerOpen(false);
    setNotifOpen(false);
  };

  const openNotifDrawer = () => {
    setNotifOpen((prev) => {
      const next = !prev;
      if (next) markNotificationsRead();
      return next;
    });
  };

  const bottomTabs: NavItem[] = [
    { id: 'home', label: 'হোম', icon: Home },
    { id: 'tournaments', label: 'ম্যাচ', icon: Swords },
    { id: 'my-matches', label: 'মাই ম্যাচ', icon: Gamepad2 },
    { id: 'wallet', label: 'ওয়ালেট', icon: Wallet },
    isAdmin
      ? { id: 'admin-overview', label: 'অ্যাডমিন', icon: Shield }
      : { id: 'profile', label: 'প্রোফাইল', icon: User },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:w-64 lg:flex-col bg-white border-r border-slate-200 z-30">
        <div className="flex items-center gap-3 px-5 h-16 border-b border-slate-200">
          <img
            src={STB_EMBLEM}
            alt="STORM BREAKERS"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-cover shrink-0"
          />
          <span className="font-display font-bold text-base tracking-tight text-slate-900 whitespace-nowrap truncate">
            STORM BREAKERS
          </span>
        </div>

        {/* User Balance Summary inside Sidebar */}
        <div className="p-4 space-y-2.5">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">{profile?.ffName}</p>
              <p className="font-mono-num text-xs font-semibold text-indigo-600">
                ৳{totalBalance.toFixed(2)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('profile')}
              className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center hover:bg-indigo-500 transition-colors shrink-0 cursor-pointer"
              aria-label="প্রোফাইল"
            >
              <User className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-slate-600">
            <span className="flex items-center gap-1.5 truncate">
              <MapPin className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span className="truncate">{locationTime.cityLabel}</span>
            </span>
            <span className="font-mono-num font-bold text-slate-800 shrink-0">
              {locationTime.offsetLabel}
            </span>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-5">
          <div className="space-y-1">
            {PLAYER_NAV.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap cursor-pointer ${
                    active ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {isAdmin && (
            <div className="pt-3 border-t border-slate-200 space-y-1">
              <p className="px-3.5 pb-1 text-xs font-semibold text-amber-600">অ্যাডমিন কন্ট্রোল</p>
              {ADMIN_NAV.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-slate-200">
          <button
            type="button"
            onClick={logout}
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-3 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>লগআউট</span>
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Out Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/55 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
          <div className="relative w-72 max-w-[82vw] bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="flex items-center justify-between px-4 h-14 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <img
                  src={STB_EMBLEM}
                  alt="STB"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-lg object-cover"
                />
                <span className="font-display font-bold text-base">STORM BREAKERS</span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="মেনু বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-2.5">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{profile?.ffName}</p>
                  <p className="font-mono-num text-xs text-indigo-600 font-semibold">
                    ৳{totalBalance.toFixed(2)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('wallet')}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                >
                  ওয়ালেট
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-3 space-y-4 pb-6">
              <div className="space-y-1">
                {PLAYER_NAV.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.id)}
                      className={`w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors ${
                        active ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {isAdmin && (
                <div className="pt-3 border-t border-slate-200 space-y-1">
                  <p className="px-3.5 pb-1 text-xs font-semibold text-amber-600">অ্যাডমিন প্যানেল</p>
                  {ADMIN_NAV.map((item) => {
                    const Icon = item.icon;
                    const active = activeView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(item.id)}
                        className={`w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors ${
                          active
                            ? 'bg-amber-500 text-slate-950 font-semibold'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="p-3 border-t border-slate-200">
              <button
                type="button"
                onClick={logout}
                className="w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-3"
              >
                <LogOut className="w-4 h-4" />
                <span>লগআউট</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="lg:pl-64 flex flex-col min-h-screen">
        {/* Top Bar (3-zone contract, 56px height) */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
              aria-label="মেনু খুলুন"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => navigate(isAdminView ? 'admin-overview' : 'home')}
              className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              STORM BREAKERS <span className="text-indigo-600">(STB)</span>
            </button>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => navigate('tournaments')}
              className={`whitespace-nowrap shrink-0 hover:text-indigo-600 transition-colors cursor-pointer ${
                activeView === 'tournaments' ? 'text-indigo-600 underline underline-offset-4' : ''
              }`}
            >
              টুর্নামেন্ট
            </button>
            <button
              type="button"
              onClick={() => navigate('my-matches')}
              className={`whitespace-nowrap shrink-0 hover:text-indigo-600 transition-colors cursor-pointer ${
                activeView === 'my-matches' ? 'text-indigo-600 underline underline-offset-4' : ''
              }`}
            >
              মাই ম্যাচ
            </button>
            <button
              type="button"
              onClick={() => navigate('wallet')}
              className={`whitespace-nowrap shrink-0 hover:text-indigo-600 transition-colors cursor-pointer ${
                activeView === 'wallet' ? 'text-indigo-600 underline underline-offset-4' : ''
              }`}
            >
              ওয়ালেট
            </button>
            <button
              type="button"
              onClick={() => navigate('results')}
              className={`whitespace-nowrap shrink-0 hover:text-indigo-600 transition-colors cursor-pointer ${
                activeView === 'results' ? 'text-indigo-600 underline underline-offset-4' : ''
              }`}
            >
              ফলাফল
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">

            {settings.telegramLink && (
              <a
                href={settings.telegramLink}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:flex min-h-[38px] min-w-[38px] rounded-xl bg-sky-50 text-sky-600 items-center justify-center hover:bg-sky-100 transition-colors"
                aria-label="টেলিগ্রাম চ্যানেল"
              >
                <Send className="w-4 h-4" />
              </a>
            )}

            {/* Notifications Bell */}
            <button
              type="button"
              onClick={openNotifDrawer}
              className="relative min-h-[38px] min-w-[38px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="নোটিফিকেশন"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                  {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate(isAdmin ? (isAdminView ? 'home' : 'admin-overview') : 'wallet')}
              className="min-h-[38px] px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {isAdmin
                ? isAdminView
                  ? 'প্লেয়ার মোড'
                  : 'অ্যাডমিন প্যানেল'
                : `৳${totalBalance.toFixed(0)}`}
            </button>
          </div>
        </header>

        {/* Real-time Pop-Down Notification Banner */}
        {activeTopBanner && (
          <div className="sticky top-14 z-30 px-4 sm:px-6 pt-2">
            <div className="max-w-3xl mx-auto rounded-2xl bg-indigo-600 text-white px-4 py-3 shadow-lg flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <BellRing className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold truncate">{activeTopBanner.title}</p>
                  <p className="text-xs text-indigo-100 leading-snug">{activeTopBanner.message}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {activeTopBanner.tournamentId && (
                  <button
                    type="button"
                    onClick={() => {
                      dismissTopBanner();
                      navigate(activeTopBanner.category === 'room' ? 'my-matches' : 'tournaments');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white text-indigo-700 text-[11px] font-bold cursor-pointer"
                  >
                    দেখুন
                  </button>
                )}
                <button
                  type="button"
                  onClick={dismissTopBanner}
                  className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 lg:pb-10 flex flex-col">
          <div className="flex-1">{children}</div>
          <footer className="mt-10 pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <p className="font-medium text-slate-600">
              © {new Date().getFullYear()} STORM BREAKERS (STB) · অফিসিয়াল ফ্রি ফায়ার টুর্নামেন্ট ওয়েবসাইট
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => navigate('tournaments')}
                className="hover:text-indigo-600 cursor-pointer"
              >
                টুর্নামেন্ট
              </button>
              <button
                type="button"
                onClick={() => navigate('wallet')}
                className="hover:text-indigo-600 cursor-pointer"
              >
                ওয়ালেট (০% ফি)
              </button>
              <button
                type="button"
                onClick={() => navigate('leaderboard')}
                className="hover:text-indigo-600 cursor-pointer"
              >
                র‍্যাংকিং
              </button>
              <button
                type="button"
                onClick={() => navigate('support')}
                className="hover:text-indigo-600 cursor-pointer"
              >
                হেল্পলাইন
              </button>
            </div>
          </footer>
        </main>
      </div>

      {/* Notifications Slide Drawer / Modal */}
      {notifOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white h-full border-l border-slate-200 flex flex-col shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-indigo-600" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  নোটিফিকেশন ({notifications.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setNotifOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {notifPermission !== 'unsupported' && notifPermission !== 'granted' && (
              <div className="p-3.5 bg-indigo-50 border-b border-indigo-100 flex items-center justify-between gap-2">
                <p className="text-xs text-indigo-900 font-medium">
                  রুম আইডি ও ম্যাচ অ্যালার্ট পেতে ফোন নোটিফিকেশন চালু করুন।
                </p>
                <button
                  type="button"
                  onClick={requestBrowserNotifPermission}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  চালু করুন
                </button>
              </div>
            )}

            {notifPermission === 'granted' && (
              <div className="px-4 py-2 bg-emerald-50 border-b border-emerald-100 text-[11px] text-emerald-700 font-medium flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>ফোন পুশ নোটিফিকেশন সক্রিয় আছে</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  এখনো কোনো নোটিফিকেশন আসেনি।
                </div>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className="p-4 space-y-1 hover:bg-slate-50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase text-indigo-600">
                        {n.category === 'room'
                          ? 'রুম আপডেট'
                          : n.category === 'match'
                          ? 'টুর্নামেন্ট'
                          : n.category === 'payment'
                          ? 'ওয়ালেট'
                          : 'ঘোষণা'}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono-num">
                        {formatNotifAge(n.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900">{n.title}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>
                    {n.tournamentId && (
                      <button
                        type="button"
                        onClick={() => navigate(n.category === 'room' ? 'my-matches' : 'tournaments')}
                        className="text-xs font-semibold text-indigo-600 hover:underline pt-1 cursor-pointer"
                      >
                        ম্যাচ পেজে যান →
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fixed Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center">
        {bottomTabs.map((tab) => {
          const Icon = tab.icon;
          const active = tab.id === 'admin-overview' ? isAdminView : activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigate(tab.id)}
              className={`h-full flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? tab.id === 'admin-overview'
                    ? 'text-amber-600 font-semibold'
                    : 'text-indigo-600 font-semibold'
                  : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-[68px]">{tab.label}</span>
            </button>
          );
        })}
      </nav>

    </div>
  );
}
