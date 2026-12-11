import React, { useState } from 'react';
import { Award, CheckCircle2, Copy, Headphones, Pencil, Plus, RefreshCw, Search, Send, Trash2, Trophy, User, X } from 'lucide-react';
import { useStb } from '../context/StbContext';
import {
  adminDeleteLeaderboardPlayer,
  adminSyncAllUsersToLeaderboard,
  adminUpsertLeaderboardPlayer,
  createSupportTicket,
  getTournamentRegistrations,
  updatePlayerProfile,
} from '../lib/stbService';
import { formatLocalMatchTime } from '../lib/locationTime';
import { PlayerPublic, Tournament, TournamentRegistration } from '../types/stb';

export function ResultsView() {
  const { tournaments, locationTime, showToast } = useStb();
  const [selected, setSelected] = useState<Tournament | null>(null);
  const [scorecard, setScorecard] = useState<TournamentRegistration[]>([]);
  const [loading, setLoading] = useState(false);

  const completed = tournaments.filter((t) => t.status === 'completed');

  const loadScorecard = async (t: Tournament) => {
    setSelected(t);
    setLoading(true);
    try {
      const list = await getTournamentRegistrations(t.id);
      list.sort((a, b) => (a.placement || 999) - (b.placement || 999) || b.kills - a.kills);
      setScorecard(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ফলাফল লোড করা যায়নি।', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white p-5 sm:p-6">
        <p className="text-xs font-semibold text-indigo-200">COMPLETED TOURNAMENTS</p>
        <h1 className="font-display text-2xl font-bold mt-1">সম্পন্ন ম্যাচ ও ফলাফল</h1>
        <p className="text-xs sm:text-sm text-indigo-100 mt-1">
          প্রতিটি ম্যাচের বিজয়ী ও কিল-ভিত্তিক প্রাইজ ডিস্ট্রিবিউশন দেখুন।
        </p>
      </div>

      {completed.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
          <Trophy className="w-9 h-9 text-amber-500 mx-auto" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            এখনো কোনো ম্যাচ সম্পন্ন হয়নি।
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {completed.map((t) => (
            <div
              key={t.id}
              className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.gameMode} · {t.map} · {formatLocalMatchTime(t.scheduledAt, t.matchTime, locationTime.timeZone)}
                  </p>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    {t.title}
                  </h3>
                </div>
                <span className="font-mono-num text-sm font-bold text-amber-500">৳{t.prizePool}</span>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-[#0D1220] p-3 flex items-center justify-between text-xs">
                <span className="text-slate-500">চ্যাম্পিয়ন / বয়্যাহ</span>
                <span className="font-bold text-emerald-500">{t.winnerName || 'ঘোষিত হয়েছে'}</span>
              </div>

              <button
                type="button"
                onClick={() => loadScorecard(t)}
                className="w-full min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
              >
                স্কোরবোর্ড দেখুন
              </button>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold">স্কোরবোর্ড: {selected.title}</h3>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="text-xs text-slate-500 hover:text-rose-500 cursor-pointer"
            >
              বন্ধ করুন
            </button>
          </div>
          {loading ? (
            <p className="text-sm text-slate-500 py-4">লোড হচ্ছে...</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2 pr-3">পজিশন</th>
                    <th className="py-2 pr-3">প্লেয়ার</th>
                    <th className="py-2 pr-3 text-right">কিল</th>
                    <th className="py-2 text-right">পুরস্কার</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {scorecard.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-3 font-mono-num font-bold">#{r.placement || '-'}</td>
                      <td className="py-2.5 pr-3">{r.ffName}</td>
                      <td className="py-2.5 pr-3 text-right font-mono-num">{r.kills}</td>
                      <td className="py-2.5 text-right font-mono-num font-bold text-emerald-500">
                        ৳{r.prizeWon}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function LeaderboardView() {
  const { leaderboard, isAdmin, showToast } = useStb();
  const [search, setSearch] = useState('');
  const [syncing, setSyncing] = useState(false);

  const [editModal, setEditModal] = useState(false);
  const [editingUid, setEditingUid] = useState<string | undefined>(undefined);
  const [ffName, setFfName] = useState('');
  const [ffUid, setFfUid] = useState('');
  const [matchesPlayed, setMatchesPlayed] = useState('0');
  const [totalKills, setTotalKills] = useState('0');
  const [totalWins, setTotalWins] = useState('0');
  const [totalEarnings, setTotalEarnings] = useState('0');
  const [saving, setSaving] = useState(false);

  const filtered = leaderboard.filter((p) => {
    const q = search.trim().toLowerCase();
    return !q || p.ffName.toLowerCase().includes(q) || p.ffUid.includes(q);
  });

  const openAddModal = () => {
    setEditingUid(undefined);
    setFfName('');
    setFfUid('');
    setMatchesPlayed('0');
    setTotalKills('0');
    setTotalWins('0');
    setTotalEarnings('0');
    setEditModal(true);
  };

  const openEditModal = (p: PlayerPublic) => {
    setEditingUid(p.uid);
    setFfName(p.ffName);
    setFfUid(p.ffUid);
    setMatchesPlayed(String(p.matchesPlayed));
    setTotalKills(String(p.totalKills));
    setTotalWins(String(p.totalWins));
    setTotalEarnings(String(p.totalEarnings));
    setEditModal(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ffName.trim() || ffUid.replace(/[^0-9]/g, '').length < 4) {
      showToast('সঠিক প্লেয়ার নাম ও অন্তত ৪ সংখ্যার FF UID দিন।', 'error');
      return;
    }
    setSaving(true);
    try {
      await adminUpsertLeaderboardPlayer({
        uid: editingUid,
        ffName: ffName.trim(),
        ffUid: ffUid.replace(/[^0-9]/g, ''),
        matchesPlayed: Number(matchesPlayed) || 0,
        totalKills: Number(totalKills) || 0,
        totalWins: Number(totalWins) || 0,
        totalEarnings: Number(totalEarnings) || 0,
      });
      setEditModal(false);
      showToast('লিডারবোর্ড আপডেট হয়েছে!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'সেভ করা যায়নি।', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncAll = async () => {
    setSyncing(true);
    try {
      const count = await adminSyncAllUsersToLeaderboard();
      showToast(`${count} জন প্লেয়ারের নাম লিডারবোর্ডে যুক্ত হয়েছে!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'সিঙ্ক ব্যর্থ হয়েছে।', 'error');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            টপ প্লেয়ার র‍্যাংকিং ({leaderboard.length} জন)
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            সকল নিবন্ধিত প্লেয়ারের নাম, কিল ও আয় অনুযায়ী STORM BREAKERS (STB) লিডারবোর্ড
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <>
              <button
                type="button"
                disabled={syncing}
                onClick={handleSyncAll}
                className="min-h-[40px] px-3.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>সব ইউজার সিঙ্ক</span>
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="min-h-[40px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>নাম যোগ করুন</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="প্লেয়ারের নাম বা FF UID দিয়ে খুঁজুন..."
          className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-white border border-slate-200 text-sm"
        />
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">কোনো প্লেয়ার ডেটা পাওয়া যায়নি।</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">প্লেয়ারের নাম (IGN)</th>
                  <th className="px-4 py-3 text-right">ম্যাচ</th>
                  <th className="px-4 py-3 text-right">কিল</th>
                  <th className="px-4 py-3 text-right">জয়</th>
                  <th className="px-4 py-3 text-right">মোট আয়</th>
                  {isAdmin && <th className="px-4 py-3 text-right">অ্যাকশন</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((p, idx) => (
                  <tr key={p.uid} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono-num font-bold">
                      {idx === 0 ? (
                        <span className="text-amber-500 inline-flex items-center gap-1">
                          <Award className="w-4 h-4" /> 1
                        </span>
                      ) : (
                        idx + 1
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{p.ffName}</p>
                      <p className="font-mono-num text-[11px] text-slate-500">
                        {p.ffUid ? `UID: ${p.ffUid}` : 'STB Player'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num">{p.matchesPlayed}</td>
                    <td className="px-4 py-3 text-right font-mono-num text-rose-600 font-semibold">
                      {p.totalKills}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num text-amber-600 font-semibold">
                      {p.totalWins}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num text-emerald-600 font-bold">
                      ৳{p.totalEarnings.toFixed(0)}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            className="p-2 rounded-lg bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-600 cursor-pointer"
                            aria-label="এডিট করুন"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await adminDeleteLeaderboardPlayer(p.uid);
                                showToast('লিডারবোর্ড থেকে সরানো হয়েছে।');
                              } catch (err) {
                                showToast(err instanceof Error ? err.message : 'মুছা যায়নি।', 'error');
                              }
                            }}
                            className="p-2 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                            aria-label="মুছে ফেলুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <form
            onSubmit={handleSaveEntry}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {editingUid ? 'প্লেয়ার তথ্য এডিট করুন' : 'লিডারবোর্ডে নতুন নাম যোগ করুন'}
              </h3>
              <button
                type="button"
                onClick={() => setEditModal(false)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 col-span-2">
                <span className="text-xs font-semibold text-slate-600">প্লেয়ারের নাম (FF IGN)</span>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={ffName}
                  onChange={(e) => setFfName(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm"
                />
              </label>
              <label className="block space-y-1 col-span-2">
                <span className="text-xs font-semibold text-slate-600">Free Fire UID</span>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={20}
                  value={ffUid}
                  onChange={(e) => setFfUid(e.target.value.replace(/[^0-9]/g, ''))}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono-num"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-600">ম্যাচ</span>
                <input
                  type="number"
                  min={0}
                  value={matchesPlayed}
                  onChange={(e) => setMatchesPlayed(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono-num"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-600">মোট কিল</span>
                <input
                  type="number"
                  min={0}
                  value={totalKills}
                  onChange={(e) => setTotalKills(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono-num"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-600">জয় (Booyah)</span>
                <input
                  type="number"
                  min={0}
                  value={totalWins}
                  onChange={(e) => setTotalWins(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono-num"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-600">মোট আয় (৳)</span>
                <input
                  type="number"
                  min={0}
                  value={totalEarnings}
                  onChange={(e) => setTotalEarnings(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono-num"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? 'সেভ হচ্ছে...' : 'সংরক্ষণ করুন'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export function SupportView() {
  const { profile, settings, myTickets, showToast } = useStb();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!subject.trim() || message.trim().length < 4) {
      showToast('বিষয় এবং বিস্তারিত সমস্যা লিখুন।', 'error');
      return;
    }
    setSending(true);
    try {
      await createSupportTicket({
        userId: profile.uid,
        userName: profile.ffName || profile.fullName,
        subject: subject.trim(),
        message: message.trim(),
      });
      setSubject('');
      setMessage('');
      showToast('আপনার সাপোর্ট টিকিট পাঠানো হয়েছে!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'টিকিট পাঠানো যায়নি।', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          হেল্পলাইন ও সাপোর্ট
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          ডিপোজিট, উইথড্র বা ম্যাচ সংক্রান্ত যেকোনো সমস্যায় সরাসরি যোগাযোগ করুন
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-5 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
            <Send className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-500">অফিসিয়াল টেলিগ্রাম</p>
            <a
              href={settings.telegramLink}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-bold text-indigo-500 hover:underline truncate block"
            >
              {settings.telegramLink}
            </a>
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-5 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
            <Headphones className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">হেল্পলাইন নাম্বার</p>
            <p className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
              {settings.supportPhone}
            </p>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-5 space-y-4"
        >
          <h2 className="font-display text-base font-bold">নতুন সাপোর্ট টিকিট খুলুন</h2>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">বিষয়</span>
            <input
              type="text"
              required
              maxLength={100}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="যেমন: বিকাশ ডিপোজিট পেন্ডিং"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">বিস্তারিত বার্তা</span>
            <textarea
              required
              rows={4}
              maxLength={500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="আপনার সমস্যার বিস্তারিত লিখুন..."
              className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={sending}
            className="w-full min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
          >
            {sending ? 'পাঠানো হচ্ছে...' : 'সাপোর্ট মেসেজ পাঠান'}
          </button>
        </form>

        <div className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h2 className="font-display text-base font-bold">আপনার পূর্বের টিকিট</h2>
          {myTickets.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">কোনো সাপোর্ট টিকিট নেই।</p>
          ) : (
            <div className="space-y-3">
              {myTickets.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{t.subject}</p>
                    <span
                      className={`text-xs font-semibold ${
                        t.status === 'resolved' ? 'text-emerald-500' : 'text-amber-500'
                      }`}
                    >
                      {t.status === 'resolved' ? 'সমাধান হয়েছে' : 'অপেক্ষমান'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{t.message}</p>
                  {t.adminReply && (
                    <p className="text-xs text-indigo-500 font-medium pt-1 border-t border-slate-200 dark:border-slate-800">
                      অ্যাডমিন উত্তর: {t.adminReply}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ProfileView() {
  const { profile, showToast } = useStb();
  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [ffName, setFfName] = useState(profile?.ffName || '');
  const [ffUid, setFfUid] = useState(profile?.ffUid || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const cleanedUid = ffUid.replace(/[^0-9]/g, '');
    if (!fullName.trim() || !ffName.trim() || (cleanedUid.length > 0 && cleanedUid.length < 4)) {
      showToast('সঠিক নাম ও FF IGN দিন (UID দিলে অন্তত ৪ সংখ্যা হতে হবে)।', 'error');
      return;
    }
    setSaving(true);
    try {
      await updatePlayerProfile({
        uid: profile.uid,
        fullName: fullName.trim(),
        ffName: ffName.trim(),
        ffUid: cleanedUid,
        phone: phone.trim(),
      });
      showToast('প্রোফাইল সফলভাবে আপডেট হয়েছে!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'আপডেট করা যায়নি।', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600/15 text-indigo-500 flex items-center justify-center shrink-0">
            <User className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
              {profile?.ffName}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{profile?.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(profile?.referralCode || '');
            showToast('রেফারেল কোড কপি হয়েছে!');
          }}
          className="min-h-[40px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#0D1220] text-xs font-mono-num font-bold text-indigo-500 flex items-center gap-1.5 cursor-pointer"
        >
          <span>{profile?.referralCode}</span>
          <Copy className="w-3.5 h-3.5" />
        </button>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4"
      >
        <h2 className="font-display text-base font-bold">তথ্য পরিবর্তন করুন</h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">পূর্ণ নাম</span>
            <input
              type="text"
              required
              maxLength={80}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">মোবাইল নাম্বার</span>
            <input
              type="tel"
              maxLength={20}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Free Fire IGN</span>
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
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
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
        </div>

        <button
          type="submit"
          disabled={saving}
          className="min-h-[46px] px-6 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{saving ? 'সংরক্ষণ হচ্ছে...' : 'তথ্য সংরক্ষণ করুন'}</span>
        </button>
      </form>
    </div>
  );
}
