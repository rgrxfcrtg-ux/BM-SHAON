import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { getVerifiedOwnerImei } from '../lib/ownerDevice';
import { LocationTimeState, useAutoLocationTime } from '../lib/locationTime';
import type { ParsedSmsPayment } from '../lib/smsParser';
import { adminAddPaymentVerifications, DEFAULT_APP_SETTINGS } from '../lib/stbService';
import {
  AppNotification,
  AppSettings,
  AppView,
  PlayerPublic,
  SupportTicket,
  Tournament,
  TournamentRegistration,
  UserAccount,
  WalletTransaction,
} from '../types/stb';

interface StbContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserAccount | null;
  profileLoading: boolean;
  isAdmin: boolean;
  ownerImei: string | null;
  refreshOwnerImei: () => void;
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  tournaments: Tournament[];
  myRegistrations: TournamentRegistration[];
  myTransactions: WalletTransaction[];
  allTransactions: WalletTransaction[];
  leaderboard: PlayerPublic[];
  myTickets: SupportTicket[];
  allTickets: SupportTicket[];
  notifications: AppNotification[];
  activeTopBanner: AppNotification | null;
  dismissTopBanner: () => void;
  unreadNotifCount: number;
  markNotificationsRead: () => void;
  notifPermission: NotificationPermission | 'unsupported';
  requestBrowserNotifPermission: () => Promise<void>;
  settings: AppSettings;
  settingsExists: boolean;
  locationTime: LocationTimeState;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  toast: { message: string; type: 'success' | 'error' } | null;
  showToast: (message: string, type?: 'success' | 'error') => void;
}

const LAST_READ_NOTIF_KEY = 'stb_last_read_notif_ms';

function formatAuthError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code || '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Google লগইন উইন্ডোটি বন্ধ করা হয়েছে। আবার চেষ্টা করুন।';
    case 'auth/cancelled-popup-request':
      return 'পূর্বের লগইন অনুরোধ বাতিল হয়েছে। অনুগ্রহ করে আবার চাপুন।';
    case 'auth/popup-blocked':
      return 'ব্রাউজারে পপ-আপ ব্লক করা আছে। পপ-আপ চালু করে আবার চেষ্টা করুন।';
    case 'auth/network-request-failed':
      return 'ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না। নেটওয়ার্ক চেক করে আবার চেষ্টা করুন।';
    case 'auth/unauthorized-domain':
      return 'এই ডোমেইন থেকে Google লগইন অনুমোদিত নয়। অনুগ্রহ করে অফিসিয়াল লিংক থেকে খুলুন।';
    case 'auth/operation-not-supported-in-this-environment':
      return 'এই ব্রাউজারে সরাসরি Google পপ-আপ সাপোর্ট করছে না। Chrome বা Safari-তে খুলুন।';
    default:
      return err instanceof Error ? err.message : 'Google দিয়ে লগইন করা যায়নি। আবার চেষ্টা করুন।';
  }
}

const StbContext = createContext<StbContextValue | null>(null);

async function fireSystemNotification(title: string, body: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
        });
        return;
      }
    }
    new Notification(title, { body, icon: '/pwa-192x192.png' });
  } catch {
    // Ignore if blocked by OS/browser focus rules
  }
}

export function StbProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserAccount | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [ownerImei, setOwnerImei] = useState<string | null>(() => getVerifiedOwnerImei());
  const locationTime = useAutoLocationTime();

  const [activeView, setActiveView] = useState<AppView>('home');

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [myRegistrations, setMyRegistrations] = useState<TournamentRegistration[]>([]);
  const [myTransactions, setMyTransactions] = useState<WalletTransaction[]>([]);
  const [allTransactions, setAllTransactions] = useState<WalletTransaction[]>([]);
  const [leaderboard, setLeaderboard] = useState<PlayerPublic[]>([]);
  const [myTickets, setMyTickets] = useState<SupportTicket[]>([]);
  const [allTickets, setAllTickets] = useState<SupportTicket[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [activeTopBanner, setActiveTopBanner] = useState<AppNotification | null>(null);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [settingsExists, setSettingsExists] = useState(true);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const initialNotifLoadedRef = useRef(false);
  const allTransactionsRef = useRef<WalletTransaction[]>([]);
  allTransactionsRef.current = allTransactions;

  const refreshOwnerImei = () => {
    setOwnerImei(getVerifiedOwnerImei());
  };

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3600);
  };

  const dismissTopBanner = () => setActiveTopBanner(null);

  const markNotificationsRead = () => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LAST_READ_NOTIF_KEY, String(Date.now()));
    }
    setUnreadNotifCount(0);
  };

  const requestBrowserNotifPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPermission('unsupported');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      showToast('ফোন নোটিফিকেশন চালু করা হয়েছে!');
    }
  };

  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  useEffect(() => {
    getRedirectResult(auth).catch((err) => {
      const msg = formatAuthError(err);
      if (msg) {
        setToast({ message: msg, type: 'error' });
      }
    });

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setProfileLoading(true);
      } else {
        setProfile(null);
        setProfileLoading(false);
        setIsAdminDoc(false);
        setNotifications([]);
        initialNotifLoadedRef.current = false;
        seenNotifIdsRef.current.clear();
      }
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const uid = firebaseUser?.uid;
  const email = firebaseUser?.email;
  const emailVerified = firebaseUser?.emailVerified;

  const isBootstrappedAdmin = Boolean(emailVerified && email === BOOTSTRAPPED_ADMIN_EMAIL);
  const isAdmin = isBootstrappedAdmin || isAdminDoc;

  // Check admin role document
  useEffect(() => {
    if (!authReady || !uid) return;
    let active = true;
    getDoc(doc(db, 'admins', uid))
      .then((snap) => {
        if (active) setIsAdminDoc(snap.exists());
      })
      .catch(() => {
        if (active) setIsAdminDoc(false);
      });
    return () => {
      active = false;
    };
  }, [authReady, uid]);

  // Listen to own user profile
  useEffect(() => {
    if (!authReady || !uid) return;
    setProfileLoading(true);
    const unsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        setProfile(snap.exists() ? (snap.data() as UserAccount) : null);
        setProfileLoading(false);
      },
      (error) => {
        setProfileLoading(false);
        handleFirestoreError(error, OperationType.GET, `users/${uid}`);
      }
    );
    return unsub;
  }, [authReady, uid]);

  // Listen to global app settings
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsub = onSnapshot(
      doc(db, 'app_settings', 'payment_config'),
      (snap) => {
        if (snap.exists()) {
          setSettings(snap.data() as AppSettings);
          setSettingsExists(true);
        } else {
          setSettings(DEFAULT_APP_SETTINGS);
          setSettingsExists(false);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'app_settings/payment_config');
      }
    );
    return unsub;
  }, [authReady, uid]);

  // Listen to tournaments
  useEffect(() => {
    if (!authReady || !uid) return;
    const q = query(
      collection(db, 'tournaments'),
      where('status', 'in', ['upcoming', 'live', 'completed', 'cancelled']),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Tournament, 'id'>) }));
        setTournaments(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'tournaments');
      }
    );
    return unsub;
  }, [authReady, uid]);

  // Real-time notifications listener (triggers top pop-down banner + system push alert)
  useEffect(() => {
    if (!authReady || !uid) return;
    const q = query(
      collection(db, 'notifications'),
      where('category', 'in', ['match', 'room', 'payment', 'system']),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AppNotification, 'id'>),
        }));
        list.sort((a, b) => {
          const ta = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : Date.now();
          const tb = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : Date.now();
          return tb - ta;
        });

        if (!initialNotifLoadedRef.current) {
          for (const item of list) seenNotifIdsRef.current.add(item.id);
          initialNotifLoadedRef.current = true;
        } else {
          const newlyArrived = list.filter((item) => !seenNotifIdsRef.current.has(item.id));
          for (const item of newlyArrived) seenNotifIdsRef.current.add(item.id);
          if (newlyArrived.length > 0) {
            const latest = newlyArrived[0];
            setActiveTopBanner(latest);
            void fireSystemNotification(latest.title, latest.message);
            window.setTimeout(() => {
              setActiveTopBanner((prev) => (prev?.id === latest.id ? null : prev));
            }, 9000);
          }
        }

        const lastReadMs = Number(
          (typeof window !== 'undefined' && window.localStorage.getItem(LAST_READ_NOTIF_KEY)) || '0'
        );
        const unread = list.filter((item) => {
          const ms = item.createdAt instanceof Timestamp ? item.createdAt.toMillis() : Date.now();
          return ms > lastReadMs;
        }).length;

        setUnreadNotifCount(unread);
        setNotifications(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'notifications');
      }
    );
    return unsub;
  }, [authReady, uid]);

  // Listen to user's own registrations via /users/{uid}/joined_matches
  useEffect(() => {
    if (!authReady || !uid || !profile) {
      setMyRegistrations([]);
      return;
    }
    const q = query(
      collection(db, 'users', uid, 'joined_matches'),
      where('userId', '==', uid),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const regs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TournamentRegistration, 'id'>),
        }));
        regs.sort((a, b) => {
          const ta = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : 0;
          const tb = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : 0;
          return tb - ta;
        });
        setMyRegistrations(regs);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/joined_matches`);
      }
    );
    return unsub;
  }, [authReady, uid, Boolean(profile)]);

  // Listen to user's transactions
  useEffect(() => {
    if (!authReady || !uid || !profile) {
      setMyTransactions([]);
      return;
    }
    const q = query(collection(db, 'transactions'), where('userId', '==', uid), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WalletTransaction, 'id'>),
        }));
        items.sort((a, b) => {
          const ta = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : 0;
          const tb = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : 0;
          return tb - ta;
        });
        setMyTransactions(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'transactions');
      }
    );
    return unsub;
  }, [authReady, uid, Boolean(profile)]);

  // Listen to leaderboard (players_public)
  useEffect(() => {
    if (!authReady || !uid) return;
    const q = query(
      collection(db, 'players_public'),
      where('matchesPlayed', '>=', 0),
      orderBy('matchesPlayed', 'desc'),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as PlayerPublic);
        list.sort((a, b) => b.totalEarnings - a.totalEarnings || b.totalKills - a.totalKills);
        setLeaderboard(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'players_public');
      }
    );
    return unsub;
  }, [authReady, uid]);

  // Listen to user's support tickets
  useEffect(() => {
    if (!authReady || !uid || !profile) {
      setMyTickets([]);
      return;
    }
    const q = query(collection(db, 'support_tickets'), where('userId', '==', uid), limit(30));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SupportTicket, 'id'>),
        }));
        items.sort((a, b) => {
          const ta = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : 0;
          const tb = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : 0;
          return tb - ta;
        });
        setMyTickets(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'support_tickets');
      }
    );
    return unsub;
  }, [authReady, uid, Boolean(profile)]);

  // Admin listeners (all transactions & all support tickets)
  useEffect(() => {
    if (!authReady || !uid || !isAdmin) {
      setAllTransactions([]);
      setAllTickets([]);
      return;
    }
    const unsubTx = onSnapshot(
      query(collection(db, 'transactions'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setAllTransactions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WalletTransaction, 'id'>) }))
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'transactions_admin');
      }
    );

    const unsubTkt = onSnapshot(
      query(collection(db, 'support_tickets'), orderBy('createdAt', 'desc'), limit(60)),
      (snap) => {
        setAllTickets(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'support_tickets_admin');
      }
    );

    return () => {
      unsubTx();
      unsubTkt();
    };
  }, [authReady, uid, isAdmin]);

  // Admin automatic IMEI SMS webhook inbox synchronizer
  useEffect(() => {
    if (!authReady || !firebaseUser || !isAdmin) return;
    let active = true;

    const syncWebhookInbox = async () => {
      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/admin/sms-inbox', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          ok?: boolean;
          items?: Array<ParsedSmsPayment>;
        };
        if (!data.ok || !data.items || data.items.length === 0) return;

        const syncRes = await adminAddPaymentVerifications({
          entries: data.items,
          adminUid: firebaseUser.uid,
          pendingTransactions: allTransactionsRef.current,
        });

        await fetch('/api/admin/sms-ack', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ verifIds: data.items.map((i) => i.verifId) }),
        });

        if (active && (syncRes.added > 0 || syncRes.autoMatched > 0)) {
          showToast(
            `ফোন অটো-SMS সিঙ্ক: ${syncRes.added}টি নতুন পেমেন্ট, ${syncRes.autoMatched}টি অটো-অ্যাপ্রুভ!`
          );
        }
      } catch {
        // Ignore transient network hiccups during background poll
      }
    };

    void syncWebhookInbox();
    const interval = window.setInterval(() => {
      void syncWebhookInbox();
    }, 8000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [authReady, firebaseUser, isAdmin]);

  const signInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string } | null)?.code || '';
      const isTopWindow = typeof window !== 'undefined' && window.self === window.top;
      if (
        isTopWindow &&
        (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment')
      ) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw new Error(formatAuthError(err));
    }
  };

  const logout = async () => {
    await signOut(auth);
    setActiveView('home');
  };

  return (
    <StbContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        profileLoading,
        isAdmin,
        ownerImei,
        refreshOwnerImei,
        activeView,
        setActiveView,
        tournaments,
        myRegistrations,
        myTransactions,
        allTransactions,
        leaderboard,
        myTickets,
        allTickets,
        notifications,
        activeTopBanner,
        dismissTopBanner,
        unreadNotifCount,
        markNotificationsRead,
        notifPermission,
        requestBrowserNotifPermission,
        settings,
        settingsExists,
        locationTime,
        signInWithGoogle,
        logout,
        toast,
        showToast,
      }}
    >
      {children}
    </StbContext.Provider>
  );
}

export function useStb() {
  const ctx = useContext(StbContext);
  if (!ctx) throw new Error('useStb must be used within StbProvider');
  return ctx;
}
