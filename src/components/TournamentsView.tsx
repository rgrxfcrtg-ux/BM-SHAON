import React, { useState } from 'react';
import { Clock, Copy, KeyRound, Lock, MapPin, ShieldAlert, Swords, Users, X } from 'lucide-react';
import { useStb } from '../context/StbContext';
import {
  formatLocalMatchTime,
  getEffectiveMatchStatus,
  getMatchCountdown,
} from '../lib/locationTime';
import {
  getTournamentRegistrations,
  getTournamentRoomSecret,
  joinTournamentAtomic,
} from '../lib/stbService';
import { Tournament, TournamentRegistration, TournamentRoomSecret } from '../types/stb';

const BERMUDA_ART = '/src/assets/images/map_bermuda_clash_1796929022511.jpg';
const CS_ART = '/src/assets/images/map_clash_squad_1796929024689.jpg';

export function TournamentsView() {
  const { profile, tournaments, myRegistrations, locationTime, setActiveView, showToast } = useStb();
  const [modeFilter, setModeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'completed'>('active');

  const [joinTarget, setJoinTarget] = useState<Tournament | null>(null);
  const [ffName, setFfName] = useState(profile?.ffName || '');
  const [ffUid, setFfUid] = useState(profile?.ffUid || '');
  const [squadMembers, setSquadMembers] = useState('');
  const [joining, setJoining] = useState(false);

  const [roomTarget, setRoomTarget] = useState<Tournament | null>(null);
  const [roomSecret, setRoomSecret] = useState<TournamentRoomSecret | null>(null);
  const [loadingRoom, setLoadingRoom] = useState(false);

  const [rosterTarget, setRosterTarget] = useState<Tournament | null>(null);
  const [roster, setRoster] = useState<TournamentRegistration[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);

  const joinedMap = new Map(myRegistrations.map((r) => [r.tournamentId, r]));

  const filtered = tournaments.filter((t) => {
    const statusOk =
      statusFilter === 'active'
        ? t.status === 'upcoming' || t.status === 'live'
        : t.status === 'completed';
    const modeOk = modeFilter === 'all' || t.gameMode === modeFilter;
    return statusOk && modeOk;
  });

  const openJoinModal = (t: Tournament) => {
    setFfName(profile?.ffName || '');
    setFfUid(profile?.ffUid || '');
    setSquadMembers('');
    setJoinTarget(t);
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinTarget || !profile) return;
    const cleanedUid = ffUid.replace(/[^0-9]/g, '');
    if (!ffName.trim() || (cleanedUid.length > 0 && cleanedUid.length < 4)) {
      showToast('সঠিক ফ্রি ফায়ার নাম লিখুন (UID দিলে অন্তত ৪ সংখ্যা হতে হবে)।', 'error');
      return;
    }
    setJoining(true);
    try {
      const slot = await joinTournamentAtomic({
        tournamentId: joinTarget.id,
        userId: profile.uid,
        ffName: ffName.trim(),
        ffUid: cleanedUid,
        squadMembers: squadMembers.trim(),
      });
      showToast(`সফলভাবে জয়েন হয়েছে! আপনার স্লট নং #${slot}`);
      setJoinTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ম্যাচে জয়েন করা যায়নি।', 'error');
    } finally {
      setJoining(false);
    }
  };

  const openRoomModal = async (t: Tournament) => {
    setRoomTarget(t);
    setRoomSecret(null);
    setLoadingRoom(true);
    try {
      const secret = await getTournamentRoomSecret(t.id);
      setRoomSecret(secret);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'রুম তথ্য আনা যায়নি।', 'error');
    } finally {
      setLoadingRoom(false);
    }
  };

  const openRosterModal = async (t: Tournament) => {
    setRosterTarget(t);
    setRoster([]);
    setLoadingRoster(true);
    try {
      const regs = await getTournamentRegistrations(t.id);
      setRoster(regs);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'প্লেয়ার তালিকা আনা যায়নি।', 'error');
    } finally {
      setLoadingRoster(false);
    }
  };

  const modeOptions = [
    { id: 'all', label: 'সব মোড' },
    { id: 'BR Solo', label: 'BR Solo' },
    { id: 'BR Duo', label: 'BR Duo' },
    { id: 'BR Squad', label: 'BR Squad' },
    { id: 'Clash Squad', label: 'Clash Squad' },
    { id: 'Lone Wolf', label: 'Lone Wolf' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            ফ্রি ফায়ার টুর্নামেন্টসমূহ
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 flex items-center gap-1.5 mt-0.5">
            <MapPin className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span>
              আপনার সময় ({locationTime.cityLabel} · {locationTime.offsetLabel}) অনুযায়ী ম্যাচের সময় নির্ধারিত
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#13192B] border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setStatusFilter('active')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              statusFilter === 'active'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            চলমান ও আসন্ন
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('completed')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              statusFilter === 'completed'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            সম্পন্ন ম্যাচ
          </button>
        </div>
      </div>

      {/* Game Mode Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {modeOptions.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setModeFilter(m.id)}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
              modeFilter === m.id
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white dark:bg-[#13192B] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-500/50'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
          <Swords className="w-9 h-9 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            এই ক্যাটাগরিতে কোনো ম্যাচ পাওয়া যায়নি।
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {filtered.map((t) => {
            const reg = joinedMap.get(t.id);
            const isFull = t.joinedSlots >= t.maxSlots;
            const pct = Math.min(100, Math.round((t.joinedSlots / Math.max(1, t.maxSlots)) * 100));
            const isCs = t.gameMode === 'Clash Squad' || t.gameMode === 'Lone Wolf';
            const localTimeStr = formatLocalMatchTime(t.scheduledAt, t.matchTime, locationTime.timeZone);
            const countdown = getMatchCountdown(t.scheduledAt, locationTime.nowMs);
            const effStatus = getEffectiveMatchStatus(t.status, t.scheduledAt, locationTime.nowMs);

            return (
              <div
                key={t.id}
                className="rounded-2xl overflow-hidden bg-white border border-slate-200 flex flex-col"
              >
                <div className="relative h-40 bg-slate-900">
                  <img
                    src={t.imageUrl || (isCs ? CS_ART : BERMUDA_ART)}
                    alt={t.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 text-white">
                    <div className="flex items-center justify-between gap-2 text-xs text-amber-300 font-medium">
                      <span>{t.gameMode} · {t.map}</span>
                      <span>
                        {effStatus === 'live'
                          ? 'লাইভ চলছে'
                          : effStatus === 'completed'
                          ? 'সম্পন্ন'
                          : localTimeStr}
                      </span>
                    </div>
                    <h2 className="font-display text-lg font-bold truncate mt-0.5">{t.title}</h2>
                  </div>
                </div>

                <div className="p-4 sm:p-5 space-y-4 flex-1 flex flex-col justify-between">
                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <p className="text-[11px] text-slate-500">মোট প্রাইজ</p>
                      <p className="font-mono-num text-sm font-bold text-amber-600">৳{t.prizePool}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <p className="text-[11px] text-slate-500">প্রতি কিল</p>
                      <p className="font-mono-num text-sm font-bold text-slate-900">
                        ৳{t.perKillPrize}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <p className="text-[11px] text-slate-500">এন্ট্রি ফি</p>
                      <p className="font-mono-num text-sm font-bold text-indigo-600">
                        {t.entryFee === 0 ? 'ফ্রি' : `৳${t.entryFee}`}
                      </p>
                    </div>
                  </div>

                  {countdown.hasSchedule && t.status !== 'completed' && (
                    <div className="flex items-center justify-between text-xs bg-slate-50 rounded-xl px-3 py-2">
                      <span className="text-slate-500 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-indigo-600" />
                        <span>লোকাল সময়: {localTimeStr}</span>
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

                  {t.rules && (
                    <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                      নিয়ম: {t.rules}
                    </p>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">
                        স্লট: <strong className="font-mono-num text-slate-900 dark:text-white">{t.joinedSlots}/{t.maxSlots}</strong>
                      </span>
                      <span className="font-mono-num text-slate-500 dark:text-slate-400">
                        বাকি {Math.max(0, t.maxSlots - t.joinedSlots)} টি
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${isFull ? 'bg-rose-500' : 'bg-indigo-500'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 pt-1">
                    {reg ? (
                      <button
                        type="button"
                        onClick={() => openRoomModal(t)}
                        className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <KeyRound className="w-4 h-4" />
                        <span>রুম আইডি (স্লট #{reg.slotNumber})</span>
                      </button>
                    ) : t.status === 'upcoming' ? (
                      <button
                        type="button"
                        disabled={isFull}
                        onClick={() => openJoinModal(t)}
                        className="flex-1 min-h-[44px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-400 dark:disabled:bg-slate-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                      >
                        {isFull ? 'স্লট পূর্ণ' : t.entryFee === 0 ? 'ফ্রি জয়েন করুন' : `জয়েন করুন (৳${t.entryFee})`}
                      </button>
                    ) : (
                      <div className="flex-1 min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 text-xs font-semibold flex items-center justify-center">
                        {t.winnerName ? `বিজয়ী: ${t.winnerName}` : 'ম্যাচ সমাপ্ত'}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => openRosterModal(t)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Users className="w-4 h-4" />
                      <span>প্লেয়ার</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Join Match Modal */}
      {joinTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <form
            onSubmit={handleJoinSubmit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                ম্যাচে রেজিস্ট্রেশন করুন
              </h3>
              <button
                type="button"
                onClick={() => setJoinTarget(null)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-[#0D1220] p-3.5 space-y-1 text-xs">
              <p className="font-semibold text-slate-900 dark:text-white text-sm">{joinTarget.title}</p>
              <p className="text-slate-500 dark:text-slate-400">
                এন্ট্রি ফি: <strong className="font-mono-num text-indigo-500">৳{joinTarget.entryFee}</strong> · আপনার মোট ব্যালেন্স:{' '}
                <strong className="font-mono-num text-emerald-500">
                  ৳{((profile?.balance || 0) + (profile?.winningBalance || 0)).toFixed(2)}
                </strong>
              </p>
            </div>

            {(profile?.balance || 0) + (profile?.winningBalance || 0) < joinTarget.entryFee && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 flex items-center justify-between gap-2 text-xs text-rose-500">
                <span className="flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  পর্যাপ্ত ব্যালেন্স নেই!
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setJoinTarget(null);
                    setActiveView('wallet');
                  }}
                  className="underline font-semibold cursor-pointer"
                >
                  ব্যালেন্স যোগ করুন
                </button>
              </div>
            )}

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Free Fire IGN</span>
              <input
                type="text"
                required
                maxLength={40}
                value={ffName}
                onChange={(e) => setFfName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-sm"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Free Fire UID (ঐচ্ছিক)
              </span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={20}
                value={ffUid}
                placeholder="ঐচ্ছিক"
                onChange={(e) => setFfUid(e.target.value.replace(/[^0-9]/g, ''))}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
              />
            </label>

            {joinTarget.gameMode !== 'BR Solo' && joinTarget.gameMode !== 'Lone Wolf' && (
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  স্কোয়াড / পার্টনারদের নাম (ঐচ্ছিক)
                </span>
                <input
                  type="text"
                  maxLength={160}
                  value={squadMembers}
                  onChange={(e) => setSquadMembers(e.target.value)}
                  placeholder="যেমন: Player2, Player3, Player4"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-sm"
                />
              </label>
            )}

            <button
              type="submit"
              disabled={joining}
              className="w-full min-h-[46px] rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-semibold text-sm cursor-pointer"
            >
              {joining ? 'প্রসেস হচ্ছে...' : `নিশ্চিত করুন (৳${joinTarget.entryFee})`}
            </button>
          </form>
        </div>
      )}

      {/* Room Credentials Modal */}
      {roomTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                কাস্টম রুম আইডি ও পাসওয়ার্ড
              </h3>
              <button
                type="button"
                onClick={() => setRoomTarget(null)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{roomTarget.title}</p>

            {loadingRoom ? (
              <div className="py-8 text-center text-sm text-slate-500">রুম তথ্য লোড হচ্ছে...</div>
            ) : !roomSecret || !roomSecret.roomId ? (
              <div className="rounded-xl bg-slate-50 dark:bg-[#0D1220] p-6 text-center space-y-2">
                <Lock className="w-8 h-8 text-amber-500 mx-auto" />
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  রুম আইডি এখনো প্রকাশ করা হয়নি
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ম্যাচ শুরুর ১০ মিনিট আগে অ্যাডমিন এখানে রুম আইডি ও পাসওয়ার্ড আপডেট করবেন।
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-slate-500">Room ID</p>
                    <p className="font-mono-num text-lg font-bold text-indigo-500">{roomSecret.roomId}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(roomSecret.roomId);
                      showToast('Room ID কপি হয়েছে!');
                    }}
                    className="min-h-[38px] px-3 rounded-lg bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> কপি
                  </button>
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-slate-500">Password</p>
                    <p className="font-mono-num text-lg font-bold text-amber-500">{roomSecret.roomPass}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(roomSecret.roomPass);
                      showToast('পাসওয়ার্ড কপি হয়েছে!');
                    }}
                    className="min-h-[38px] px-3 rounded-lg bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> কপি
                  </button>
                </div>

                {roomSecret.note && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">নোট: {roomSecret.note}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Participant Roster Modal */}
      {rosterTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  অংশগ্রহণকারী প্লেয়ার
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{rosterTarget.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setRosterTarget(null)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
              {loadingRoster ? (
                <p className="py-6 text-center text-sm text-slate-500">তালিকা লোড হচ্ছে...</p>
              ) : roster.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">এখনো কেউ জয়েন করেনি।</p>
              ) : (
                roster.map((r) => (
                  <div key={r.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        #{r.slotNumber} · {r.ffName}
                      </p>
                      <p className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                        {r.ffUid ? `UID: ${r.ffUid}` : 'STB Player'}{' '}
                        {r.squadMembers ? `· ${r.squadMembers}` : ''}
                      </p>
                    </div>
                    {r.resultStatus === 'awarded' && (
                      <div className="text-right shrink-0">
                        <p className="font-mono-num text-xs font-bold text-amber-500">৳{r.prizeWon}</p>
                        <p className="text-[11px] text-slate-500">{r.kills} কিল</p>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
