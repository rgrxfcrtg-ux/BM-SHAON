import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  History,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { useStb } from '../context/StbContext';
import { extractPartialSmsFields } from '../lib/smsParser';
import { AutoDepositResult, submitAutoDeposit, submitWithdrawRequest } from '../lib/stbService';
import { PaymentGateway } from '../types/stb';

const QUICK_DEPOSIT_AMOUNTS = [20, 50, 100, 200, 300, 500, 1000, 2000];
const WITHDRAW_PACKAGES = [50, 100, 250, 500, 1000, 2000];

const GATEWAYS: Array<{
  id: Exclude<PaymentGateway, 'wallet'>;
  nameBn: string;
  nameEn: string;
  ussd: string;
  hex: string;
  accent: string;
  ring: string;
  badgeBg: string;
  softBg: string;
}> = [
  {
    id: 'bkash',
    nameBn: 'বিকাশ',
    nameEn: 'bKash',
    ussd: '*247#',
    hex: '#E2136E',
    accent: 'text-[#E2136E]',
    ring: 'border-[#E2136E] ring-2 ring-[#E2136E]/25',
    badgeBg: 'bg-[#E2136E]',
    softBg: 'bg-[#E2136E]/10',
  },
  {
    id: 'nagad',
    nameBn: 'নগদ',
    nameEn: 'Nagad',
    ussd: '*167#',
    hex: '#F6921E',
    accent: 'text-[#F6921E]',
    ring: 'border-[#F6921E] ring-2 ring-[#F6921E]/25',
    badgeBg: 'bg-[#F6921E]',
    softBg: 'bg-[#F6921E]/10',
  },
  {
    id: 'rocket',
    nameBn: 'রকেট',
    nameEn: 'Rocket',
    ussd: '*322#',
    hex: '#8C3494',
    accent: 'text-[#8C3494]',
    ring: 'border-[#8C3494] ring-2 ring-[#8C3494]/25',
    badgeBg: 'bg-[#8C3494]',
    softBg: 'bg-[#8C3494]/10',
  },
];

function getInstructionVerb(accountType: string): string {
  const t = accountType.toLowerCase();
  if (t.includes('merchant')) return 'Payment';
  if (t.includes('agent')) return 'Cash Out';
  return 'Send Money';
}

export function WalletView() {
  const { profile, settings, myTransactions, showToast } = useStb();
  const [tab, setTab] = useState<'deposit' | 'withdraw' | 'history'>('deposit');

  // Deposit & Auto-Checkout state
  const [depGateway, setDepGateway] = useState<'bkash' | 'nagad' | 'rocket'>('bkash');
  const [depAmount, setDepAmount] = useState<string>('100');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [invoiceId, setInvoiceId] = useState('');
  const [countdownSec, setCountdownSec] = useState(900);
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [smsPaste, setSmsPaste] = useState('');
  const [verifyingStep, setVerifyingStep] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<AutoDepositResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Withdraw state
  const [wdGateway, setWdGateway] = useState<'bkash' | 'nagad' | 'rocket'>('bkash');
  const [wdAmount, setWdAmount] = useState<string>('100');
  const [wdAccount, setWdAccount] = useState(profile?.phone || '');
  const [submittingWd, setSubmittingWd] = useState(false);

  const selectedGw = GATEWAYS.find((g) => g.id === depGateway)!;
  const activeNumber =
    depGateway === 'bkash'
      ? settings.bkashNumber
      : depGateway === 'nagad'
      ? settings.nagadNumber
      : settings.rocketNumber;
  const activeType =
    depGateway === 'bkash'
      ? settings.bkashType
      : depGateway === 'nagad'
      ? settings.nagadType
      : settings.rocketType;

  useEffect(() => {
    if (!checkoutOpen || receipt) return;
    const timer = window.setInterval(() => {
      setCountdownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [checkoutOpen, receipt]);

  const copyText = (value: string, key: string, label: string) => {
    void navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
    showToast(`${label} কপি হয়েছে!`);
  };

  const handleOpenCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(depAmount);
    if (!Number.isFinite(amt) || amt < settings.minDeposit) {
      showToast(`সর্বনিম্ন ডিপোজিট ৳${settings.minDeposit}`, 'error');
      return;
    }
    if (amt > 500000) {
      showToast('সর্বোচ্চ একসাথে ৳৫,০০,০০০ ডিপোজিট করা যাবে।', 'error');
      return;
    }
    setInvoiceId(`STB-${Date.now().toString().slice(-6)}`);
    setCountdownSec(900);
    setReceipt(null);
    setSmsPaste('');
    setCheckoutOpen(true);
  };

  const handleSmsAutoFill = (text: string) => {
    setSmsPaste(text);
    const extracted = extractPartialSmsFields(text);
    if (extracted.trxId) setTrxId(extracted.trxId);
    if (extracted.senderNumber) setSenderNumber(extracted.senderNumber);
    if (extracted.amount && extracted.amount >= settings.minDeposit) {
      setDepAmount(String(extracted.amount));
    }
    if (extracted.trxId || extracted.senderNumber) {
      showToast('SMS থেকে TrxID ও তথ্য অটো-ফিল করা হয়েছে!');
    }
  };

  const handleVerifyAutoDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const amt = Number(depAmount);
    if (!Number.isFinite(amt) || amt < settings.minDeposit) {
      showToast(`সর্বনিম্ন ডিপোজিট ৳${settings.minDeposit}`, 'error');
      return;
    }
    if (senderNumber.trim().length < 6 || trxId.trim().length < 4) {
      showToast('সঠিক সেন্ডার নাম্বার এবং TrxID দিন।', 'error');
      return;
    }

    setVerifyingStep('পেমেন্ট গেটওয়ে সার্ভারের সাথে সংযোগ হচ্ছে...');
    try {
      await new Promise((r) => setTimeout(r, 450));
      setVerifyingStep(`${selectedGw.nameBn} TrxID (${trxId.trim().toUpperCase()}) যাচাই হচ্ছে...`);
      const res = await submitAutoDeposit({
        userId: profile.uid,
        userName: profile.ffName || profile.fullName,
        gateway: depGateway,
        amount: amt,
        senderNumber: senderNumber.trim(),
        trxId: trxId.trim().toUpperCase(),
      });
      setReceipt(res);
      setSenderNumber('');
      setTrxId('');
      setSmsPaste('');
      if (res.autoApproved) {
        showToast(`অভিনন্দন! অটো-ভেরিফিকেশনে ৳${res.creditedAmount} তাৎক্ষণিক যোগ হয়েছে!`);
      } else {
        showToast('অনুরোধ জমা হয়েছে! অটো-সিঙ্ক অথবা অ্যাডমিন ভেরিফাই হলে ব্যালেন্স যোগ হবে।');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'পেমেন্ট যাচাই ব্যর্থ হয়েছে।', 'error');
    } finally {
      setVerifyingStep(null);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const amt = Number(wdAmount);
    if (!Number.isFinite(amt) || amt < settings.minWithdraw) {
      showToast(`সর্বনিম্ন উইথড্র ৳${settings.minWithdraw}`, 'error');
      return;
    }
    if (wdAccount.trim().length < 6) {
      showToast('সঠিক বিকাশ/নগদ/রকেট নাম্বার লিখুন।', 'error');
      return;
    }
    setSubmittingWd(true);
    try {
      await submitWithdrawRequest({
        userId: profile.uid,
        userName: profile.ffName || profile.fullName,
        gateway: wdGateway,
        amount: amt,
        feePercent: settings.withdrawFeePercent,
        accountNumber: wdAccount.trim(),
      });
      showToast('উইথড্র রিকোয়েস্ট সফলভাবে পাঠানো হয়েছে!');
      setTab('history');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'উইথড্র ব্যর্থ হয়েছে।', 'error');
    } finally {
      setSubmittingWd(false);
    }
  };

  const winningBal = profile?.winningBalance || 0;
  const parsedDep = Number(depAmount) || 0;
  const parsedWd = Number(wdAmount) || 0;
  const wdCharge = Math.round(parsedWd * (settings.withdrawFeePercent / 100) * 100) / 100;
  const wdNet = Math.max(0, parsedWd - wdCharge);

  const mins = String(Math.floor(countdownSec / 60)).padStart(2, '0');
  const secs = String(countdownSec % 60).padStart(2, '0');

  return (
    <div className="space-y-6">
      {/* Header Wallet Summary */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            ওয়ালেট ও অটো পেমেন্ট গেটওয়ে
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            বিকাশ, নগদ ও রকেটে ০% চার্জে অটো অ্যাড মানি এবং কোনো চার্জ ছাড়াই উইথড্র সুবিধা
          </p>
        </div>
        <div className="flex items-center gap-6">
          <div>
            <p className="text-xs text-slate-500">ডিপোজিট ব্যালেন্স</p>
            <p className="font-mono-num text-xl font-bold text-indigo-600">
              ৳{(profile?.balance || 0).toFixed(2)}
            </p>
          </div>
          <div className="pl-6 border-l border-slate-200">
            <p className="text-xs text-slate-500">উইনিং (উইথড্রযোগ্য)</p>
            <p className="font-mono-num text-xl font-bold text-emerald-600">
              ৳{winningBal.toFixed(2)}
            </p>
          </div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-white border border-slate-200">
        <button
          type="button"
          onClick={() => setTab('deposit')}
          className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            tab === 'deposit' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <ArrowDownLeft className="w-4 h-4" />
          <span>অটো অ্যাড মানি</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('withdraw')}
          className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            tab === 'withdraw' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <ArrowUpRight className="w-4 h-4" />
          <span>উইথড্র</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            tab === 'history' ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <History className="w-4 h-4" />
          <span>হিস্ট্রি ({myTransactions.length})</span>
        </button>
      </div>

      {/* AUTO ADD MONEY TAB */}
      {tab === 'deposit' && (
        <div className="space-y-5">
          {/* Auto Add Money Banner */}
          <div className="rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-700 text-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-6 h-6 text-emerald-300" />
              </div>
              <div>
                <p className="text-sm sm:text-base font-bold flex items-center gap-1.5">
                  <span>অটোমেটিক অ্যাড মানি গেটওয়ে</span>
                </p>
                <p className="text-xs text-indigo-100">
                  অ্যাডমিন-সিঙ্কড SMS ভেরিফিকেশনে TrxID দিলে তাৎক্ষণিক ব্যালেন্স যোগ হবে — ০% ডিপোজিট চার্জ
                </p>
              </div>
            </div>
            <span className="text-xs font-mono-num font-bold text-emerald-300">
              AUTO VERIFY ACTIVE
            </span>
          </div>

          <form onSubmit={handleOpenCheckout} className="grid lg:grid-cols-5 gap-6">
            <div className="lg:col-span-3 space-y-5">
              {/* Gateway Selector */}
              <div className="space-y-2.5">
                <p className="text-sm font-semibold text-slate-900">
                  ১. পেমেন্ট গেটওয়ে নির্বাচন করুন
                </p>
                <div className="grid grid-cols-3 gap-3">
                  {GATEWAYS.map((g) => {
                    const selected = depGateway === g.id;
                    const gwType =
                      g.id === 'bkash'
                        ? settings.bkashType
                        : g.id === 'nagad'
                        ? settings.nagadType
                        : settings.rocketType;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setDepGateway(g.id)}
                        className={`rounded-2xl p-3.5 text-left bg-white border transition-all cursor-pointer ${
                          selected ? g.ring : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span
                            className={`inline-flex items-center justify-center w-9 h-9 rounded-xl text-white font-bold text-xs ${g.badgeBg}`}
                          >
                            {g.nameEn.slice(0, 2).toUpperCase()}
                          </span>
                          <span className="text-[10px] font-semibold text-emerald-600">Auto</span>
                        </div>
                        <p className={`text-sm font-bold ${selected ? g.accent : 'text-slate-900'}`}>
                          {g.nameBn}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {g.nameEn} · {gwType}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Amount Grid */}
              <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600">
                    ২. ডিপোজিট পরিমাণ নির্বাচন করুন (BDT ৳)
                  </span>
                  <span className="text-xs font-semibold text-indigo-600 font-mono-num">
                    মিনিমাম ৳{settings.minDeposit}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2.5">
                  {QUICK_DEPOSIT_AMOUNTS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setDepAmount(String(amt))}
                      className={`min-h-[44px] rounded-xl font-mono-num text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
                        Number(depAmount) === amt
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-indigo-400'
                      }`}
                    >
                      ৳{amt}
                    </button>
                  ))}
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-500">অথবা কাস্টম পরিমাণ লিখুন</span>
                  <div className="relative">
                    <span className="absolute left-3.5 top-3 text-slate-400 font-mono-num font-bold">৳</span>
                    <input
                      type="number"
                      min={settings.minDeposit}
                      max={500000}
                      required
                      value={depAmount}
                      onChange={(e) => setDepAmount(e.target.value)}
                      className="w-full min-h-[46px] pl-9 pr-4 rounded-xl bg-slate-50 border border-slate-200 font-mono-num text-base font-bold text-slate-900"
                    />
                  </div>
                </label>
              </div>
            </div>

            {/* Right Column: Checkout Summary Card */}
            <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200 p-5 space-y-4 h-fit">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-9 h-9 rounded-xl text-white font-bold text-xs flex items-center justify-center ${selectedGw.badgeBg}`}
                  >
                    {selectedGw.nameEn.slice(0, 2).toUpperCase()}
                  </span>
                  <div>
                    <p className="text-sm font-bold text-slate-900">{selectedGw.nameBn} অটো চেকআউট</p>
                    <p className="text-[11px] text-slate-500">
                      {activeType} · {getInstructionVerb(activeType)}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-emerald-600">ইনস্ট্যান্ট</span>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>পেমেন্ট মেথড</span>
                  <span className={`font-bold ${selectedGw.accent}`}>
                    {selectedGw.nameBn} ({activeType})
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>ডিপোজিট পরিমাণ</span>
                  <span className="font-mono-num font-semibold text-slate-900">৳{parsedDep.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>গেটওয়ে চার্জ</span>
                  <span className="font-mono-num font-semibold text-emerald-600">৳0.00 (ফ্রি)</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                  <span>ওয়ালেটে যোগ হবে</span>
                  <span className="font-mono-num text-indigo-600">৳{parsedDep.toFixed(2)}</span>
                </div>
              </div>

              <div className="space-y-1.5 text-[11px] text-slate-500 leading-relaxed">
                <p>✓ পরবর্তী ধাপে {selectedGw.nameBn} নাম্বার ও ইনভয়েস পাবেন</p>
                <p>✓ টাকা পাঠিয়ে কনফার্মেশন SMS বা TrxID দিলেই অটো যাচাই হবে</p>
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-2 transition-opacity hover:opacity-95 cursor-pointer"
                style={{ backgroundColor: selectedGw.hex }}
              >
                <Zap className="w-4 h-4" />
                <span>পেমেন্ট গেটওয়ে ওপেন করুন (৳{parsedDep})</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* WITHDRAW TAB */}
      {tab === 'withdraw' && (
        <form onSubmit={handleWithdrawSubmit} className="space-y-5">
          <div className="rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white p-4 sm:p-5 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <p className="text-sm font-bold">
                {settings.withdrawFeePercent === 0
                  ? 'উইথড্রতে কোনো চার্জ নেই (০% ফি) · ২৪ ঘণ্টায় পেমেন্ট'
                  : '২৪ ঘণ্টার মধ্যে পেমেন্ট নিশ্চয়তা'}
              </p>
              <p className="text-xs text-emerald-50">
                বিকাশ, নগদ বা রকেটে উইথড্র করলে কোনো অতিরিক্ত চার্জ কাটা হবে না। সম্পূর্ণ টাকা পাবেন।
              </p>
            </div>
          </div>

          <div className="grid lg:grid-cols-5 gap-6">
            <div className="lg:col-span-3 space-y-5">
              <div className="space-y-2.5">
                <p className="text-sm font-semibold text-slate-900">পেমেন্ট মেথড নির্বাচন করুন</p>
                <div className="grid grid-cols-3 gap-3">
                  {GATEWAYS.map((g) => {
                    const selected = wdGateway === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setWdGateway(g.id)}
                        className={`rounded-2xl p-3.5 text-center bg-white border transition-all cursor-pointer ${
                          selected ? g.ring : 'border-slate-200'
                        }`}
                      >
                        <span
                          className={`mx-auto inline-flex items-center justify-center w-9 h-9 rounded-xl text-white font-bold text-xs mb-1.5 ${g.badgeBg}`}
                        >
                          {g.nameEn.slice(0, 2).toUpperCase()}
                        </span>
                        <p className="text-sm font-bold text-slate-900">{g.nameBn}</p>
                        <p className={`text-[11px] font-medium ${g.accent}`}>Personal</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-900">প্যাকেজ নির্বাচন করুন</p>
                  <span className="font-mono-num text-xs font-semibold text-emerald-600">
                    ব্যালেন্স: ৳{winningBal.toFixed(2)}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {WITHDRAW_PACKAGES.map((pkg) => {
                    const fee = Math.round(pkg * (settings.withdrawFeePercent / 100) * 100) / 100;
                    const net = pkg - fee;
                    const canAfford = winningBal >= pkg;
                    const selected = Number(wdAmount) === pkg;
                    const gw = GATEWAYS.find((x) => x.id === wdGateway)!;
                    return (
                      <button
                        key={pkg}
                        type="button"
                        onClick={() => setWdAmount(String(pkg))}
                        className={`rounded-2xl overflow-hidden bg-white border text-center transition-all cursor-pointer ${
                          selected ? gw.ring : 'border-slate-200'
                        }`}
                      >
                        <div className={`py-1.5 text-white text-[11px] font-bold ${gw.badgeBg}`}>
                          {gw.nameEn.toUpperCase()}
                        </div>
                        <div className="p-3 space-y-1">
                          <p className="font-mono-num text-xl font-extrabold text-slate-900">৳{pkg}</p>
                          <p
                            className={`text-[11px] font-mono-num font-semibold ${
                              fee === 0 ? 'text-emerald-600' : 'text-rose-500'
                            }`}
                          >
                            {fee === 0 ? '০% চার্জ (ফ্রি)' : `-৳${fee} চার্জ`}
                          </p>
                          <p className="text-xs text-slate-600 font-mono-num">পাবেন: ৳{net}</p>
                        </div>
                        <div
                          className={`py-1.5 text-[11px] font-semibold border-t ${
                            canAfford
                              ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                              : 'bg-rose-500/10 text-rose-500 border-rose-500/20'
                          }`}
                        >
                          {canAfford ? '✓ উইথড্র সম্ভব' : '✕ ব্যালেন্স কম'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200 p-5 space-y-4 h-fit">
              <h3 className="font-display text-base font-bold text-slate-900">উইথড্র তথ্য দিন</h3>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">
                  উইথড্র পরিমাণ (মিনিমাম ৳{settings.minWithdraw})
                </span>
                <input
                  type="number"
                  min={settings.minWithdraw}
                  required
                  value={wdAmount}
                  onChange={(e) => setWdAmount(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 font-mono-num font-bold text-base"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">
                  আপনার {wdGateway.toUpperCase()} পার্সোনাল নাম্বার
                </span>
                <input
                  type="tel"
                  required
                  maxLength={30}
                  value={wdAccount}
                  onChange={(e) => setWdAccount(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 font-mono-num text-sm"
                />
              </label>

              <div className="rounded-xl bg-slate-50 p-3.5 space-y-1 text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>অনুরোধকৃত টাকা</span>
                  <span className="font-mono-num">৳{parsedWd.toFixed(2)}</span>
                </div>
                <div
                  className={`flex justify-between font-medium ${
                    wdCharge === 0 ? 'text-emerald-600' : 'text-rose-500'
                  }`}
                >
                  <span>গেটওয়ে চার্জ ({settings.withdrawFeePercent}%)</span>
                  <span className="font-mono-num">
                    {wdCharge === 0 ? '৳0.00 (চার্জ নেই)' : `-৳${wdCharge.toFixed(2)}`}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-emerald-600 pt-1 border-t border-slate-200">
                  <span>আপনি পাবেন</span>
                  <span className="font-mono-num">৳{wdNet.toFixed(2)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingWd || winningBal < parsedWd}
                className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-sm transition-colors cursor-pointer"
              >
                {submittingWd ? 'পাঠানো হচ্ছে...' : 'উইথড্র রিকোয়েস্ট পাঠান'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* HISTORY TAB */}
      {tab === 'history' && (
        <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-200">
          {myTransactions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">কোনো লেনদেন এখনো হয়নি।</div>
          ) : (
            myTransactions.map((tx) => {
              const isAutoVerified =
                tx.type === 'deposit' && tx.status === 'approved' && !tx.adminNote && Boolean(tx.referenceId);
              const typeLabel =
                tx.type === 'deposit'
                  ? 'ডিপোজিট'
                  : tx.type === 'withdraw'
                  ? 'উইথড্র'
                  : tx.type === 'prize_win'
                  ? 'ম্যাচ পুরস্কার'
                  : tx.type === 'entry_fee'
                  ? 'ম্যাচ এন্ট্রি ফি'
                  : 'রিফান্ড';

              const statusColor =
                tx.status === 'approved' || tx.status === 'completed'
                  ? 'text-emerald-600'
                  : tx.status === 'rejected'
                  ? 'text-rose-500'
                  : 'text-amber-500';

              const statusText =
                isAutoVerified
                  ? 'অটো-ভেরিফাইড'
                  : tx.status === 'approved'
                  ? 'অনুমোদিত'
                  : tx.status === 'completed'
                  ? 'সম্পন্ন'
                  : tx.status === 'rejected'
                  ? 'বাতিল'
                  : 'অপেক্ষমান';

              return (
                <div key={tx.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-sm font-bold text-slate-900">
                      {typeLabel} · {tx.gateway.toUpperCase()}
                    </p>
                    <p className="text-xs text-slate-500 font-mono-num truncate">
                      {tx.senderOrAccountNumber} {tx.trxId ? `· TrxID: ${tx.trxId}` : ''}
                    </p>
                    {tx.adminNote && <p className="text-xs text-indigo-600">নোট: {tx.adminNote}</p>}
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`font-mono-num text-base font-bold ${
                        tx.type === 'deposit' || tx.type === 'prize_win' || tx.type === 'refund'
                          ? 'text-emerald-600'
                          : 'text-slate-900'
                      }`}
                    >
                      {tx.type === 'deposit' || tx.type === 'prize_win' || tx.type === 'refund' ? '+' : '-'}৳
                      {tx.amount.toFixed(2)}
                    </p>
                    <p className={`text-xs font-semibold ${statusColor}`}>{statusText}</p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* BRANDED AUTO PAYMENT CHECKOUT MODAL */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-2xl my-auto">
            {/* Branded Gateway Header */}
            <div className="p-5 text-white space-y-3" style={{ backgroundColor: selectedGw.hex }}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
                    STORM BREAKERS (STB) CHECKOUT
                  </p>
                  <h3 className="font-display text-lg font-bold">
                    {selectedGw.nameBn} ({selectedGw.nameEn}) পেমেন্ট
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(false)}
                  className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="rounded-xl bg-black/15 px-3.5 py-2.5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-white/80 font-mono-num">ইনভয়েস: {invoiceId}</p>
                  <p className="text-xl font-extrabold font-mono-num">৳{parsedDep.toFixed(2)}</p>
                </div>
                {!receipt && (
                  <div className="text-right">
                    <p className="text-[10px] text-white/80 flex items-center justify-end gap-1">
                      <Clock className="w-3 h-3" /> সময় বাকি
                    </p>
                    <p className="font-mono-num text-sm font-bold">
                      {mins}:{secs}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Receipt State */}
            {receipt ? (
              <div className="p-6 text-center space-y-4">
                <div
                  className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center ${
                    receipt.autoApproved ? 'bg-emerald-500/15 text-emerald-600' : 'bg-amber-500/15 text-amber-600'
                  }`}
                >
                  {receipt.autoApproved ? (
                    <CheckCircle2 className="w-8 h-8" />
                  ) : (
                    <Clock className="w-8 h-8" />
                  )}
                </div>

                <div>
                  <h4 className="font-display text-lg font-bold text-slate-900">
                    {receipt.autoApproved ? 'অটো-ভেরিফিকেশন সফল!' : 'ডিপোজিট অনুরোধ জমা হয়েছে'}
                  </h4>
                  <p className="text-xs text-slate-500 mt-1">
                    {receipt.autoApproved
                      ? `আপনার মেইন ব্যালেন্সে ৳${receipt.creditedAmount.toFixed(2)} তাৎক্ষণিকভাবে যোগ হয়েছে।`
                      : 'অটো-সিঙ্ক কিউতে রাখা হয়েছে। SMS সিঙ্ক বা অ্যাডমিন অ্যাপ্রুভালেই ব্যালেন্স যোগ হবে।'}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-left space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">ইনভয়েস আইডি</span>
                    <span className="font-mono-num font-bold text-slate-900">{invoiceId}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">গেটওয়ে</span>
                    <span className="font-bold text-slate-900">{selectedGw.nameBn}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">TrxID</span>
                    <span className="font-mono-num font-bold text-slate-900">{receipt.trxId}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">পরিমাণ</span>
                    <span className="font-mono-num font-bold text-emerald-600">
                      ৳{receipt.creditedAmount.toFixed(2)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setCheckoutOpen(false);
                    setTab('history');
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
                >
                  লেনদেন হিস্ট্রি দেখুন
                </button>
              </div>
            ) : (
              <form onSubmit={handleVerifyAutoDeposit} className="p-5 space-y-4">
                {/* Step-by-step payment details */}
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5 text-xs">
                  <p className="font-bold text-slate-900">
                    ধাপ ১: নিচের নাম্বারে {getInstructionVerb(activeType)} করুন ({selectedGw.ussd})
                  </p>

                  <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2">
                    <div>
                      <p className="text-[10px] text-slate-500">
                        {selectedGw.nameEn} ({activeType}) নাম্বার
                      </p>
                      <p className="font-mono-num text-sm font-extrabold text-slate-900">{activeNumber}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(activeNumber, 'num', 'নাম্বার')}
                      className="min-h-[32px] px-2.5 rounded-lg bg-slate-900 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === 'num' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>কপি</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2">
                    <div>
                      <p className="text-[10px] text-slate-500">সঠিক পরিমাণ</p>
                      <p className="font-mono-num text-sm font-extrabold text-slate-900">৳{parsedDep}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(String(parsedDep), 'amt', 'পরিমাণ')}
                      className="min-h-[32px] px-2.5 rounded-lg bg-slate-100 text-slate-800 border border-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === 'amt' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>কপি</span>
                    </button>
                  </div>
                </div>

                {/* Smart SMS Auto-Fill */}
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-indigo-600 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>কনফার্মেশন SMS পেস্ট করুন (ঐচ্ছিক অটো-ফিল)</span>
                  </span>
                  <textarea
                    rows={2}
                    value={smsPaste}
                    onChange={(e) => handleSmsAutoFill(e.target.value)}
                    placeholder="বিকাশ/নগদ/রকেট SMS এখানে পেস্ট করলে নাম্বার ও TrxID অটো বসে যাবে..."
                    className="w-full p-2.5 rounded-xl bg-indigo-50/60 border border-indigo-200 text-xs text-slate-800"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">আপনার সেন্ডার নাম্বার</span>
                    <div className="relative">
                      <Smartphone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3.5" />
                      <input
                        type="tel"
                        required
                        maxLength={30}
                        value={senderNumber}
                        onChange={(e) => setSenderNumber(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        className="w-full min-h-[42px] pl-8 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono-num"
                      />
                    </div>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">TrxID / TxnID</span>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={trxId}
                      onChange={(e) => setTrxId(e.target.value)}
                      placeholder="BJK89X2M4P"
                      className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono-num uppercase"
                    />
                  </label>
                </div>

                {verifyingStep && (
                  <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3.5 py-2.5 text-xs font-semibold text-indigo-700 flex items-center gap-2">
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin shrink-0" />
                    <span>{verifyingStep}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={Boolean(verifyingStep)}
                  className="w-full min-h-[46px] rounded-xl text-white font-semibold text-sm disabled:opacity-60 cursor-pointer"
                  style={{ backgroundColor: selectedGw.hex }}
                >
                  {verifyingStep ? 'অটো যাচাই চলছে...' : 'যাচাই করে ব্যালেন্স যোগ করুন'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
