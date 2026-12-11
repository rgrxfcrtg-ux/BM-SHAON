import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Crosshair,
  Gamepad2,
  Headphones,
  MapPin,
  Megaphone,
  PlusCircle,
  RefreshCw,
  Swords,
  Trophy,
  User,
  Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useStb } from '../context/StbContext';
import {
  formatLocalMatchTime,
  getEffectiveMatchStatus,
  getMatchCountdown,
} from '../lib/locationTime';
import { RulesNoticeModal } from './RulesNoticeModal';

const HERO_ARENA = '/src/assets/images/stb_hero_arena_1796929024682.jpg';
const BERMUDA_ART = '/src/assets/images/map_bermuda_clash_1796929022511.jpg';
const CS_ART = '/src/assets/images/map_clash_squad_1796929024689.jpg';
const STB_EMBLEM = '/src/assets/images/stb_emblem_avatar_1796929023912.jpg';

const DEFAULT_THEME_SLIDES = [
  {
    url: HERO_ARENA,
    title: 'STORM BREAKERS (STB) অ্যারেনা',
    subtitle: 'প্রতিদিন কাস্টম রুম · অ্যাড মানি ও উইথড্রতে ০% চার্জ',
  },
  {
    url: BERMUDA_ART,
    title: 'Bermuda Battle Royale',
    subtitle: 'Solo, Duo ও Squad মোডে অংশ নিয়ে জিতুন বড় প্রাইজ',
  },
  {
    url: CS_ART,
    title: 'Clash Squad 4v4 Showdown',
    subtitle: 'তাৎক্ষণিক রুম আইডি এবং অটো-অ্যাডভান্স শিডিউল',
  },
  {
    url: STB_EMBLEM,
    title: 'নিরাপদ বিকাশ, নগদ ও রকেট পেমেন্ট',
    subtitle: 'অটো-ভেরিফাই সিস্টেমে মুহূর্তেই ব্যালেন্স যোগ করুন',
  },
];

export function PlayerHome() {
  const { profile, tournaments, myRegistrations, settings, locationTime, setActiveView, showToast } = useStb();
  const [copiedId, setCopiedId] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [sliderPaused, setSliderPaused] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

  const customSlides = (settings.bannerImages || []).filter(Boolean).map((url, idx) => ({
    url,
    title: `STORM BREAKERS (STB) থিম #${idx + 1}`,
    subtitle: 'অ্যাড মানি ও উইথড্রতে কোনো চার্জ নেই (০% ফি)',
  }));
  const slides = customSlides.length > 0 ? customSlides : DEFAULT_THEME_SLIDES;

  useEffect(() => {
    setSlideIdx((prev) => (prev >= slides.length ? 0 : prev));
  }, [slides.length]);

  // Auto-advance theme carousel every 3.5 seconds
  useEffect(() => {
    if (sliderPaused || slides.length <= 1) return;
    const id = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % slides.length);
    }, 3500);
    return () => window.clearInterval(id);
  }, [sliderPaused, slides.length]);

  const totalBalance = (profile?.balance || 0) + (profile?.winningBalance || 0);
  const upcomingMatches = tournaments
    .filter((t) => t.status === 'upcoming' || t.status === 'live')
    .slice(0, 4);
  const joinedIds = new Set(myRegistrations.map((r) => r.tournamentId));

  const copyText = (text: string, which: 'uid' | 'ref') => {
    void navigator.clipboard.writeText(text);
    if (which === 'uid') {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } else {
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 1800);
    }
    showToast('কপি করা হয়েছে!');
  };

  const quickMenu = [
    { label: 'সব টুর্নামেন্ট', icon: Swords, view: 'tournaments' as const, color: 'text-indigo-600 bg-indigo-50' },
    { label: 'মাই ম্যাচ ও রুম', icon: Gamepad2, view: 'my-matches' as const, color: 'text-amber-600 bg-amber-50' },
    { label: 'অ্যাড মানি (০%)', icon: PlusCircle, view: 'wallet' as const, color: 'text-pink-600 bg-pink-50' },
    { label: 'উইথড্র (০%)', icon: Wallet, view: 'wallet' as const, color: 'text-emerald-600 bg-emerald-50' },
    { label: 'ম্যাচের ফলাফল', icon: Trophy, view: 'results' as const, color: 'text-orange-600 bg-orange-50' },
    { label: 'র‍্যাংকিং', icon: Award, view: 'leaderboard' as const, color: 'text-purple-600 bg-purple-50' },
    { label: 'হেল্পলাইন', icon: Headphones, view: 'support' as const, color: 'text-sky-600 bg-sky-50' },
    { label: 'প্রোফাইল', icon: User, view: 'profile' as const, color: 'text-slate-700 bg-slate-100' },
  ];

  const currentSlide = slides[slideIdx % slides.length] || DEFAULT_THEME_SLIDES[0];

  return (
    <div className="space-y-5">
      {/* Player Greeting + Auto Location & Local Clock */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">স্বাগতম প্লেয়ার</p>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 truncate">
            {profile?.ffName}
            {profile?.ffUid ? (
              <span className="text-sm font-normal text-slate-500 font-mono-num"> · UID {profile.ffUid}</span>
            ) : null}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => locationTime.refreshGps()}
            title="আপনার বর্তমান লোকেশন আপডেট করুন"
            className="min-h-[38px] px-3 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 flex items-center gap-1.5 hover:border-indigo-400 transition-colors cursor-pointer"
          >
            <MapPin className={`w-3.5 h-3.5 ${locationTime.gpsActive ? 'text-emerald-600' : 'text-indigo-600'}`} />
            <span className="truncate max-w-[145px]">{locationTime.cityLabel}</span>
            <span className="text-slate-400">·</span>
            <span className="font-mono-num font-semibold text-indigo-600">{locationTime.localClock}</span>
            <RefreshCw className={`w-3 h-3 text-slate-400 ${locationTime.locating ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            className="min-h-[38px] px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-1.5 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
            <span>নিয়ম-কানুন</span>
          </button>

          {profile?.ffUid && (
            <button
              type="button"
              onClick={() => copyText(profile.ffUid || '', 'uid')}
              className="min-h-[38px] px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-1.5 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>UID কপি</span>
            </button>
          )}
        </div>
      </div>

      {/* Global Notice Strip */}
      {settings.noticeBanner && (
        <div className="rounded-xl bg-white border border-slate-200 px-4 py-2.5 flex items-start gap-2.5">
          <Megaphone className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{settings.noticeBanner}</p>
        </div>
      )}

      {/* 1. AUTO-ADVANCING THEME SLIDER CAROUSEL (Directly ABOVE Compact Square Add Money Card) */}
      <div
        className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 h-44 sm:h-56 group"
        onMouseEnter={() => setSliderPaused(true)}
        onMouseLeave={() => setSliderPaused(false)}
      >
        <img
          key={currentSlide.url}
          src={currentSlide.url}
          alt={currentSlide.title}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover transition-opacity duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/15" />

        <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-[11px] font-semibold text-white/90">
          <span className="bg-black/45 backdrop-blur-sm px-2.5 py-1 rounded-lg">
            অটো-স্লাইড থিম ({slideIdx + 1}/{slides.length})
          </span>
          <span className="bg-emerald-600/90 px-2.5 py-1 rounded-lg">
            অ্যাড মানি ও উইথড্র ০% চার্জ
          </span>
        </div>

        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg bg-black/45 hover:bg-black/70 text-white flex items-center justify-center cursor-pointer"
              aria-label="পূর্বের থিম"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSlideIdx((prev) => (prev + 1) % slides.length)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg bg-black/45 hover:bg-black/70 text-white flex items-center justify-center cursor-pointer"
              aria-label="পরবর্তী থিম"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}

        <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3 text-white">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold truncate">{currentSlide.title}</h2>
            <p className="text-xs text-slate-200 truncate">{currentSlide.subtitle}</p>
          </div>
          {slides.length > 1 && (
            <div className="flex items-center gap-1.5 shrink-0 pb-1">
              {slides.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSlideIdx(idx)}
                  aria-label={`থিম ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === slideIdx ? 'w-5 bg-white' : 'w-1.5 bg-white/45'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 2. COMPACT SQUARE ADD MONEY & BALANCE WIDGET + KPI GRID */}
      <div className="grid md:grid-cols-12 gap-4 items-stretch">
        {/* Compact Square-Styled Add Money & Balance Card */}
        <div className="md:col-span-6 rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <p className="text-xs font-semibold text-slate-500">ওয়ালেট ব্যালেন্স</p>
            <p className="font-mono-num text-2xl sm:text-3xl font-extrabold text-slate-900 truncate">
              ৳{totalBalance.toFixed(2)}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
              <span>
                মেইন: <strong className="font-mono-num text-indigo-600">৳{(profile?.balance || 0).toFixed(0)}</strong>
              </span>
              <span>
                উইনিং: <strong className="font-mono-num text-emerald-600">৳{(profile?.winningBalance || 0).toFixed(0)}</strong>
              </span>
            </div>
            <p className="text-[11px] font-semibold text-emerald-700">
              বিকাশ · নগদ · রকেট (০% চার্জ)
            </p>
          </div>

          {/* Compact Square Add Money + Withdraw Boxes */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveView('wallet')}
              className="w-[82px] h-[82px] sm:w-[90px] sm:h-[90px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white p-2 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer"
            >
              <ArrowDownLeft className="w-5 h-5" />
              <span className="text-[11px] font-bold leading-tight text-center">অ্যাড মানি</span>
              <span className="text-[10px] text-indigo-100 font-medium">চার্জ ফ্রি</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('wallet')}
              className="w-[82px] h-[82px] sm:w-[90px] sm:h-[90px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white p-2 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer"
            >
              <ArrowUpRight className="w-5 h-5" />
              <span className="text-[11px] font-bold leading-tight text-center">উইথড্র</span>
              <span className="text-[10px] text-emerald-100 font-medium">০% চার্জ</span>
            </button>
          </div>
        </div>

        {/* 4 Compact KPI Tiles */}
        <div className="md:col-span-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-white border border-slate-200 p-3.5 flex flex-col justify-between">
            <p className="text-[11px] text-slate-500">খেলা ম্যাচ</p>
            <p className="font-mono-num text-xl font-bold mt-1 text-slate-900">
              {profile?.matchesPlayed || 0}
            </p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-3.5 flex flex-col justify-between">
            <p className="text-[11px] text-slate-500">মোট কিল</p>
            <p className="font-mono-num text-xl font-bold mt-1 text-rose-500">
              {profile?.totalKills || 0}
            </p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-3.5 flex flex-col justify-between">
            <p className="text-[11px] text-slate-500">বয়্যাহ জয়</p>
            <p className="font-mono-num text-xl font-bold mt-1 text-amber-500">
              {profile?.totalWins || 0}
            </p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-3.5 flex flex-col justify-between">
            <p className="text-[11px] text-slate-500">মোট ডিপোজিট</p>
            <p className="font-mono-num text-xl font-bold mt-1 text-emerald-600">
              ৳{(profile?.totalDeposit || 0).toFixed(0)}
            </p>
          </div>
        </div>
      </div>

      {/* Quick Action Menu Grid */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-bold text-slate-900">প্রয়োজনীয় মেনু</h2>
        <div className="grid grid-cols-4 gap-2.5 sm:gap-3.5">
          {quickMenu.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => setActiveView(item.view)}
                className="min-h-[82px] rounded-2xl bg-white border border-slate-200 p-3 flex flex-col items-center justify-center gap-2 hover:border-indigo-500/60 transition-colors cursor-pointer"
              >
                <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${item.color}`}>
                  <Icon className="w-5 h-5" />
                </span>
                <span className="text-[11px] sm:text-xs font-medium text-slate-700 text-center leading-tight">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active & Upcoming Matches Preview (with Auto Local Timezone + Live Countdown) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              চলমান ও আসন্ন টুর্নামেন্ট
            </h2>
            <p className="text-[11px] text-slate-500">
              সময় আপনার লোকাল টাইমজোন ({locationTime.cityLabel} · {locationTime.offsetLabel}) অনুযায়ী দেখানো হচ্ছে
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveView('tournaments')}
            className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
          >
            সব দেখুন
          </button>
        </div>

        {upcomingMatches.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-2">
            <Crosshair className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-700">
              বর্তমানে কোনো নতুন ম্যাচ নির্ধারিত নেই।
            </p>
            <p className="text-xs text-slate-500">
              অ্যাডমিন নতুন ম্যাচ যোগ করলে এখানে দেখতে পাবেন।
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {upcomingMatches.map((t) => {
              const isCs = t.gameMode === 'Clash Squad' || t.gameMode === 'Lone Wolf';
              const joined = joinedIds.has(t.id);
              const pct = Math.min(100, Math.round((t.joinedSlots / Math.max(1, t.maxSlots)) * 100));
              const localTimeStr = formatLocalMatchTime(t.scheduledAt, t.matchTime, locationTime.timeZone);
              const countdown = getMatchCountdown(t.scheduledAt, locationTime.nowMs);
              const effStatus = getEffectiveMatchStatus(t.status, t.scheduledAt, locationTime.nowMs);

              return (
                <div
                  key={t.id}
                  className="rounded-2xl overflow-hidden bg-white border border-slate-200 flex flex-col"
                >
                  <div className="relative h-36 bg-slate-900">
                    <img
                      src={t.imageUrl || (isCs ? CS_ART : BERMUDA_ART)}
                      alt={t.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 text-white">
                      <p className="text-xs text-amber-300 font-medium">
                        {t.gameMode} · {t.map} · {effStatus === 'live' ? 'লাইভ চলছে' : localTimeStr}
                      </p>
                      <h3 className="font-display text-base font-bold truncate">{t.title}</h3>
                    </div>
                  </div>
                  <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-slate-50 p-2">
                        <p className="text-[11px] text-slate-500">প্রাইজ পুল</p>
                        <p className="font-mono-num text-sm font-bold text-amber-600">৳{t.prizePool}</p>
                      </div>
                      <div className="rounded-lg bg-slate-50 p-2">
                        <p className="text-[11px] text-slate-500">প্রতি কিল</p>
                        <p className="font-mono-num text-sm font-bold text-slate-900">৳{t.perKillPrize}</p>
                      </div>
                      <div className="rounded-lg bg-slate-50 p-2">
                        <p className="text-[11px] text-slate-500">এন্ট্রি ফি</p>
                        <p className="font-mono-num text-sm font-bold text-indigo-600">
                          {t.entryFee === 0 ? 'ফ্রি' : `৳${t.entryFee}`}
                        </p>
                      </div>
                    </div>

                    {countdown.hasSchedule && (
                      <div className="flex items-center justify-between text-xs bg-slate-50 rounded-lg px-3 py-1.5">
                        <span className="text-slate-500 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-indigo-600" />
                          <span>অটো-অ্যাডভান্স</span>
                        </span>
                        <span
                          className={`font-mono-num font-bold ${
                            countdown.isPast
                              ? 'text-emerald-600'
                              : countdown.isSoon
                              ? 'text-amber-600'
                              : 'text-indigo-600'
                          }`}
                        >
                          {countdown.label}
                        </span>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs text-slate-500">
                        <span>স্লট বুকিং</span>
                        <span className="font-mono-num font-semibold text-slate-800">
                          {t.joinedSlots} / {t.maxSlots}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveView(joined ? 'my-matches' : 'tournaments')}
                      className={`w-full min-h-[44px] rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                        joined
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                      }`}
                    >
                      {joined ? 'জয়েন করা আছে · রুম দেখুন' : 'ম্যাচে জয়েন করুন'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Referral Box */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="font-display text-sm font-bold text-slate-900">
            বন্ধুদের রেফার করে স্কোয়াড তৈরি করুন
          </h3>
          <p className="text-xs text-slate-500">
            আপনার রেফারেল কোড শেয়ার করুন এবং একসাথে টুর্নামেন্ট খেলুন।
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono-num text-sm font-bold px-3.5 py-2 rounded-xl bg-slate-100 border border-slate-200 text-indigo-600">
            {profile?.referralCode}
          </span>
          <button
            type="button"
            onClick={() => copyText(profile?.referralCode || '', 'ref')}
            className="min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {copiedRef ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>কপি</span>
          </button>
        </div>
      </div>

      <RulesNoticeModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
