export const OWNER_AUTHORIZED_IMEIS = [
  '353522649495740',
  '353522643423664',
  'KYD 353522643423664',
] as const;

const OWNER_IMEI_STORAGE_KEY = 'stb_owner_verified_imei';

export function normalizeImei(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, ' ');
}

function compactImei(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isAuthorizedOwnerImei(raw: string): boolean {
  const candidate = compactImei(raw);
  if (!candidate) return false;
  return OWNER_AUTHORIZED_IMEIS.some((imei) => compactImei(imei) === candidate);
}

export function detectDeviceImeiFromBridge(): string | null {
  if (typeof window === 'undefined') return null;

  const w = window as unknown as {
    AndroidBridge?: { getImei?: () => string };
    STBDevice?: { imei?: string };
  };
  const bridgeImei = w.AndroidBridge?.getImei?.() || w.STBDevice?.imei || '';
  if (bridgeImei && isAuthorizedOwnerImei(bridgeImei)) {
    return normalizeImei(bridgeImei);
  }

  const params = new URLSearchParams(window.location.search);
  const queryImei = params.get('imei') || '';
  if (queryImei && isAuthorizedOwnerImei(queryImei)) {
    return normalizeImei(queryImei);
  }

  return null;
}

export function getVerifiedOwnerImei(): string | null {
  const fromBridge = detectDeviceImeiFromBridge();
  if (fromBridge) {
    saveVerifiedOwnerImei(fromBridge);
    return fromBridge;
  }
  if (typeof window === 'undefined') return null;
  const saved = window.localStorage.getItem(OWNER_IMEI_STORAGE_KEY) || '';
  return isAuthorizedOwnerImei(saved) ? normalizeImei(saved) : null;
}

export function saveVerifiedOwnerImei(imei: string): boolean {
  if (!isAuthorizedOwnerImei(imei) || typeof window === 'undefined') return false;
  window.localStorage.setItem(OWNER_IMEI_STORAGE_KEY, normalizeImei(imei));
  return true;
}

export function clearVerifiedOwnerImei(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(OWNER_IMEI_STORAGE_KEY);
}
