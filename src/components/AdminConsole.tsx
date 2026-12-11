import React, { useEffect, useState } from 'react';
import {
  Ban,
  Bell,
  Check,
  CheckCircle2,
  CreditCard,
  Database,
  ImagePlus,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Upload,
  Users,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { useStb } from '../context/StbContext';
import { compressMatchImageFile, PRESET_MATCH_IMAGES } from '../lib/imageUtils';
import { datetimeLocalInputToIso, isoToDatetimeLocalInput } from '../lib/locationTime';
import { buildVerificationId, MfsGateway, normalizeTrxId, parseBulkMfsSms } from '../lib/smsParser';
import {
  adminAddPaymentVerifications,
  adminAwardPlayerResult,
  adminCreateNotification,
  adminCreateTournament,
  adminDeleteNotification,
  adminDeletePaymentVerification,
  adminDeleteTournament,
  adminFetchAdminUids,
  adminFetchAllUsers,
  adminFetchPaymentVerifications,
  adminProcessTransaction,
  adminPublishRoomCredentials,
  adminReplySupportTicket,
  adminSaveAppSettings,
  adminSeedInitialData,
  adminSetAdminRole,
  adminUpdateTournamentImage,
  adminUpdateTournamentStatus,
  adminUpdateUserWalletOrBan,
  getTournamentRegistrations,
  getTournamentRoomSecret,
} from '../lib/stbService';
import {
  AppNotification,
  AppSettings,
  GameMap,
  GameMode,
  PaymentVerification,
  SupportTicket,
  Tournament,
  TournamentRegistration,
  TournamentStatus,
  UserAccount,
  WalletTransaction,
} from '../types/stb';

export function AdminConsole() {
  const {
    profile,
    isAdmin,
    activeView,
    setActiveView,
    tournaments,
    allTransactions,
    allTickets,
    notifications,
    settings,
    settingsExists,
    showToast,
  } = useStb();

  if (!isAdmin) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
        <Shield className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="font-display text-lg font-bold">অ্যাডমিন অনুমতি নেই</h2>
        <p className="text-sm text-slate-500">এই সেকশনটি শুধুমাত্র অনুমোদিত অ্যাডমিনদের জন্য।</p>
        <button
          type="button"
          onClick={() => setActiveView('home')}
          className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
        >
          হোমে ফিরে যান
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Sub-navigation strip for quick switching across admin modules */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: 'admin-overview', label: 'ওভারভিউ ও সাপোর্ট' },
          { id: 'admin-tournaments', label: 'টুর্নামেন্ট ম্যানেজার' },
          { id: 'admin-payments', label: 'বিকাশ/নগদ/রকেট পেমেন্ট' },
          { id: 'admin-users', label: 'প্লেয়ার ও রোল' },
          { id: 'admin-settings', label: 'গেটওয়ে সেটিংস' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveView(tab.id as typeof activeView)}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
              activeView === tab.id
                ? 'bg-amber-500 text-slate-950 border-amber-500'
                : 'bg-white dark:bg-[#13192B] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-500/50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeView === 'admin-overview' && (
        <AdminOverview
          adminUid={profile?.uid || ''}
          tournaments={tournaments}
          transactions={allTransactions}
          tickets={allTickets}
          notifications={notifications}
          settingsExists={settingsExists}
          onNavigate={setActiveView}
          showToast={showToast}
        />
      )}
      {activeView === 'admin-tournaments' && (
        <AdminTournaments adminUid={profile?.uid || ''} tournaments={tournaments} showToast={showToast} />
      )}
      {activeView === 'admin-payments' && (
        <AdminPayments
          adminUid={profile?.uid || ''}
          transactions={allTransactions}
          showToast={showToast}
        />
      )}
      {activeView === 'admin-users' && (
        <AdminUsers currentUid={profile?.uid || ''} showToast={showToast} />
      )}
      {activeView === 'admin-settings' && (
        <AdminSettings currentSettings={settings} showToast={showToast} />
      )}
    </div>
  );
}

function AdminOverview({
  adminUid,
  tournaments,
  transactions,
  tickets,
  notifications,
  settingsExists,
  onNavigate,
  showToast,
}: {
  adminUid: string;
  tournaments: Tournament[];
  transactions: WalletTransaction[];
  tickets: SupportTicket[];
  notifications: AppNotification[];
  settingsExists: boolean;
  onNavigate: (v: 'admin-tournaments' | 'admin-payments' | 'admin-settings') => void;
  showToast: (m: string, t?: 'success' | 'error') => void;
}) {
  const [seeding, setSeeding] = useState(false);
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMsg, setNotifMsg] = useState('');
  const [notifCat, setNotifCat] = useState<AppNotification['category']>('system');
  const [sendingNotif, setSendingNotif] = useState(false);

  const pendingDeposits = transactions.filter((t) => t.type === 'deposit' && t.status === 'pending');
  const pendingWithdraws = transactions.filter((t) => t.type === 'withdraw' && t.status === 'pending');
  const totalApprovedDeposit = transactions
    .filter((t) => t.type === 'deposit' && t.status === 'approved')
    .reduce((acc, t) => acc + t.amount, 0);
  const totalApprovedWithdraw = transactions
    .filter((t) => t.type === 'withdraw' && t.status === 'approved')
    .reduce((acc, t) => acc + t.amount, 0);
  const openTickets = tickets.filter((t) => t.status === 'open');

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (notifTitle.trim().length < 2 || notifMsg.trim().length < 2) {
      showToast('নোটিফিকেশনের শিরোনাম ও বার্তা লিখুন।', 'error');
      return;
    }
    setSendingNotif(true);
    try {
      await adminCreateNotification({
        title: notifTitle.trim(),
        message: notifMsg.trim(),
        category: notifCat,
        createdBy: adminUid,
      });
      setNotifTitle('');
      setNotifMsg('');
      showToast('সকল প্লেয়ারকে নোটিফিকেশন পাঠানো হয়েছে!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'নোটিফিকেশন পাঠানো যায়নি।', 'error');
    } finally {
      setSendingNotif(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await adminSeedInitialData(adminUid);
      showToast('প্রাথমিক ৪টি টুর্নামেন্ট ও গেটওয়ে সেটিংস তৈরি হয়েছে!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'সিড করা যায়নি।', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleReplyTicket = async (t: SupportTicket) => {
    const reply = (replyMap[t.id] || '').trim();
    if (!reply) {
      showToast('উত্তর লিখুন।', 'error');
      return;
    }
    try {
      await adminReplySupportTicket({ ticketId: t.id, adminReply: reply, status: 'resolved' });
      showToast('টিকিটের উত্তর দেওয়া হয়েছে!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'উত্তর সেভ করা যায়নি।', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            STORM BREAKERS অ্যাডমিন কনসোল
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            ম্যাচ পরিচালনা, রুম আইডি প্রকাশ, এবং বিকাশ/নগদ/রকেট পেমেন্ট নিয়ন্ত্রণ করুন
          </p>
        </div>

        {(tournaments.length === 0 || !settingsExists) && (
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeed}
            className="min-h-[44px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-2 cursor-pointer"
          >
            <Database className="w-4 h-4" />
            <span>{seeding ? 'তৈরি হচ্ছে...' : 'ডেমো ম্যাচ ও গেটওয়ে সেটআপ করুন'}</span>
          </button>
        )}
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('admin-payments')}
          className="text-left rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-4 hover:border-amber-500/60 transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-500">পেন্ডিং ডিপোজিট</p>
          <p className="font-mono-num text-2xl font-extrabold text-amber-500 mt-1">
            {pendingDeposits.length}
          </p>
          <p className="font-mono-num text-xs text-slate-500 mt-0.5">
            ৳{pendingDeposits.reduce((a, b) => a + b.amount, 0).toFixed(0)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('admin-payments')}
          className="text-left rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-4 hover:border-rose-500/60 transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-500">পেন্ডিং উইথড্র</p>
          <p className="font-mono-num text-2xl font-extrabold text-rose-500 mt-1">
            {pendingWithdraws.length}
          </p>
          <p className="font-mono-num text-xs text-slate-500 mt-0.5">
            ৳{pendingWithdraws.reduce((a, b) => a + b.amount, 0).toFixed(0)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('admin-tournaments')}
          className="text-left rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-4 hover:border-indigo-500/60 transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-500">মোট টুর্নামেন্ট</p>
          <p className="font-mono-num text-2xl font-extrabold text-indigo-500 mt-1">
            {tournaments.length}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {tournaments.filter((t) => t.status === 'upcoming' || t.status === 'live').length} টি অ্যাক্টিভ
          </p>
        </button>

        <div className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500">মোট অনুমোদিত ডিপোজিট / উইথড্র</p>
          <p className="font-mono-num text-lg font-extrabold text-emerald-500 mt-1">
            +৳{totalApprovedDeposit.toFixed(0)}
          </p>
          <p className="font-mono-num text-xs text-slate-500 mt-0.5">
            -৳{totalApprovedWithdraw.toFixed(0)} পেআউট
          </p>
        </div>
      </div>

      {/* Broadcast Notifications Center */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-indigo-600" />
              <span>লাইভ নোটিফিকেশন পাঠান (সব প্লেয়ারের জন্য)</span>
            </h2>
            <p className="text-xs text-slate-500">
              এখানে পাঠানো মেসেজ প্লেয়ারদের টপ ব্যানার, নোটিফিকেশন বেল ও ফোনে পুশ হবে
            </p>
          </div>
        </div>

        <form onSubmit={handleSendNotification} className="grid sm:grid-cols-12 gap-3">
          <input
            type="text"
            required
            maxLength={100}
            value={notifTitle}
            onChange={(e) => setNotifTitle(e.target.value)}
            placeholder="নোটিফিকেশন শিরোনাম (যেমন: রাত ৯টার ম্যাচ রুম আপডেট)"
            className="sm:col-span-4 min-h-[42px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm"
          />
          <select
            value={notifCat}
            onChange={(e) => setNotifCat(e.target.value as AppNotification['category'])}
            className="sm:col-span-2 min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold"
          >
            <option value="system">সাধারণ ঘোষণা</option>
            <option value="match">টুর্নামেন্ট</option>
            <option value="room">রুম আপডেট</option>
            <option value="payment">পেমেন্ট</option>
          </select>
          <input
            type="text"
            required
            maxLength={300}
            value={notifMsg}
            onChange={(e) => setNotifMsg(e.target.value)}
            placeholder="বিস্তারিত বার্তা লিখুন..."
            className="sm:col-span-4 min-h-[42px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm"
          />
          <button
            type="submit"
            disabled={sendingNotif}
            className="sm:col-span-2 min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{sendingNotif ? 'পাঠাচ্ছে...' : 'পাঠান'}</span>
          </button>
        </form>

        {notifications.length > 0 && (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-48 overflow-y-auto">
            {notifications.slice(0, 8).map((n) => (
              <div key={n.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 truncate">{n.title}</p>
                  <p className="text-slate-500 truncate">{n.message}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await adminDeleteNotification(n.id);
                    showToast('নোটিফিকেশন মুছে ফেলা হয়েছে।');
                  }}
                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 shrink-0 cursor-pointer"
                  aria-label="মুছুন"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Support Tickets Queue */}
      <div className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold">
            সাপোর্ট টিকিট ({openTickets.length} টি খোলা)
          </h2>
        </div>

        {tickets.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 text-center">কোনো সাপোর্ট টিকিট আসেনি।</p>
        ) : (
          <div className="space-y-3">
            {tickets.slice(0, 12).map((t) => (
              <div
                key={t.id}
                className="rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {t.subject} <span className="text-xs font-normal text-slate-500">· {t.userName}</span>
                  </p>
                  <span
                    className={`text-xs font-semibold ${
                      t.status === 'resolved' ? 'text-emerald-500' : 'text-amber-500'
                    }`}
                  >
                    {t.status === 'resolved' ? 'সমাধান হয়েছে' : 'অপেক্ষমান'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{t.message}</p>
                {t.adminReply ? (
                  <p className="text-xs text-indigo-500 font-medium">উত্তর: {t.adminReply}</p>
                ) : (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      maxLength={500}
                      value={replyMap[t.id] || ''}
                      onChange={(e) => setReplyMap((prev) => ({ ...prev, [t.id]: e.target.value }))}
                      placeholder="প্লেয়ারকে উত্তর লিখুন..."
                      className="flex-1 min-h-[38px] px-3 rounded-lg bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-700 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleReplyTicket(t)}
                      className="min-h-[38px] px-3.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      রিপ্লাই
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AdminTournaments({
  adminUid,
  tournaments,
  showToast,
}: {
  adminUid: string;
  tournaments: Tournament[];
  showToast: (m: string, t?: 'success' | 'error') => void;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [gameMode, setGameMode] = useState<GameMode>('BR Solo');
  const [map, setMap] = useState<GameMap>('Bermuda');
  const [entryFee, setEntryFee] = useState('20');
  const [perKillPrize, setPerKillPrize] = useState('10');
  const [prizePool, setPrizePool] = useState('800');
  const [maxSlots, setMaxSlots] = useState('48');
  const [matchTime, setMatchTime] = useState('আজ রাত ০৯:০০ মিনিট');
  const [scheduledLocal, setScheduledLocal] = useState(() => isoToDatetimeLocalInput());
  const [rules, setRules] = useState('হ্যাক বা টিম-আপ নিষিদ্ধ। ১০ মিনিট আগে রুম আইডি দেওয়া হবে।');
  const [imageUrl, setImageUrl] = useState(PRESET_MATCH_IMAGES[0].url);
  const [creating, setCreating] = useState(false);

  // Edit image modal
  const [imageTarget, setImageTarget] = useState<Tournament | null>(null);
  const [editImageUrl, setEditImageUrl] = useState('');
  const [savingImage, setSavingImage] = useState(false);

  // Room modal
  const [roomTarget, setRoomTarget] = useState<Tournament | null>(null);
  const [roomId, setRoomId] = useState('');
  const [roomPass, setRoomPass] = useState('');
  const [roomNote, setRoomNote] = useState('');
  const [setLiveOnSave, setSetLiveOnSave] = useState(true);
  const [savingRoom, setSavingRoom] = useState(false);

  // Prize & result distribution modal
  const [awardTarget, setAwardTarget] = useState<Tournament | null>(null);
  const [awardRegs, setAwardRegs] = useState<TournamentRegistration[]>([]);
  const [loadingRegs, setLoadingRegs] = useState(false);
  const [winnerNameInput, setWinnerNameInput] = useState('');
  const [awardInputs, setAwardInputs] = useState<
    Record<string, { kills: string; placement: string; prizeWon: string }>
  >({});

  const handleFileUpload = async (file: File | undefined, onDone: (url: string) => void) => {
    if (!file) return;
    try {
      const compressed = await compressMatchImageFile(file);
      onDone(compressed);
      showToast('ছবি লোড হয়েছে!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি।', 'error');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    try {
      const scheduledIso = datetimeLocalInputToIso(scheduledLocal);
      await adminCreateTournament({
        title: title.trim(),
        gameMode,
        map,
        entryFee: Number(entryFee) || 0,
        perKillPrize: Number(perKillPrize) || 0,
        prizePool: Number(prizePool) || 0,
        maxSlots: Math.max(2, Math.min(100, Number(maxSlots) || 48)),
        matchTime: matchTime.trim(),
        scheduledAt: scheduledIso,
        rules: rules.trim(),
        imageUrl: imageUrl.trim(),
        createdBy: adminUid,
      });
      setTitle('');
      setImageUrl(PRESET_MATCH_IMAGES[0].url);
      setScheduledLocal(isoToDatetimeLocalInput());
      setShowCreate(false);
      showToast('নতুন টুর্নামেন্ট তৈরি হয়েছে!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'টুর্নামেন্ট তৈরি করা যায়নি।', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEditedImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageTarget) return;
    setSavingImage(true);
    try {
      await adminUpdateTournamentImage(imageTarget.id, editImageUrl.trim());
      setImageTarget(null);
      showToast('ম্যাচের ছবি আপডেট হয়েছে!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ছবি আপডেট ব্যর্থ হয়েছে।', 'error');
    } finally {
      setSavingImage(false);
    }
  };

  const openRoomModal = async (t: Tournament) => {
    setRoomTarget(t);
    setRoomId('');
    setRoomPass('');
    setRoomNote('');
    try {
      const existing = await getTournamentRoomSecret(t.id);
      if (existing) {
        setRoomId(existing.roomId);
        setRoomPass(existing.roomPass);
        setRoomNote(existing.note);
      }
    } catch {
      // no secret yet
    }
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomTarget) return;
    setSavingRoom(true);
    try {
      await adminPublishRoomCredentials({
        tournamentId: roomTarget.id,
        roomId: roomId.trim(),
        roomPass: roomPass.trim(),
        note: roomNote.trim(),
        setLive: setLiveOnSave,
      });
      setRoomTarget(null);
      showToast('রুম আইডি ও পাসওয়ার্ড আপডেট হয়েছে!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'রুম সেভ করা যায়নি।', 'error');
    } finally {
      setSavingRoom(false);
    }
  };

  const openAwardModal = async (t: Tournament) => {
    setAwardTarget(t);
    setWinnerNameInput(t.winnerName || '');
    setLoadingRegs(true);
    try {
      const regs = await getTournamentRegistrations(t.id);
      setAwardRegs(regs);
      const mapInputs: Record<string, { kills: string; placement: string; prizeWon: string }> = {};
      regs.forEach((r) => {
        mapInputs[r.userId] = {
          kills: String(r.kills),
          placement: String(r.placement || ''),
          prizeWon: String(r.prizeWon),
        };
      });
      setAwardInputs(mapInputs);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'প্লেয়ার তালিকা আনা যায়নি।', 'error');
    } finally {
      setLoadingRegs(false);
    }
  };

  const handleAwardSingle = async (reg: TournamentRegistration) => {
    if (!awardTarget) return;
    const vals = awardInputs[reg.userId] || { kills: '0', placement: '0', prizeWon: '0' };
    try {
      await adminAwardPlayerResult({
        tournamentId: awardTarget.id,
        registration: reg,
        kills: Math.max(0, Number(vals.kills) || 0),
        placement: Math.max(0, Number(vals.placement) || 0),
        prizeWon: Math.max(0, Number(vals.prizeWon) || 0),
      });
      showToast(`${reg.ffName}-কে প্রাইজ ও কিল আপডেট করা হয়েছে!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'আপডেট ব্যর্থ হয়েছে।', 'error');
    }
  };

  const handleCompleteTournament = async () => {
    if (!awardTarget) return;
    try {
      await adminUpdateTournamentStatus({
        tournamentId: awardTarget.id,
        status: 'completed',
        winnerName: winnerNameInput.trim(),
      });
      setAwardTarget(null);
      showToast('ম্যাচটি সম্পন্ন হিসেবে চিহ্নিত করা হয়েছে!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'স্ট্যাটাস আপডেট ব্যর্থ হয়েছে।', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">টুর্নামেন্ট ম্যানেজার</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            নতুন ম্যাচ তৈরি করুন, রুম আইডি দিন এবং কিল ও পুরস্কার বিতরণ করুন
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((s) => !s)}
          className="min-h-[44px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{showCreate ? 'ফর্ম বন্ধ করুন' : 'নতুন টুর্নামেন্ট তৈরি'}</span>
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4"
        >
          <h2 className="font-display text-base font-bold">নতুন ম্যাচের তথ্য দিন</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block space-y-1 sm:col-span-2 lg:col-span-1">
              <span className="text-xs font-semibold text-slate-500">ম্যাচের শিরোনাম</span>
              <input
                type="text"
                required
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="যেমন: STB Night Bermuda Solo #105"
                className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-500">গেম মোড</span>
              <select
                value={gameMode}
                onChange={(e) => setGameMode(e.target.value as GameMode)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-sm"
              >
                <option value="BR Solo">BR Solo</option>
                <option value="BR Duo">BR Duo</option>
                <option value="BR Squad">BR Squad</option>
                <option value="Clash Squad">Clash Squad</option>
                <option value="Lone Wolf">Lone Wolf</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-500">ম্যাপ</span>
              <select
                value={map}
                onChange={(e) => setMap(e.target.value as GameMap)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-sm"
              >
                <option value="Bermuda">Bermuda</option>
                <option value="Purgatory">Purgatory</option>
                <option value="Kalahari">Kalahari</option>
                <option value="Alpine">Alpine</option>
                <option value="Nextera">Nextera</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-500">এন্ট্রি ফি (৳)</span>
              <input
                type="number"
                min={0}
                value={entryFee}
                onChange={(e) => setEntryFee(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-500">প্রতি কিল পুরস্কার (৳)</span>
              <input
                type="number"
                min={0}
                value={perKillPrize}
                onChange={(e) => setPerKillPrize(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-500">মোট প্রাইজ পুল (৳)</span>
              <input
                type="number"
                min={0}
                value={prizePool}
                onChange={(e) => setPrizePool(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-500">ম্যাক্স স্লট (২-১০০)</span>
              <input
                type="number"
                min={2}
                max={100}
                value={maxSlots}
                onChange={(e) => setMaxSlots(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-500">ম্যাচের শিরোনাম লেবেল (সময়)</span>
              <input
                type="text"
                required
                maxLength={60}
                value={matchTime}
                onChange={(e) => setMatchTime(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-indigo-600">অটো-লোকেশন শিডিউল সময়</span>
              <input
                type="datetime-local"
                required
                value={scheduledLocal}
                onChange={(e) => setScheduledLocal(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono-num"
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-500">ম্যাচের নিয়মাবলি</span>
            <textarea
              rows={2}
              maxLength={1000}
              value={rules}
              onChange={(e) => setRules(e.target.value)}
              className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm"
            />
          </label>

          {/* Match Banner Image Picker */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">ম্যাচের ছবি (Cover Photo)</span>
              <label className="min-h-[36px] px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>গ্যালারি থেকে আপলোড</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e.target.files?.[0], setImageUrl)}
                />
              </label>
            </div>

            <div className="grid sm:grid-cols-4 gap-3 items-center">
              {PRESET_MATCH_IMAGES.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => setImageUrl(preset.url)}
                  className={`rounded-xl overflow-hidden border text-left transition-all cursor-pointer ${
                    imageUrl === preset.url ? 'border-indigo-600 ring-2 ring-indigo-500/30' : 'border-slate-200'
                  }`}
                >
                  <img
                    src={preset.url}
                    alt={preset.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-16 object-cover"
                  />
                  <p className="px-2 py-1 text-[11px] font-semibold text-slate-700 truncate">{preset.label}</p>
                </button>
              ))}
              {imageUrl && (
                <div className="rounded-xl overflow-hidden border border-slate-200">
                  <img
                    src={imageUrl}
                    alt="প্রিভিউ"
                    referrerPolicy="no-referrer"
                    className="w-full h-16 object-cover"
                  />
                  <p className="px-2 py-1 text-[11px] font-semibold text-emerald-600 truncate">নির্বাচিত প্রিভিউ</p>
                </div>
              )}
            </div>

            <input
              type="text"
              maxLength={150000}
              value={imageUrl.startsWith('data:') ? '' : imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="অথবা সরাসরি ছবির লিংক পেস্ট করুন (https://...)"
              className="w-full min-h-[38px] px-3 rounded-lg bg-white border border-slate-200 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={creating}
            className="min-h-[44px] px-6 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
          >
            {creating ? 'তৈরি হচ্ছে...' : 'টুর্নামেন্ট পাবলিশ করুন'}
          </button>
        </form>
      )}

      {/* Tournaments List */}
      <div className="space-y-3">
        {tournaments.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
            <Swords className="w-8 h-8 mx-auto mb-2 text-slate-400" />
            কোনো টুর্নামেন্ট নেই। উপরে ক্লিক করে নতুন ম্যাচ তৈরি করুন।
          </div>
        ) : (
          tournaments.map((t) => (
            <div
              key={t.id}
              className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <p className="text-xs text-slate-500">
                  {t.gameMode} · {t.map} · {t.matchTime} ·{' '}
                  <span className="font-mono-num text-indigo-500 font-semibold">
                    {t.joinedSlots}/{t.maxSlots} স্লট
                  </span>
                </p>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                  {t.title}
                </h3>
                <p className="font-mono-num text-xs text-slate-500">
                  এন্ট্রি: ৳{t.entryFee} · কিল: ৳{t.perKillPrize} · প্রাইজ: ৳{t.prizePool} · স্ট্যাটাস:{' '}
                  <strong className="text-amber-500">{t.status}</strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setImageTarget(t);
                    setEditImageUrl(t.imageUrl || PRESET_MATCH_IMAGES[0].url);
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>ছবি</span>
                </button>

                <button
                  type="button"
                  onClick={() => openRoomModal(t)}
                  className="min-h-[38px] px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{t.hasRoomCredentials ? 'রুম আপডেট' : 'রুম আইডি দিন'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => openAwardModal(t)}
                  className="min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>ফলাফল ও প্রাইজ</span>
                </button>

                <select
                  value={t.status}
                  onChange={async (e) => {
                    try {
                      await adminUpdateTournamentStatus({
                        tournamentId: t.id,
                        status: e.target.value as TournamentStatus,
                      });
                      showToast('স্ট্যাটাস আপডেট হয়েছে!');
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'ব্যর্থ হয়েছে।', 'error');
                    }
                  }}
                  className="min-h-[38px] px-2.5 rounded-xl bg-slate-100 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="live">Live</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>

                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await adminDeleteTournament(t.id);
                      showToast('টুর্নামেন্ট মুছে ফেলা হয়েছে।');
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'মুছা যায়নি।', 'error');
                    }
                  }}
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center hover:bg-rose-500/20 cursor-pointer"
                  aria-label="মুছে ফেলুন"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Edit Match Image Modal */}
      {imageTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <form
            onSubmit={handleSaveEditedImage}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">ম্যাচের ছবি পরিবর্তন</h3>
              <button
                type="button"
                onClick={() => setImageTarget(null)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500">{imageTarget.title}</p>

            {editImageUrl && (
              <img
                src={editImageUrl}
                alt="প্রিভিউ"
                referrerPolicy="no-referrer"
                className="w-full h-36 object-cover rounded-xl border border-slate-200"
              />
            )}

            <div className="flex flex-wrap gap-2">
              <label className="min-h-[38px] px-3.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>নতুন ছবি আপলোড</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e.target.files?.[0], setEditImageUrl)}
                />
              </label>
              {PRESET_MATCH_IMAGES.map((p) => (
                <button
                  key={p.url}
                  type="button"
                  onClick={() => setEditImageUrl(p.url)}
                  className="min-h-[38px] px-3 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              maxLength={150000}
              value={editImageUrl.startsWith('data:') ? '' : editImageUrl}
              onChange={(e) => setEditImageUrl(e.target.value)}
              placeholder="অথবা ছবির URL দিন (https://...)"
              className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />

            <button
              type="submit"
              disabled={savingImage}
              className="w-full min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
            >
              {savingImage ? 'সংরক্ষণ হচ্ছে...' : 'ছবি সেভ করুন'}
            </button>
          </form>
        </div>
      )}

      {/* Room Credentials Modal */}
      {roomTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <form
            onSubmit={handleSaveRoom}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">রুম আইডি ও পাসওয়ার্ড সেট করুন</h3>
              <button
                type="button"
                onClick={() => setRoomTarget(null)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500">{roomTarget.title}</p>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-500">Custom Room ID</span>
              <input
                type="text"
                required
                maxLength={40}
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                placeholder="যেমন: 48291045"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 font-mono-num text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-500">Room Password</span>
              <input
                type="text"
                required
                maxLength={40}
                value={roomPass}
                onChange={(e) => setRoomPass(e.target.value)}
                placeholder="যেমন: 7788"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 font-mono-num text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-500">নির্দেশনা (ঐচ্ছিক)</span>
              <input
                type="text"
                maxLength={200}
                value={roomNote}
                onChange={(e) => setRoomNote(e.target.value)}
                placeholder="যেমন: ৫ মিনিটের মধ্যে সবাই রুমে আসুন"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-sm"
              />
            </label>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={setLiveOnSave}
                onChange={(e) => setSetLiveOnSave(e.target.checked)}
                className="w-4 h-4 rounded accent-indigo-600"
              />
              <span>সেভ করার সাথে সাথেই ম্যাচ স্ট্যাটাস LIVE করুন</span>
            </label>
            <button
              type="submit"
              disabled={savingRoom}
              className="w-full min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
            >
              {savingRoom ? 'সংরক্ষণ হচ্ছে...' : 'রুম তথ্য পাবলিশ করুন'}
            </button>
          </form>
        </div>
      )}

      {/* Award Results & Prizes Modal */}
      {awardTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">ফলাফল ও প্রাইজ ডিস্ট্রিবিউশন</h3>
                <p className="text-xs text-slate-500">
                  {awardTarget.title} · প্রতি কিল: ৳{awardTarget.perKillPrize}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAwardTarget(null)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                maxLength={80}
                value={winnerNameInput}
                onChange={(e) => setWinnerNameInput(e.target.value)}
                placeholder="ম্যাচ চ্যাম্পিয়ন / বয়্যাহ প্লেয়ারের নাম..."
                className="flex-1 min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-sm"
              />
              <button
                type="button"
                onClick={handleCompleteTournament}
                className="min-h-[40px] px-4 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer"
              >
                ম্যাচ সম্পন্ন ঘোষণা করুন
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
              {loadingRegs ? (
                <p className="py-6 text-center text-sm text-slate-500">লোড হচ্ছে...</p>
              ) : awardRegs.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">কোনো প্লেয়ার জয়েন করেনি।</p>
              ) : (
                awardRegs.map((reg) => {
                  const vals = awardInputs[reg.userId] || { kills: '0', placement: '0', prizeWon: '0' };
                  return (
                    <div key={reg.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-[140px]">
                        <p className="text-sm font-bold">
                          #{reg.slotNumber} · {reg.ffName}
                        </p>
                        <p className="font-mono-num text-[11px] text-slate-500">UID: {reg.ffUid}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="text-[11px] text-slate-500">
                          কিল
                          <input
                            type="number"
                            min={0}
                            value={vals.kills}
                            onChange={(e) => {
                              const k = e.target.value;
                              const autoPrize = Number(k) * awardTarget.perKillPrize;
                              setAwardInputs((prev) => ({
                                ...prev,
                                [reg.userId]: {
                                  ...vals,
                                  kills: k,
                                  prizeWon: String(autoPrize),
                                },
                              }));
                            }}
                            className="ml-1 w-16 min-h-[34px] px-2 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 font-mono-num text-xs"
                          />
                        </label>
                        <label className="text-[11px] text-slate-500">
                          পজিশন
                          <input
                            type="number"
                            min={0}
                            value={vals.placement}
                            onChange={(e) =>
                              setAwardInputs((prev) => ({
                                ...prev,
                                [reg.userId]: { ...vals, placement: e.target.value },
                              }))
                            }
                            className="ml-1 w-16 min-h-[34px] px-2 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 font-mono-num text-xs"
                          />
                        </label>
                        <label className="text-[11px] text-slate-500">
                          প্রাইজ (৳)
                          <input
                            type="number"
                            min={0}
                            value={vals.prizeWon}
                            onChange={(e) =>
                              setAwardInputs((prev) => ({
                                ...prev,
                                [reg.userId]: { ...vals, prizeWon: e.target.value },
                              }))
                            }
                            className="ml-1 w-20 min-h-[34px] px-2 rounded-lg bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 font-mono-num text-xs"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => handleAwardSingle(reg)}
                          className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                        >
                          প্রাইজ দিন
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AdminPayments({
  adminUid,
  transactions,
  showToast,
}: {
  adminUid: string;
  transactions: WalletTransaction[];
  showToast: (m: string, t?: 'success' | 'error') => void;
}) {
  const [filter, setFilter] = useState<'pending' | 'deposit' | 'withdraw' | 'all'>('pending');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});

  // Auto Add Money SMS Sync state
  const [smsText, setSmsText] = useState('');
  const [fallbackGw, setFallbackGw] = useState<MfsGateway>('bkash');
  const [quickGw, setQuickGw] = useState<MfsGateway>('bkash');
  const [quickTrx, setQuickTrx] = useState('');
  const [quickAmount, setQuickAmount] = useState('');
  const [quickSender, setQuickSender] = useState('');
  const [syncingSms, setSyncingSms] = useState(false);
  const [verifications, setVerifications] = useState<PaymentVerification[]>([]);
  const [loadingVerifs, setLoadingVerifs] = useState(true);

  const loadVerifications = async () => {
    setLoadingVerifs(true);
    try {
      const list = await adminFetchPaymentVerifications();
      setVerifications(list);
    } catch {
      // Ignore quietly if empty
    } finally {
      setLoadingVerifs(false);
    }
  };

  useEffect(() => {
    void loadVerifications();
  }, []);

  const parsedEntries = parseBulkMfsSms(smsText, fallbackGw);

  const handleSmsSync = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedEntries.length === 0) {
      showToast('SMS থেকে কোনো সঠিক TrxID ও টাকার পরিমাণ পাওয়া যায়নি।', 'error');
      return;
    }
    setSyncingSms(true);
    try {
      const res = await adminAddPaymentVerifications({
        entries: parsedEntries,
        adminUid,
        pendingTransactions: transactions,
      });
      setSmsText('');
      showToast(
        `${res.added}টি পেমেন্ট সিঙ্ক হয়েছে, ${res.autoMatched}টি অপেক্ষমান ডিপোজিট অটো-অ্যাপ্রুভ হয়েছে!`
      );
      void loadVerifications();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'SMS সিঙ্ক ব্যর্থ হয়েছে।', 'error');
    } finally {
      setSyncingSms(false);
    }
  };

  const handleQuickAddVerif = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTrx = normalizeTrxId(quickTrx);
    const amt = Number(quickAmount);
    if (cleanTrx.length < 4 || !Number.isFinite(amt) || amt <= 0) {
      showToast('সঠিক TrxID ও টাকার পরিমাণ লিখুন।', 'error');
      return;
    }
    setSyncingSms(true);
    try {
      const res = await adminAddPaymentVerifications({
        entries: [
          {
            gateway: quickGw,
            trxId: cleanTrx,
            amount: Math.round(amt * 100) / 100,
            senderNumber: quickSender.trim(),
            rawSms: `Manual Admin Sync (${quickGw.toUpperCase()} ${cleanTrx})`,
            verifId: buildVerificationId(quickGw, cleanTrx),
          },
        ],
        adminUid,
        pendingTransactions: transactions,
      });
      setQuickTrx('');
      setQuickAmount('');
      setQuickSender('');
      showToast(
        res.autoMatched > 0
          ? 'TrxID যুক্ত হয়েছে ও ম্যাচিং ডিপোজিট অটো-অ্যাপ্রুভ হয়েছে!'
          : res.added > 0
          ? 'ভেরিফাইড TrxID পুলে যুক্ত হয়েছে!'
          : 'এই TrxID ইতিমধ্যেই পুলে আছে।'
      );
      void loadVerifications();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'যুক্ত করা যায়নি।', 'error');
    } finally {
      setSyncingSms(false);
    }
  };

  const list = transactions.filter((t) => {
    if (filter === 'pending') return t.status === 'pending' && (t.type === 'deposit' || t.type === 'withdraw');
    if (filter === 'deposit') return t.type === 'deposit';
    if (filter === 'withdraw') return t.type === 'withdraw';
    return t.type === 'deposit' || t.type === 'withdraw';
  });

  const handleDecision = async (tx: WalletTransaction, decision: 'approved' | 'rejected') => {
    setProcessingId(tx.id);
    try {
      await adminProcessTransaction({
        transaction: tx,
        decision,
        adminNote: noteMap[tx.id] || (decision === 'approved' ? 'Verified' : 'Invalid details'),
      });
      showToast(
        decision === 'approved'
          ? `${tx.type === 'deposit' ? 'ডিপোজিট' : 'উইথড্র'} অনুমোদিত হয়েছে!`
          : 'অনুরোধটি বাতিল করা হয়েছে।'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'প্রসেস করা যায়নি।', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* AUTO ADD MONEY ADMIN ENGINE */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <Zap className="w-5 h-5 text-indigo-600" />
              <span>অটো অ্যাড মানি (SMS পার্সার ও ইনস্ট্যান্ট ভেরিফাই পুল)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              বিকাশ/নগদ/রকেট SMS পেস্ট করলে TrxID ও টাকা স্বয়ংক্রিয়ভাবে সিঙ্ক হবে এবং ইউজাররা তাৎক্ষণিক অটো-ক্লেইম করতে পারবে
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadVerifications()}
            className="min-h-[36px] px-3 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingVerifs ? 'animate-spin' : ''}`} />
            <span>রিফ্রেশ</span>
          </button>
        </div>

        <div className="grid lg:grid-cols-2 gap-5">
          {/* Bulk / Single SMS Paste */}
          <form onSubmit={handleSmsSync} className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                <span>বাল্ক বা সিঙ্গেল SMS পেস্ট করুন</span>
              </span>
              <select
                value={fallbackGw}
                onChange={(e) => setFallbackGw(e.target.value as MfsGateway)}
                className="min-h-[32px] px-2.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold"
              >
                <option value="bkash">ডিফল্ট: bKash</option>
                <option value="nagad">ডিফল্ট: Nagad</option>
                <option value="rocket">ডিফল্ট: Rocket</option>
              </select>
            </div>

            <textarea
              rows={4}
              value={smsText}
              onChange={(e) => setSmsText(e.target.value)}
              placeholder="উদাহরণ: You have received Tk 100.00 from 01712345678. Fee Tk 0.00. Balance Tk 500.00. TrxID BJK89X2M4P"
              className="w-full p-3 rounded-xl bg-white border border-slate-200 text-xs font-mono-num"
            />

            {parsedEntries.length > 0 && (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 space-y-1">
                <p className="font-bold">✓ {parsedEntries.length}টি পেমেন্ট শনাক্ত হয়েছে:</p>
                {parsedEntries.slice(0, 3).map((p) => (
                  <p key={p.verifId} className="font-mono-num text-[11px]">
                    • {p.gateway.toUpperCase()} · ৳{p.amount} · TrxID: {p.trxId}{' '}
                    {p.senderNumber ? `(${p.senderNumber})` : ''}
                  </p>
                ))}
              </div>
            )}

            <button
              type="submit"
              disabled={syncingSms || parsedEntries.length === 0}
              className="w-full min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {syncingSms ? 'সিঙ্ক হচ্ছে...' : 'SMS সিঙ্ক ও অটো-ম্যাচ করুন'}
            </button>
          </form>

          {/* Quick Single TrxID Add */}
          <form onSubmit={handleQuickAddVerif} className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <span className="text-xs font-bold text-slate-800 block">
              দ্রুত ম্যানুয়াল TrxID যোগ করুন
            </span>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-500">গেটওয়ে</span>
                <select
                  value={quickGw}
                  onChange={(e) => setQuickGw(e.target.value as MfsGateway)}
                  className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-slate-200 text-xs font-semibold"
                >
                  <option value="bkash">bKash</option>
                  <option value="nagad">Nagad</option>
                  <option value="rocket">Rocket</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-500">টাকার পরিমাণ (৳)</span>
                <input
                  type="number"
                  min={1}
                  required
                  value={quickAmount}
                  onChange={(e) => setQuickAmount(e.target.value)}
                  placeholder="100"
                  className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-slate-200 text-xs font-mono-num"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-500">TrxID / TxnID</span>
                <input
                  type="text"
                  required
                  value={quickTrx}
                  onChange={(e) => setQuickTrx(e.target.value)}
                  placeholder="BJK89X2M4P"
                  className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-slate-200 text-xs font-mono-num uppercase"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-500">সেন্ডার নাম্বার (ঐচ্ছিক)</span>
                <input
                  type="tel"
                  value={quickSender}
                  onChange={(e) => setQuickSender(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-slate-200 text-xs font-mono-num"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={syncingSms}
              className="w-full min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              ভেরিফাইড পুলে যোগ করুন
            </button>
          </form>
        </div>

        {/* Recent Synced Verification Pool */}
        {verifications.length > 0 && (
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">
                সাম্প্রতিক অটো-ভেরিফাই পুল ({verifications.length})
              </span>
              <span className="text-[11px] text-slate-500">
                অব্যবহৃত: {verifications.filter((v) => v.status === 'unclaimed').length} · ক্লেইমড:{' '}
                {verifications.filter((v) => v.status === 'claimed').length}
              </span>
            </div>
            <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
              {verifications.map((v) => (
                <div key={v.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-bold uppercase text-indigo-600">{v.gateway}</span>
                    <span className="font-mono-num font-bold text-slate-900">৳{v.amount}</span>
                    <span className="font-mono-num text-slate-600">TrxID: {v.trxId}</span>
                    {v.senderNumber && (
                      <span className="font-mono-num text-slate-500 hidden sm:inline">({v.senderNumber})</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-semibold ${
                        v.status === 'claimed' ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      {v.status === 'claimed' ? 'ক্লেইমড ✓' : 'অব্যবহৃত'}
                    </span>
                    {v.status === 'unclaimed' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminDeletePaymentVerification(v.id);
                          showToast('রেকর্ড মুছে ফেলা হয়েছে।');
                          void loadVerifications();
                        }}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                        aria-label="মুছুন"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* MANUAL DEPOSIT & WITHDRAW APPROVAL LIST */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">বিকাশ, নগদ ও রকেট পেমেন্ট অ্যাপ্রুভাল</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            ডিপোজিট অনুমোদন করলে প্লেয়ারের মেইন ব্যালেন্সে টাকা স্বয়ংক্রিয়ভাবে যোগ হবে
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-white border border-slate-200">
          {[
            { id: 'pending', label: 'অপেক্ষমান' },
            { id: 'deposit', label: 'সব ডিপোজিট' },
            { id: 'withdraw', label: 'সব উইথড্র' },
            { id: 'all', label: 'সকল' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id as typeof filter)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                filter === f.id ? 'bg-indigo-600 text-white' : 'text-slate-600'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {list.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
            <CreditCard className="w-8 h-8 mx-auto mb-2 text-slate-400" />
            এই তালিকায় কোনো পেমেন্ট অনুরোধ নেই।
          </div>
        ) : (
          list.map((tx) => (
            <div
              key={tx.id}
              className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">
                  {tx.type === 'deposit' ? 'ডিপোজিট' : 'উইথড্র'} · {tx.gateway}
                </p>
                <p className="text-base font-bold text-slate-900">
                  {tx.userName} — <span className="font-mono-num text-emerald-600">৳{tx.amount}</span>
                  {tx.type === 'withdraw' && (
                    <span className="text-xs font-normal text-slate-500 font-mono-num">
                      {' '}
                      (প্রদেয়: ৳{tx.netAmount})
                    </span>
                  )}
                </p>
                <p className="font-mono-num text-xs text-slate-500">
                  নাম্বার: {tx.senderOrAccountNumber} {tx.trxId ? `· TrxID: ${tx.trxId}` : ''}
                </p>
              </div>

              {tx.status === 'pending' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    maxLength={120}
                    value={noteMap[tx.id] || ''}
                    onChange={(e) => setNoteMap((p) => ({ ...p, [tx.id]: e.target.value }))}
                    placeholder="নোট (ঐচ্ছিক)"
                    className="min-h-[38px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                  />
                  <button
                    type="button"
                    disabled={processingId === tx.id}
                    onClick={() => handleDecision(tx, 'approved')}
                    className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" /> অনুমোদন
                  </button>
                  <button
                    type="button"
                    disabled={processingId === tx.id}
                    onClick={() => handleDecision(tx, 'rejected')}
                    className="min-h-[38px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" /> বাতিল
                  </button>
                </div>
              ) : (
                <div className="text-right">
                  <span
                    className={`text-xs font-bold ${
                      tx.status === 'approved' ? 'text-emerald-600' : 'text-rose-500'
                    }`}
                  >
                    {tx.type === 'deposit' && tx.status === 'approved' && !tx.adminNote && tx.referenceId
                      ? 'অটো-ভেরিফাইড'
                      : tx.status === 'approved'
                      ? 'অনুমোদিত'
                      : 'বাতিল'}
                  </span>
                  {tx.adminNote && <p className="text-xs text-slate-500">{tx.adminNote}</p>}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function AdminUsers({
  currentUid,
  showToast,
}: {
  currentUid: string;
  showToast: (m: string, t?: 'success' | 'error') => void;
}) {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [adminUids, setAdminUids] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [editUser, setEditUser] = useState<UserAccount | null>(null);
  const [balInput, setBalInput] = useState('0');
  const [winInput, setWinInput] = useState('0');
  const [bannedInput, setBannedInput] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [uList, aList] = await Promise.all([adminFetchAllUsers(), adminFetchAdminUids()]);
      setUsers(uList);
      setAdminUids(aList);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ইউজার লোড ব্যর্থ হয়েছে।', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      u.ffName.toLowerCase().includes(q) ||
      u.fullName.toLowerCase().includes(q) ||
      u.ffUid.includes(q) ||
      u.email.toLowerCase().includes(q)
    );
  });

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    try {
      await adminUpdateUserWalletOrBan({
        targetUser: editUser,
        newBalance: Number(balInput) || 0,
        newWinningBalance: Number(winInput) || 0,
        banned: bannedInput,
      });
      setEditUser(null);
      showToast('ইউজারের ব্যালেন্স/স্ট্যাটাস আপডেট হয়েছে!');
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'আপডেট ব্যর্থ হয়েছে।', 'error');
    }
  };

  const handleToggleAdmin = async (u: UserAccount) => {
    const isCurrentlyAdmin = adminUids.includes(u.uid);
    try {
      await adminSetAdminRole({
        targetUid: u.uid,
        targetEmail: u.email,
        addedByUid: currentUid,
        makeAdmin: !isCurrentlyAdmin,
      });
      showToast(!isCurrentlyAdmin ? `${u.ffName}-কে অ্যাডমিন করা হয়েছে!` : 'অ্যাডমিন রোল সরানো হয়েছে।');
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'রোল পরিবর্তন ব্যর্থ হয়েছে।', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">প্লেয়ার ও অ্যাডমিন ম্যানেজমেন্ট</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            ইউজার ব্যালেন্স সমন্বয়, ব্যান নিয়ন্ত্রণ এবং অ্যাডমিন রোল প্রদান করুন
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নাম, FF UID বা ইমেইল..."
            className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 text-sm"
          />
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">প্লেয়ার তালিকা লোড হচ্ছে...</div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              <Users className="w-8 h-8 mx-auto mb-2 text-slate-400" />
              কোনো প্লেয়ার পাওয়া যায়নি।
            </div>
          ) : (
            filtered.map((u) => {
              const hasAdminRole = adminUids.includes(u.uid);
              return (
                <div key={u.uid} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {u.ffName} <span className="text-xs font-normal text-slate-500">({u.fullName})</span>
                      {u.banned && <span className="ml-2 text-xs text-rose-500 font-semibold">[ব্যানড]</span>}
                      {hasAdminRole && <span className="ml-2 text-xs text-amber-500 font-semibold">[অ্যাডমিন]</span>}
                    </p>
                    <p className="font-mono-num text-xs text-slate-500 truncate">
                      {u.ffUid ? `FF UID: ${u.ffUid}` : 'FF UID: দেওয়া হয়নি'} · {u.email}
                    </p>
                    <p className="font-mono-num text-xs text-emerald-500 font-semibold">
                      মেইন: ৳{u.balance.toFixed(0)} · উইনিং: ৳{u.winningBalance.toFixed(0)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditUser(u);
                        setBalInput(String(u.balance));
                        setWinInput(String(u.winningBalance));
                        setBannedInput(u.banned);
                      }}
                      className="min-h-[38px] px-3 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      ব্যালেন্স / ব্যান
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleAdmin(u)}
                      className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      {hasAdminRole ? 'অ্যাডমিন সরান' : 'অ্যাডমিন করুন'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {editUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <form
            onSubmit={handleSaveUser}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#13192B] border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">ইউজার আপডেট: {editUser.ffName}</h3>
              <button
                type="button"
                onClick={() => setEditUser(null)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-500">ডিপোজিট/মেইন ব্যালেন্স (৳)</span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={balInput}
                onChange={(e) => setBalInput(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 font-mono-num"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-500">উইনিং ব্যালেন্স (৳)</span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={winInput}
                onChange={(e) => setWinInput(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0D1220] border border-slate-200 dark:border-slate-700 font-mono-num"
              />
            </label>

            <label className="flex items-center gap-2 text-xs font-semibold text-rose-500 cursor-pointer">
              <input
                type="checkbox"
                checked={bannedInput}
                onChange={(e) => setBannedInput(e.target.checked)}
                className="w-4 h-4 accent-rose-600"
              />
              <Ban className="w-4 h-4" />
              <span>অ্যাকাউন্ট সাময়িক স্থগিত (Ban) করুন</span>
            </label>

            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-indigo-600 text-white text-sm font-semibold cursor-pointer"
            >
              পরিবর্তন সংরক্ষণ করুন
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function AdminSettings({
  currentSettings,
  showToast,
}: {
  currentSettings: AppSettings;
  showToast: (m: string, t?: 'success' | 'error') => void;
}) {
  const [form, setForm] = useState<AppSettings>({
    ...currentSettings,
    bannerImages: currentSettings.bannerImages || [],
  });
  const [newBannerUrl, setNewBannerUrl] = useState('');
  const [saving, setSaving] = useState(false);

  const handleBannerUpload = async (file: File | undefined) => {
    if (!file) return;
    if ((form.bannerImages || []).length >= 6) {
      showToast('সর্বোচ্চ ৬টি স্লাইডার থিম ছবি যোগ করা যাবে।', 'error');
      return;
    }
    try {
      const compressed = await compressMatchImageFile(file);
      setForm((prev) => ({
        ...prev,
        bannerImages: [...(prev.bannerImages || []), compressed].slice(0, 6),
      }));
      showToast('থিম স্লাইডার ছবি যুক্ত হয়েছে!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ছবি প্রসেস করা যায়নি।', 'error');
    }
  };

  const handleAddBannerUrl = () => {
    const clean = newBannerUrl.trim();
    if (!clean) return;
    if ((form.bannerImages || []).length >= 6) {
      showToast('সর্বোচ্চ ৬টি ছবি যোগ করা যাবে।', 'error');
      return;
    }
    setForm((prev) => ({
      ...prev,
      bannerImages: [...(prev.bannerImages || []), clean].slice(0, 6),
    }));
    setNewBannerUrl('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminSaveAppSettings(form);
      showToast('বিকাশ, নগদ, রকেট, থিম স্লাইডার ও অ্যাপ সেটিংস আপডেট হয়েছে!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'সেটিংস সেভ করা যায়নি।', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="max-w-3xl rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5"
    >
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900">পেমেন্ট গেটওয়ে ও গ্লোবাল সেটিংস</h1>
        <p className="text-xs text-slate-500">
          এখানে সেট করা বিকাশ, নগদ ও রকেট নাম্বার এবং থিম স্লাইডার ছবি প্লেয়ারদের হোম ও ওয়ালেটে প্রদর্শিত হবে
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-[#E2136E]">bKash নাম্বার</span>
          <input
            type="text"
            required
            value={form.bkashNumber}
            onChange={(e) => setForm({ ...form, bkashNumber: e.target.value })}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 font-mono-num text-sm"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-500">bKash টাইপ</span>
          <select
            value={form.bkashType}
            onChange={(e) => setForm({ ...form, bkashType: e.target.value })}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
          >
            <option value="Personal">Personal</option>
            <option value="Agent">Agent</option>
            <option value="Merchant">Merchant</option>
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-[#F6921E]">Nagad নাম্বার</span>
          <input
            type="text"
            required
            value={form.nagadNumber}
            onChange={(e) => setForm({ ...form, nagadNumber: e.target.value })}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 font-mono-num text-sm"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-500">Nagad টাইপ</span>
          <select
            value={form.nagadType}
            onChange={(e) => setForm({ ...form, nagadType: e.target.value })}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
          >
            <option value="Personal">Personal</option>
            <option value="Agent">Agent</option>
            <option value="Merchant">Merchant</option>
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-[#8C3494]">Rocket নাম্বার</span>
          <input
            type="text"
            required
            value={form.rocketNumber}
            onChange={(e) => setForm({ ...form, rocketNumber: e.target.value })}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 font-mono-num text-sm"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-500">Rocket টাইপ</span>
          <select
            value={form.rocketType}
            onChange={(e) => setForm({ ...form, rocketType: e.target.value })}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
          >
            <option value="Personal">Personal</option>
            <option value="Agent">Agent</option>
          </select>
        </label>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-500">মিনিমাম ডিপোজিট (৳)</span>
          <input
            type="number"
            min={1}
            value={form.minDeposit}
            onChange={(e) => setForm({ ...form, minDeposit: Number(e.target.value) })}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 font-mono-num text-sm"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-500">মিনিমাম উইথড্র (৳)</span>
          <input
            type="number"
            min={1}
            value={form.minWithdraw}
            onChange={(e) => setForm({ ...form, minWithdraw: Number(e.target.value) })}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 font-mono-num text-sm"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-emerald-700">উইথড্র চার্জ (%) — ফ্রি: ০</span>
          <input
            type="number"
            min={0}
            max={50}
            value={form.withdrawFeePercent}
            onChange={(e) => setForm({ ...form, withdrawFeePercent: Number(e.target.value) })}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 font-mono-num text-sm"
          />
        </label>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-500">টেলিগ্রাম লিংক</span>
          <input
            type="url"
            maxLength={160}
            value={form.telegramLink}
            onChange={(e) => setForm({ ...form, telegramLink: e.target.value })}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-500">হেল্পলাইন ফোন</span>
          <input
            type="text"
            maxLength={30}
            value={form.supportPhone}
            onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 font-mono-num text-sm"
          />
        </label>
      </div>

      <label className="block space-y-1">
        <span className="text-xs font-semibold text-slate-500">হোমপেজ নোটিশ ব্যানার</span>
        <textarea
          rows={2}
          maxLength={300}
          value={form.noticeBanner}
          onChange={(e) => setForm({ ...form, noticeBanner: e.target.value })}
          className="w-full p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
        />
      </label>

      {/* Auto-Advancing Theme Carousel Banner Images Manager */}
      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-slate-800">
              হোমপেজ অটো-স্লাইড থিম ছবি ({(form.bannerImages || []).length}/৬)
            </p>
            <p className="text-[11px] text-slate-500">
              ফাঁকা রাখলে ডিফল্ট ৪টি অ্যারেনা ছবি অটোমেটিক একের পর এক চলবে
            </p>
          </div>
          <label className="min-h-[36px] px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>ছবি আপলোড</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleBannerUpload(e.target.files?.[0])}
            />
          </label>
        </div>

        <div className="flex gap-2">
          <input
            type="url"
            value={newBannerUrl}
            onChange={(e) => setNewBannerUrl(e.target.value)}
            placeholder="অথবা ছবির লিংক পেস্ট করে + যোগ করুন..."
            className="flex-1 min-h-[38px] px-3 rounded-lg bg-white border border-slate-200 text-xs"
          />
          <button
            type="button"
            onClick={handleAddBannerUrl}
            className="min-h-[38px] px-3.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
          >
            যোগ করুন
          </button>
        </div>

        {(form.bannerImages || []).length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {(form.bannerImages || []).map((url, idx) => (
              <div key={idx} className="relative rounded-xl overflow-hidden border border-slate-200 bg-white">
                <img
                  src={url}
                  alt={`Slide ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-20 object-cover"
                />
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      bannerImages: (prev.bannerImages || []).filter((_, i) => i !== idx),
                    }))
                  }
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                  aria-label="মুছুন"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={saving}
        className="min-h-[46px] px-6 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
      >
        <CheckCircle2 className="w-4 h-4" />
        <span>{saving ? 'সংরক্ষণ হচ্ছে...' : 'সেটিংস সেভ করুন'}</span>
      </button>
    </form>
  );
}
