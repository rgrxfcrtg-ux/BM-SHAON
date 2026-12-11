import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Gamepad2,
  Gift,
  Loader2,
  MapPin,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useStb } from '../context/StbContext';
import { createPlayerProfile } from '../lib/stbService';
import { RulesNoticeModal, RulesSummaryBox } from './RulesNoticeModal';

const STB_EMBLEM = '/src/assets/images/stb_emblem_avatar_1796929023912.jpg';
const HERO_ARENA = '/src/assets/images/stb_hero_arena_1796929024682.jpg';

function parseFriendlyError(err: unknown, fallback: string): string {
  if (!(err instanceof Error) || !err.message) return fallback;
  try {
    const parsed = JSON.parse(err.message) as { error?: string };
    if (parsed?.error) {
      if (parsed.error.includes('Missing or insufficient permissions')) {
        return 'অ্যাকাউন্ট তৈরি করতে পারমিশন পাওয়া যায়নি। দয়া করে আবার লগইন করে চেষ্টা করুন।';
      }
      return parsed.error;
    }
  } catch {
    // Plain error message
  }
  return err.message;
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { authReady, firebaseUser, profile, profileLoading, locationTime, signInWithGoogle, logout, showToast } =
    useStb();
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [submittingProfile, setSubmittingProfile] = useState(false);
  const [regError, setRegError] = useState('');
  const [rulesModalOpen, setRulesModalOpen] = useState(false);

  const [fullName, setFullName] = useState('');
  const [ffName, setFfName] = useState('');
  const [phone, setPhone] = useState('');
  const [referredBy, setReferredBy] = useState('');

  // Auto-fill player's display name from Google account when registration opens
  useEffect(() => {
    if (firebaseUser?.displayName && !fullName) {
      setFullName(firebaseUser.displayName);
    }
  }, [firebaseUser?.displayName]);

  if (!authReady || (firebaseUser && profileLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3 text-center">
          <img
            src={STB_EMBLEM}
            alt="STORM BREAKERS (STB)"
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-2xl object-cover ring-2 ring-indigo-500/40"
          />
          <p className="text-sm font-medium text-slate-600">
            STORM BREAKERS (STB) লোড হচ্ছে...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    const handleGoogle = async () => {
      setAuthError('');
      setSigningIn(true);
      try {
        await signInWithGoogle();
      } catch (err) {
        const msg = parseFriendlyError(err, 'Google দিয়ে লগইন করতে সমস্যা হয়েছে।');
        setAuthError(msg);
        showToast(msg, 'error');
      } finally {
        setSigningIn(false);
      }
    };

    return (
      <div className="min-h-screen grid lg:grid-cols-2 bg-slate-50">
        <div className="relative hidden lg:flex flex-col justify-between p-10 overflow-hidden bg-[#0E1322] text-white">
          <img
            src={HERO_ARENA}
            alt="STORM BREAKERS Arena"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F19] via-[#0B0F19]/65 to-indigo-950/50" />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src={STB_EMBLEM}
                alt="STB Crest"
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-xl object-cover"
              />
              <span className="font-display text-xl font-bold tracking-tight">STORM BREAKERS (STB)</span>
            </div>
            <span className="text-xs text-slate-300 flex items-center gap-1.5 font-mono-num">
              <MapPin className="w-3.5 h-3.5 text-amber-400" />
              {locationTime.cityLabel} · {locationTime.offsetLabel}
            </span>
          </div>

          <div className="relative z-10 max-w-lg space-y-4">
            <h1 className="font-display text-4xl font-extrabold leading-tight [text-wrap:balance]">
              বাংলাদেশের সেরা ফ্রি ফায়ার টুর্নামেন্ট ওয়েবসাইট
            </h1>
            <p className="text-slate-300 text-base leading-relaxed">
              প্রতিদিন Solo, Duo, Squad ও Clash Squad কাস্টম রুমে অংশগ্রহণ করুন। বিকাশ, নগদ ও রকেটে ০% চার্জে অটো অ্যাড মানি এবং দ্রুত উইথড্র করুন।
            </p>
            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/10 text-sm">
              <div>
                <p className="font-mono-num text-xl font-bold text-amber-400">bKash</p>
                <p className="text-slate-400">০% চার্জ অটো</p>
              </div>
              <div>
                <p className="font-mono-num text-xl font-bold text-orange-400">Nagad</p>
                <p className="text-slate-400">০% চার্জ উইথড্র</p>
              </div>
              <div>
                <p className="font-mono-num text-xl font-bold text-purple-400">Rocket</p>
                <p className="text-slate-400">নিরাপদ লেনদেন</p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center p-4 sm:p-8">
          <div className="w-full max-w-md space-y-4">
            <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-7 space-y-5 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={STB_EMBLEM}
                    alt="STORM BREAKERS"
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-xl object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <h2 className="font-display text-xl font-bold text-slate-900 truncate">
                      STORM BREAKERS <span className="text-indigo-600">(STB)</span>
                    </h2>
                    <p className="text-xs text-slate-500 flex items-center gap-1 truncate">
                      <MapPin className="w-3 h-3 text-indigo-600 shrink-0" />
                      <span>{locationTime.cityLabel} · {locationTime.localClock}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRulesModalOpen(true)}
                  className="min-h-[36px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
                  <span>নিয়মাবলি</span>
                </button>
              </div>

              {/* App Rules & Zero-Fee Guarantee shown immediately on entry */}
              <RulesSummaryBox compact />

              <div className="flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setRulesModalOpen(true)}
                  className="text-indigo-600 font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>সব নিয়ম-কানুন বিস্তারিত পড়ুন</span>
                </button>
                <span className="text-emerald-700 font-semibold">অ্যাড মানি ও উইথড্র ফ্রি</span>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogle}
                disabled={signingIn}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                {signingIn ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-5 h-5" />
                )}
                <span>{signingIn ? 'প্রবেশ করা হচ্ছে...' : 'নিয়ম মেনে Google দিয়ে প্রবেশ করুন'}</span>
              </button>

              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-slate-500 pt-2 border-t border-slate-100">
                <span>বিকাশ</span>
                <span aria-hidden="true">·</span>
                <span>নগদ</span>
                <span aria-hidden="true">·</span>
                <span>রকেট</span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 font-semibold">০% ফি</span>
                <span aria-hidden="true">·</span>
                <span>অফিসিয়াল ওয়েবসাইট</span>
              </div>
            </div>
          </div>
        </div>

        <RulesNoticeModal open={rulesModalOpen} onClose={() => setRulesModalOpen(false)} />
      </div>
    );
  }

  if (!profile) {
    const handleCompleteProfile = async (e: React.FormEvent) => {
      e.preventDefault();
      setRegError('');

      const cleanFullName = fullName.trim();
      const cleanFfName = ffName.trim();
      const cleanPhone = phone.trim();

      if (!cleanFullName || !cleanFfName) {
        const msg = 'আপনার পূর্ণ নাম এবং Free Fire ইন-গেম নাম (IGN) লিখুন।';
        setRegError(msg);
        showToast(msg, 'error');
        return;
      }

      setSubmittingProfile(true);
      try {
        await createPlayerProfile({
          uid: firebaseUser.uid,
          email: firebaseUser.email || 'player@stb.local',
          fullName: cleanFullName || firebaseUser.displayName || 'STB Player',
          ffName: cleanFfName,
          ffUid: '',
          phone: cleanPhone,
          referredBy: referredBy.trim(),
        });
        showToast('STORM BREAKERS অ্যাকাউন্ট তৈরি সফল হয়েছে!');
      } catch (err) {
        const msg = parseFriendlyError(err, 'প্রোফাইল সেভ করা যায়নি। আবার চেষ্টা করুন।');
        setRegError(msg);
        showToast(msg, 'error');
      } finally {
        setSubmittingProfile(false);
      }
    };

    return (
      <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-slate-50">
        <div className="w-full max-w-md space-y-4">
          <form
            onSubmit={handleCompleteProfile}
            className="w-full rounded-2xl bg-white border border-slate-200 p-6 sm:p-7 space-y-5 shadow-sm"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={STB_EMBLEM}
                  alt="STORM BREAKERS"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-xl object-cover shrink-0"
                />
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-bold text-slate-900 truncate">
                    আপনার প্রোফাইল সেট করুন
                  </h2>
                  <p className="text-xs text-slate-500 truncate">
                    {firebaseUser.email || 'নতুন প্লেয়ার রেজিস্ট্রেশন'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={logout}
                className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 shrink-0 cursor-pointer"
              >
                লগআউট
              </button>
            </div>

            {regError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{regError}</span>
              </div>
            )}

            <div className="space-y-3.5">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">পূর্ণ নাম (Full Name)</span>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="আপনার নাম লিখুন"
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">Free Fire IGN (ইন-গেম নাম)</span>
                <div className="relative">
                  <Gamepad2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={ffName}
                    onChange={(e) => setFfName(e.target.value)}
                    placeholder="যেমন: STB_SHADOW"
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  মোবাইল নাম্বার (bKash/Nagad/Rocket · ঐচ্ছিক)
                </span>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="tel"
                    maxLength={20}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">রেফারেল কোড (ঐচ্ছিক)</span>
                <div className="relative">
                  <Gift className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    maxLength={24}
                    value={referredBy}
                    onChange={(e) => setReferredBy(e.target.value)}
                    placeholder="STB-XXXXXX"
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </label>
            </div>

            <button
              type="submit"
              disabled={submittingProfile}
              className="w-full min-h-[48px] rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>{submittingProfile ? 'সেভ হচ্ছে...' : 'অ্যাকাউন্ট সম্পন্ন করুন'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
