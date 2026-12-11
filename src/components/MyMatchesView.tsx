import { useState } from 'react';
import { Copy, Gamepad2, KeyRound, Lock, Search, X } from 'lucide-react';
import { useStb } from '../context/StbContext';
import {
  formatLocalMatchTime,
  getEffectiveMatchStatus,
  getMatchCountdown,
} from '../lib/locationTime';
import { getTournamentRoomSecret } from '../lib/stbService';
import { TournamentRoomSecret } from '../types/stb';

export function MyMatchesView() {
  const { myRegistrations, tournaments, locationTime, setActiveView, showToast } = useStb();
  const [tab, setTab] = useState<'all' | 'upcoming' | 'live' | 'completed'>('all');
  const [search, setSearch] = useState('');

  const [selectedTitle, setSelectedTitle] = useState('');
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [loadingSecret, setLoadingSecret] = useState(false);
  const [secret, setSecret] = useState<TournamentRoomSecret | null>(null);

  const tourneyMap = new Map(tournaments.map((t) => [t.id, t]));

  const rows = myRegistrations
    .map((reg) => ({
      reg,
      tourney: tourneyMap.get(reg.tournamentId),
    }))
    .filter(({ reg, tourney }) => {
      const status = tourney?.status || 'upcoming';
      const tabMatch = tab === 'all' || status === tab;
      const q = search.trim().toLowerCase();
      const searchMatch =
        !q ||
        reg.tournamentTitle.toLowerCase().includes(q) ||
        reg.ffName.toLowerCase().includes(q);
      return tabMatch && searchMatch;
    });

  const handleOpenRoom = async (tournamentId: string, title: string) => {
    setSelectedTitle(title);
    setRoomModalOpen(true);
    setSecret(null);
    setLoadingSecret(true);
    try {
      const res = await getTournamentRoomSecret(tournamentId);
      setSecret(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'রুম আইডি আনা যায়নি।', 'error');
    } finally {
      setLoadingSecret(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            মাই ম্যাচ হিস্ট্রি
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            আপনার জয়েন করা ম্যাচ ও রুম আইডি এখানে পাবেন
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveView('tournaments')}
          className="min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
        >
          + নতুন ম্যাচ খুঁজুন
        </button>
      </div>

      {/* Tabs + Search (matches Orders History screenshot 10) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 overflow-x-auto">
          {[
            { id: 'all', label: `সব (${myRegistrations.length})` },
            { id: 'upcoming', label: 'আসন্ন' },
            { id: 'live', label: 'লাইভ' },
            { id: 'completed', label: 'সম্পন্ন' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ম্যাচের নাম দিয়ে খুঁজুন..."
            className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 text-sm"
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
          <Gamepad2 className="w-9 h-9 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            আপনি এখনো কোনো ম্যাচে জয়েন করেননি।
          </p>
          <button
            type="button"
            onClick={() => setActiveView('tournaments')}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
          >
            টুর্নামেন্ট দেখুন
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map(({ reg, tourney }) => {
            const effStatus = tourney
              ? getEffectiveMatchStatus(tourney.status, tourney.scheduledAt, locationTime.nowMs)
              : 'upcoming';
            const localTime = tourney
              ? formatLocalMatchTime(tourney.scheduledAt, tourney.matchTime, locationTime.timeZone)
              : 'আসন্ন';
            const countdown = tourney
              ? getMatchCountdown(tourney.scheduledAt, locationTime.nowMs)
              : null;

            return (
              <div
                key={reg.id}
                className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <p className="text-xs text-indigo-600 font-medium">
                    স্লট #{reg.slotNumber} · {tourney?.gameMode || 'Match'} · {tourney?.map || 'Bermuda'} ·{' '}
                    {effStatus === 'live'
                      ? 'লাইভ চলছে'
                      : effStatus === 'completed'
                      ? 'সম্পন্ন'
                      : localTime}
                    {countdown?.hasSchedule && effStatus !== 'completed' ? ` (${countdown.label})` : ''}
                  </p>
                  <h3 className="font-display text-base font-bold text-slate-900 truncate">
                    {reg.tournamentTitle}
                  </h3>
                  <p className="text-xs text-slate-500 font-mono-num">
                    IGN: {reg.ffName} · এন্ট্রি: ৳{reg.entryFeePaid}
                    {reg.resultStatus === 'awarded' &&
                      ` · কিল: ${reg.kills} · পজিশন: #${reg.placement || '-'} · জয়: ৳${reg.prizeWon}`}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenRoom(reg.tournamentId, reg.tournamentTitle)}
                  className="min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-2 shrink-0 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>রুম আইডি ও পাসওয়ার্ড</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {roomModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                কাস্টম রুম তথ্য
              </h3>
              <button
                type="button"
                onClick={() => setRoomModalOpen(false)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{selectedTitle}</p>

            {loadingSecret ? (
              <p className="py-6 text-center text-sm text-slate-500">লোড হচ্ছে...</p>
            ) : !secret || !secret.roomId ? (
              <div className="rounded-xl bg-slate-50 dark:bg-[#0D1220] p-6 text-center space-y-2">
                <Lock className="w-8 h-8 text-amber-500 mx-auto" />
                <p className="text-sm font-semibold">এখনো রুম আইডি আপডেট হয়নি</p>
                <p className="text-xs text-slate-500">ম্যাচ শুরুর ১০ মিনিট আগে এখানে পেয়ে যাবেন।</p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl bg-slate-50 dark:bg-[#0D1220] p-3.5 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-slate-500">Room ID</p>
                    <p className="font-mono-num text-lg font-bold text-indigo-500">{secret.roomId}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(secret.roomId);
                      showToast('Room ID কপি হয়েছে!');
                    }}
                    className="min-h-[38px] px-3 rounded-lg bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> কপি
                  </button>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-[#0D1220] p-3.5 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-slate-500">Password</p>
                    <p className="font-mono-num text-lg font-bold text-amber-500">{secret.roomPass}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(secret.roomPass);
                      showToast('পাসওয়ার্ড কপি হয়েছে!');
                    }}
                    className="min-h-[38px] px-3 rounded-lg bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> কপি
                  </button>
                </div>
                {secret.note && <p className="text-xs text-slate-500">নোট: {secret.note}</p>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
