import React from 'react';
import { CheckCircle2, Clock, ShieldCheck, Wallet, X } from 'lucide-react';

export const APP_RULES_LIST = [
  {
    title: 'অ্যাড মানি ও উইথড্রতে ০% চার্জ (সম্পূর্ণ ফ্রি)',
    desc: 'বিকাশ, নগদ ও রকেট দিয়ে টাকা যোগ (Add Money) বা উইথড্র করতে কোনো এক্সট্রা চার্জ বা ফি কাটা হবে না।',
    highlight: true,
  },
  {
    title: 'লোকাল টাইম অনুযায়ী অটো-ম্যাচ শুরু',
    desc: 'আপনার লোকেশন ও টাইমজোন অনুযায়ী প্রতিটি ম্যাচের সঠিক শুরুর সময় ওয়েবসাইটে অটোমেটিক দেখানো হবে।',
    highlight: false,
  },
  {
    title: '১০ মিনিট আগে রুম আইডি ও পাসওয়ার্ড',
    desc: 'ম্যাচ শুরুর ১০ মিনিট আগে মাই ম্যাচ (My Match) ও নোটিফিকেশনে কাস্টম রুম আইডি ও পাসওয়ার্ড পাবেন।',
    highlight: false,
  },
  {
    title: 'হ্যাক, টিম-আপ ও এমুলেটর নিষিদ্ধ',
    desc: 'গেমে কোনো হ্যাক, স্ক্রিপ্ট, টিম-আপ বা পিসি/এমুলেটর ব্যবহার করলে অ্যাকাউন্ট স্থায়ীভাবে ব্যান করা হবে।',
    highlight: false,
  },
];

export function RulesSummaryBox({ compact = false }: { compact?: boolean }) {
  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
          <span>STORM BREAKERS (STB) ওয়েবসাইটের নিয়ম-কানুন</span>
        </p>
        <span className="text-[11px] font-bold text-emerald-700 font-mono-num">০% চার্জ</span>
      </div>

      <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 flex items-start gap-2">
        <Wallet className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
        <p className="text-xs font-semibold text-emerald-900 leading-snug">
          অ্যাড মানি এবং উইথড্রতে কোনো চার্জ লাগবে না — ১০০% ফ্রি লেনদেন (০% ফি)।
        </p>
      </div>

      <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed">
        {(compact ? APP_RULES_LIST.slice(1) : APP_RULES_LIST).map((rule) => (
          <li key={rule.title} className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
            <span>
              <strong className="text-slate-800">{rule.title}:</strong> {rule.desc}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RulesNoticeModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                ওয়েবসাইটের নিয়ম-কানুন ও চার্জ নীতি
              </h3>
              <p className="text-[11px] text-slate-500">STORM BREAKERS (STB)</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <RulesSummaryBox />

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
        >
          নিয়মগুলো পড়েছি · এগিয়ে যান
        </button>
      </div>
    </div>
  );
}
