import { useCallback, useEffect, useState } from 'react';
import { TournamentStatus } from '../types/stb';

export interface LocationTimeState {
  cityLabel: string;
  timeZone: string;
  offsetLabel: string;
  localClock: string;
  gpsActive: boolean;
  locating: boolean;
  nowMs: number;
  refreshGps: () => void;
}

const LOCATION_CACHE_KEY = 'stb_auto_location_v1';

const TIMEZONE_CITY_BN: Record<string, string> = {
  'Asia/Dhaka': 'ঢাকা, বাংলাদেশ',
  'Asia/Kolkata': 'কলকাতা, ভারত',
  'Asia/Riyadh': 'রিয়াদ, সৌদি আরব',
  'Asia/Dubai': 'দুবাই, আরব আমিরাত',
  'Asia/Qatar': 'দোহা, কাতার',
  'Asia/Kuwait': 'কুয়েত সিটি, কুয়েত',
  'Asia/Muscat': 'মাস্কাট, ওমান',
  'Asia/Bahrain': 'মানামা, বাহরাইন',
  'Asia/Kuala_Lumpur': 'কুয়ালালামপুর, মালয়েশিয়া',
  'Asia/Singapore': 'সিঙ্গাপুর',
  'Europe/London': 'লন্ডন, যুক্তরাজ্য',
  'Europe/Rome': 'রোম, ইতালি',
  'America/New_York': 'নিউ ইয়র্ক, যুক্তরাষ্ট্র',
  'America/Toronto': 'টরন্টো, কানাডা',
};

function getUtcOffsetLabel(timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    }).formatToParts(new Date());
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value;
    if (tzPart) return tzPart;
  } catch {
    // ignore
  }
  const offsetMin = -new Date().getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m === 0 ? `GMT${sign}${h}` : `GMT${sign}${h}:${String(m).padStart(2, '0')}`;
}

function getFallbackCity(timeZone: string): string {
  if (TIMEZONE_CITY_BN[timeZone]) return TIMEZONE_CITY_BN[timeZone];
  const segment = timeZone.split('/').pop() || 'Local Zone';
  return segment.replace(/_/g, ' ');
}

function formatClockString(nowMs: number, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('bn-BD', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(new Date(nowMs));
  } catch {
    return new Date(nowMs).toLocaleTimeString();
  }
}

export function useAutoLocationTime(): LocationTimeState {
  const detectedZone =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Dhaka'
      : 'Asia/Dhaka';

  const [timeZone] = useState(detectedZone);
  const [cityLabel, setCityLabel] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(LOCATION_CACHE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { label?: string; zone?: string };
          if (parsed.label && parsed.zone === detectedZone) return parsed.label;
        }
      } catch {
        // ignore cache error
      }
    }
    return getFallbackCity(detectedZone);
  });
  const [gpsActive, setGpsActive] = useState(false);
  const [locating, setLocating] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const refreshGps = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        let label = getFallbackCity(timeZone);
        try {
          const controller = new AbortController();
          const timeoutId = window.setTimeout(() => controller.abort(), 4500);
          const res = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`,
            { signal: controller.signal }
          );
          window.clearTimeout(timeoutId);
          if (res.ok) {
            const data = (await res.json()) as {
              city?: string;
              locality?: string;
              principalSubdivision?: string;
              countryName?: string;
            };
            const area = data.city || data.locality || data.principalSubdivision;
            if (area && data.countryName) {
              label = `${area}, ${data.countryName}`;
            } else if (area) {
              label = area;
            }
          }
        } catch {
          // Offline or blocked: keep timezone city label
        }
        setCityLabel(label);
        setGpsActive(true);
        setLocating(false);
        try {
          window.localStorage.setItem(
            LOCATION_CACHE_KEY,
            JSON.stringify({ label, zone: timeZone, updatedAt: Date.now() })
          );
        } catch {
          // ignore
        }
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 600000 }
    );
  }, [timeZone]);

  // Silently sync GPS if permission was already granted by the user
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('permissions' in navigator)) return;
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((perm) => {
        if (perm.state === 'granted') {
          refreshGps();
        }
      })
      .catch(() => {
        // Ignore if Permissions API unavailable
      });
  }, [refreshGps]);

  return {
    cityLabel,
    timeZone,
    offsetLabel: getUtcOffsetLabel(timeZone),
    localClock: formatClockString(nowMs, timeZone),
    gpsActive,
    locating,
    nowMs,
    refreshGps,
  };
}

export function formatLocalMatchTime(
  scheduledAt: string | undefined,
  fallbackMatchTime: string,
  timeZone?: string
): string {
  if (!scheduledAt) return fallbackMatchTime;
  const ms = Date.parse(scheduledAt);
  if (Number.isNaN(ms)) return fallbackMatchTime;
  const tz =
    timeZone ||
    (typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Dhaka'
      : 'Asia/Dhaka');

  try {
    const date = new Date(ms);
    const now = new Date();
    const dayFmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const matchDay = dayFmt.format(date);
    const todayDay = dayFmt.format(now);
    const tomorrowDay = dayFmt.format(new Date(now.getTime() + 86400000));

    const timeText = new Intl.DateTimeFormat('bn-BD', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);

    const dayPrefix =
      matchDay === todayDay
        ? 'আজ'
        : matchDay === tomorrowDay
        ? 'আগামীকাল'
        : new Intl.DateTimeFormat('bn-BD', {
            timeZone: tz,
            day: 'numeric',
            month: 'short',
          }).format(date);

    return `${dayPrefix} · ${timeText} (${getUtcOffsetLabel(tz)})`;
  } catch {
    return fallbackMatchTime;
  }
}

export function getMatchCountdown(
  scheduledAt: string | undefined,
  nowMs: number
): { hasSchedule: boolean; isPast: boolean; isSoon: boolean; label: string } {
  if (!scheduledAt) {
    return { hasSchedule: false, isPast: false, isSoon: false, label: '' };
  }
  const targetMs = Date.parse(scheduledAt);
  if (Number.isNaN(targetMs)) {
    return { hasSchedule: false, isPast: false, isSoon: false, label: '' };
  }
  const diffSec = Math.floor((targetMs - nowMs) / 1000);
  if (diffSec <= 0) {
    return {
      hasSchedule: true,
      isPast: true,
      isSoon: true,
      label: 'সময় হয়েছে · অটো-লাইভ',
    };
  }
  const hours = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;

  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return {
      hasSchedule: true,
      isPast: false,
      isSoon: false,
      label: `শুরু হতে: ${days} দিন ${remHours} ঘণ্টা`,
    };
  }
  if (hours > 0) {
    return {
      hasSchedule: true,
      isPast: false,
      isSoon: hours < 1,
      label: `শুরু হতে: ${hours} ঘণ্টা ${mins} মি.`,
    };
  }
  return {
    hasSchedule: true,
    isPast: false,
    isSoon: mins <= 15,
    label: `শুরু হতে: ${String(mins).padStart(2, '0')} মি. ${String(secs).padStart(2, '0')} সে.`,
  };
}

export function getEffectiveMatchStatus(
  status: TournamentStatus,
  scheduledAt: string | undefined,
  nowMs: number
): TournamentStatus {
  if (status === 'upcoming' && scheduledAt) {
    const targetMs = Date.parse(scheduledAt);
    if (!Number.isNaN(targetMs) && targetMs <= nowMs) {
      return 'live';
    }
  }
  return status;
}

export function isoToDatetimeLocalInput(iso?: string): string {
  const date = iso && !Number.isNaN(Date.parse(iso)) ? new Date(iso) : new Date(Date.now() + 2 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function datetimeLocalInputToIso(val: string): string {
  if (!val) return '';
  const ms = Date.parse(val);
  if (Number.isNaN(ms)) return '';
  return new Date(ms).toISOString();
}
