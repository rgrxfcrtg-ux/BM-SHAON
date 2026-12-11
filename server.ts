import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import { isAuthorizedOwnerImei, normalizeImei, OWNER_AUTHORIZED_IMEIS } from './src/lib/ownerDevice.ts';
import { parseMfsSms } from './src/lib/smsParser.ts';
import type { MfsGateway, ParsedSmsPayment } from './src/lib/smsParser.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolvePort(): number {
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const parsed = Number(process.argv[portFlagIdx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const envPort = Number(process.env.PORT);
  return Number.isFinite(envPort) && envPort > 0 ? envPort : 3000;
}

const PORT = resolvePort();
const BOOTSTRAPPED_ADMIN_EMAIL = 'johiruluslam0075@gmail.com';

interface FirebaseAppletConfig {
  apiKey: string;
  projectId: string;
  firestoreDatabaseId: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
  try {
    return JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as FirebaseAppletConfig;
  } catch {
    return {
      apiKey: process.env.VITE_FIREBASE_API_KEY || '',
      projectId: process.env.VITE_FIREBASE_PROJECT_ID || '',
      firestoreDatabaseId: process.env.VITE_FIRESTORE_DATABASE_ID || '(default)',
    };
  }
}

const firebaseConfig = loadFirebaseConfig();

const DATA_DIR = path.resolve(__dirname, '.data');
const CONFIG_FILE = path.join(DATA_DIR, 'stb-webhook-config.json');
const INBOX_FILE = path.join(DATA_DIR, 'stb-sms-inbox.json');

interface SmsInboxItem extends ParsedSmsPayment {
  receivedFromImei: string;
  receivedAt: string;
  synced: boolean;
}

let memorySecret: string | null = null;
let memoryInbox: SmsInboxItem[] = [];

function ensureDataDir(): boolean {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    return true;
  } catch {
    return false;
  }
}

function getOrCreateWebhookSecret(): string {
  if (process.env.SMS_WEBHOOK_SECRET && process.env.SMS_WEBHOOK_SECRET.trim().length >= 8) {
    return process.env.SMS_WEBHOOK_SECRET.trim();
  }
  if (memorySecret) return memorySecret;
  if (ensureDataDir() && fs.existsSync(CONFIG_FILE)) {
    try {
      const data = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8')) as { webhookSecret?: string };
      if (data.webhookSecret && data.webhookSecret.length >= 8) {
        memorySecret = data.webhookSecret;
        return data.webhookSecret;
      }
    } catch {
      // Regenerate below
    }
  }
  const secret = crypto.randomBytes(16).toString('hex');
  memorySecret = secret;
  try {
    if (ensureDataDir()) {
      fs.writeFileSync(CONFIG_FILE, JSON.stringify({ webhookSecret: secret }, null, 2));
    }
  } catch {
    // Keep in-memory secret if disk is read-only
  }
  return secret;
}

function rotateWebhookSecret(): string {
  const secret = crypto.randomBytes(16).toString('hex');
  memorySecret = secret;
  try {
    if (ensureDataDir()) {
      fs.writeFileSync(CONFIG_FILE, JSON.stringify({ webhookSecret: secret }, null, 2));
    }
  } catch {
    // Keep in-memory secret if disk is read-only
  }
  return secret;
}

function loadInbox(): SmsInboxItem[] {
  if (!ensureDataDir() || !fs.existsSync(INBOX_FILE)) return memoryInbox;
  try {
    const parsed = JSON.parse(fs.readFileSync(INBOX_FILE, 'utf-8')) as SmsInboxItem[];
    memoryInbox = Array.isArray(parsed) ? parsed : [];
    return memoryInbox;
  } catch {
    return memoryInbox;
  }
}

function saveInbox(items: SmsInboxItem[]): void {
  const trimmed = items.slice(-200);
  memoryInbox = trimmed;
  try {
    if (ensureDataDir()) {
      fs.writeFileSync(INBOX_FILE, JSON.stringify(trimmed, null, 2));
    }
  } catch {
    // Keep in-memory inbox if disk is read-only
  }
}

function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function verifyAdminBearer(req: Request): Promise<{ uid: string; email: string } | null> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.localId || !user.email || !user.emailVerified) return null;
    if (user.email === BOOTSTRAPPED_ADMIN_EMAIL) {
      return { uid: user.localId, email: user.email };
    }

    // Check secondary admin role in Firestore using caller's own ID token
    const roleRes = await fetch(
      `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/admins/${user.localId}`,
      {
        headers: { Authorization: `Bearer ${idToken}` },
      }
    );
    if (roleRes.ok) {
      return { uid: user.localId, email: user.email };
    }
    return null;
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  // Owner Phone IMEI-Locked SMS Auto-Receiver Webhook
  app.post('/api/sms-webhook', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawImei = String(req.headers['x-device-imei'] || body.imei || body.deviceImei || '');
    const rawSecret = String(req.headers['x-webhook-secret'] || body.secret || body.key || '');
    const rawMessage = String(body.message || body.text || body.msg || body.sms || '');
    const fallbackGateway = (String(body.gateway || 'bkash').toLowerCase() as MfsGateway) || 'bkash';

    if (!isAuthorizedOwnerImei(rawImei)) {
      res.status(403).json({
        ok: false,
        error: 'অননুমোদিত ডিভাইস IMEI। শুধুমাত্র মালিকের অনুমোদিত IMEI থেকে SMS গ্রহণ করা হয়।',
      });
      return;
    }

    const activeSecret = getOrCreateWebhookSecret();
    if (!safeTimingEqual(rawSecret, activeSecret)) {
      res.status(403).json({
        ok: false,
        error: 'অবৈধ Webhook Secret Key।',
      });
      return;
    }

    const parsed = parseMfsSms(rawMessage, ['bkash', 'nagad', 'rocket'].includes(fallbackGateway) ? fallbackGateway : 'bkash');
    if (!parsed) {
      res.status(400).json({
        ok: false,
        error: 'SMS থেকে TrxID বা টাকার পরিমাণ শনাক্ত করা যায়নি।',
      });
      return;
    }

    const inbox = loadInbox();
    if (inbox.some((item) => item.verifId === parsed.verifId)) {
      res.json({ ok: true, duplicate: true, parsed });
      return;
    }

    const newItem: SmsInboxItem = {
      ...parsed,
      receivedFromImei: normalizeImei(rawImei),
      receivedAt: new Date().toISOString(),
      synced: false,
    };
    inbox.push(newItem);
    saveInbox(inbox);
    res.json({ ok: true, duplicate: false, parsed: newItem });
  });

  // Admin: Read webhook configuration and authorized IMEIs
  app.get('/api/admin/webhook-config', async (req: Request, res: Response) => {
    const admin = await verifyAdminBearer(req);
    if (!admin) {
      res.status(403).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const inbox = loadInbox();
    res.json({
      ok: true,
      webhookSecret: getOrCreateWebhookSecret(),
      authorizedImeis: OWNER_AUTHORIZED_IMEIS,
      pendingCount: inbox.filter((i) => !i.synced).length,
      recentLogs: inbox.slice(-15).reverse(),
    });
  });

  // Admin: Rotate webhook secret
  app.post('/api/admin/rotate-secret', async (req: Request, res: Response) => {
    const admin = await verifyAdminBearer(req);
    if (!admin) {
      res.status(403).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const newSecret = rotateWebhookSecret();
    res.json({ ok: true, webhookSecret: newSecret });
  });

  // Admin: Fetch unsynced incoming SMS records
  app.get('/api/admin/sms-inbox', async (req: Request, res: Response) => {
    const admin = await verifyAdminBearer(req);
    if (!admin) {
      res.status(403).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const inbox = loadInbox();
    res.json({
      ok: true,
      items: inbox.filter((i) => !i.synced),
      recentLogs: inbox.slice(-15).reverse(),
    });
  });

  // Admin: Acknowledge synced SMS records
  app.post('/api/admin/sms-ack', async (req: Request, res: Response) => {
    const admin = await verifyAdminBearer(req);
    if (!admin) {
      res.status(403).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const verifIds = Array.isArray(req.body?.verifIds) ? (req.body.verifIds as string[]) : [];
    const idSet = new Set(verifIds);
    const inbox = loadInbox();
    for (const item of inbox) {
      if (idSet.has(item.verifId)) {
        item.synced = true;
      }
    }
    saveInbox(inbox);
    res.json({ ok: true });
  });

  // Admin: Simulate/test Owner IMEI SMS webhook
  app.post('/api/admin/test-webhook', async (req: Request, res: Response) => {
    const admin = await verifyAdminBearer(req);
    if (!admin) {
      res.status(403).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const imei = String(req.body?.imei || OWNER_AUTHORIZED_IMEIS[0]);
    const message = String(req.body?.message || '');
    const gateway = (String(req.body?.gateway || 'bkash').toLowerCase() as MfsGateway) || 'bkash';

    if (!isAuthorizedOwnerImei(imei)) {
      res.status(403).json({ ok: false, error: 'Invalid Owner IMEI' });
      return;
    }
    const parsed = parseMfsSms(message, gateway);
    if (!parsed) {
      res.status(400).json({ ok: false, error: 'SMS থেকে TrxID ও পরিমাণ পাওয়া যায়নি।' });
      return;
    }

    const inbox = loadInbox();
    if (!inbox.some((i) => i.verifId === parsed.verifId)) {
      inbox.push({
        ...parsed,
        receivedFromImei: normalizeImei(imei),
        receivedAt: new Date().toISOString(),
        synced: false,
      });
      saveInbox(inbox);
    }
    res.json({ ok: true, parsed });
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, status: 'healthy' });
  });

  // Serve built static website in production; mount Vite middleware only in dev
  const distPath = path.resolve(__dirname, 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distPath, 'index.html'));
  const isDevMode =
    process.env.NODE_ENV === 'development' ||
    process.env.npm_lifecycle_event === 'dev' ||
    process.argv.some((arg) => arg.includes('tsx')) ||
    process.execArgv.some((arg) => arg.includes('tsx'));

  if (hasBuiltDist && !isDevMode) {
    app.use(express.static(distPath, { maxAge: '1h', index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`STORM BREAKERS (STB) server listening on http://0.0.0.0:${PORT}`);
  });

  httpServer.on('error', (err) => {
    console.error('STORM BREAKERS (STB) server error:', err);
    process.exit(1);
  });
}

startServer().catch((err) => {
  console.error('Failed to start STORM BREAKERS (STB) server:', err);
  process.exit(1);
});
