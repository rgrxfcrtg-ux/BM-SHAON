import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  AppNotification,
  AppSettings,
  GameMap,
  GameMode,
  PaymentGateway,
  PaymentVerification,
  Tournament,
  TournamentRegistration,
  TournamentRoomSecret,
  TournamentStatus,
  UserAccount,
  WalletTransaction,
} from '../types/stb';
import { buildVerificationId, normalizeTrxId, ParsedSmsPayment } from './smsParser';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  bkashNumber: '01700000000',
  bkashType: 'Personal',
  nagadNumber: '01800000000',
  nagadType: 'Personal',
  rocketNumber: '01900000000',
  rocketType: 'Personal',
  minDeposit: 20,
  minWithdraw: 50,
  withdrawFeePercent: 0,
  noticeBanner:
    'STORM BREAKERS (STB) এ স্বাগতম! অ্যাড মানি ও উইথড্রতে কোনো চার্জ নেই (০% ফি)। ম্যাচ শুরুর ১০ মিনিট আগে মাই ম্যাচ পেজে রুম আইডি পাবেন।',
  telegramLink: 'https://t.me/StormBreakersBD',
  supportPhone: '01700000000',
  bannerImages: [],
};

function cleanStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function generateReferralCode(uid: string): string {
  return `STB${uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}`;
}

export async function createPlayerProfile(params: {
  uid: string;
  email: string;
  fullName: string;
  ffName: string;
  ffUid?: string;
  phone: string;
  referredBy?: string;
}): Promise<void> {
  const uid = params.uid;
  const fullName = cleanStr(params.fullName, 80) || 'STB Player';
  const ffName = cleanStr(params.ffName, 40) || 'Survivor';
  const ffUid = (params.ffUid || '').replace(/[^0-9]/g, '').slice(0, 20);
  const phone = cleanStr(params.phone, 20);
  const email = cleanStr(params.email, 120);
  const referredBy = cleanStr(params.referredBy || '', 24);
  const referralCode = generateReferralCode(uid);

  const batch = writeBatch(db);
  const userRef = doc(db, 'users', uid);
  const publicRef = doc(db, 'players_public', uid);

  batch.set(userRef, {
    uid,
    fullName,
    ffName,
    ffUid,
    phone,
    email,
    balance: 0,
    winningBalance: 0,
    totalDeposit: 0,
    totalWithdraw: 0,
    totalKills: 0,
    totalWins: 0,
    matchesPlayed: 0,
    referralCode,
    referredBy,
    banned: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(publicRef, {
    uid,
    ffName,
    ffUid,
    totalKills: 0,
    totalWins: 0,
    totalEarnings: 0,
    matchesPlayed: 0,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updatePlayerProfile(params: {
  uid: string;
  fullName: string;
  ffName: string;
  ffUid?: string;
  phone: string;
}): Promise<void> {
  const uid = params.uid;
  const fullName = cleanStr(params.fullName, 80);
  const ffName = cleanStr(params.ffName, 40);
  const ffUid = (params.ffUid || '').replace(/[^0-9]/g, '').slice(0, 20);
  const phone = cleanStr(params.phone, 20);

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), {
    fullName,
    ffName,
    ffUid,
    phone,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'players_public', uid), {
    ffName,
    ffUid,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function joinTournamentAtomic(params: {
  tournamentId: string;
  userId: string;
  ffName: string;
  ffUid?: string;
  squadMembers: string;
}): Promise<number> {
  const { tournamentId, userId } = params;
  const ffName = cleanStr(params.ffName, 40);
  const ffUid = (params.ffUid || '').replace(/[^0-9]/g, '').slice(0, 20);
  const squadMembers = cleanStr(params.squadMembers, 160);

  const userRef = doc(db, 'users', userId);
  const publicRef = doc(db, 'players_public', userId);
  const tournamentRef = doc(db, 'tournaments', tournamentId);
  const regRef = doc(db, 'tournaments', tournamentId, 'registrations', userId);

  try {
    const slotAssigned = await runTransaction(db, async (tx) => {
      const [userSnap, publicSnap, tourneySnap, regSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(publicRef),
        tx.get(tournamentRef),
        tx.get(regRef),
      ]);

      if (!userSnap.exists()) throw new Error('প্রোফাইল পাওয়া যায়নি।');
      if (!tourneySnap.exists()) throw new Error('টুর্নামেন্ট পাওয়া যায়নি।');
      if (regSnap.exists()) throw new Error('আপনি ইতিমধ্যেই এই ম্যাচে জয়েন করেছেন।');

      const user = userSnap.data() as UserAccount;
      const tourney = tourneySnap.data() as Omit<Tournament, 'id'>;

      if (user.banned) throw new Error('আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত করা হয়েছে।');
      if (tourney.status !== 'upcoming') throw new Error('এই টুর্নামেন্টে রেজিস্ট্রেশন বন্ধ রয়েছে।');
      if (tourney.joinedSlots >= tourney.maxSlots) throw new Error('সবগুলো স্লট পূর্ণ হয়ে গেছে!');

      const fee = tourney.entryFee;
      const totalAvailable = user.balance + user.winningBalance;
      if (totalAvailable < fee) {
        throw new Error(`পর্যাপ্ত ব্যালেন্স নেই! প্রয়োজন ৳${fee}, আপনার আছে ৳${totalAvailable.toFixed(2)}`);
      }

      let newBalance = user.balance;
      let newWinning = user.winningBalance;
      if (fee > 0) {
        if (newBalance >= fee) {
          newBalance = Number((newBalance - fee).toFixed(2));
        } else {
          const remainder = fee - newBalance;
          newBalance = 0;
          newWinning = Number((newWinning - remainder).toFixed(2));
        }
      }

      const nextSlot = tourney.joinedSlots + 1;

      const regPayload = {
        tournamentId,
        tournamentTitle: cleanStr(tourney.title, 100),
        userId,
        ffName,
        ffUid,
        squadMembers,
        slotNumber: nextSlot,
        entryFeePaid: fee,
        kills: 0,
        prizeWon: 0,
        placement: 0,
        resultStatus: 'registered',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(regRef, regPayload);
      tx.set(doc(db, 'users', userId, 'joined_matches', tournamentId), regPayload);

      tx.update(tournamentRef, {
        joinedSlots: nextSlot,
        updatedAt: serverTimestamp(),
      });

      tx.update(userRef, {
        balance: newBalance,
        winningBalance: newWinning,
        matchesPlayed: user.matchesPlayed + 1,
        updatedAt: serverTimestamp(),
      });

      if (publicSnap.exists()) {
        const pub = publicSnap.data();
        tx.update(publicRef, {
          matchesPlayed: (pub.matchesPlayed || 0) + 1,
          updatedAt: serverTimestamp(),
        });
      }

      if (fee > 0) {
        const txId = generateId('tx_entry');
        tx.set(doc(db, 'transactions', txId), {
          userId,
          userName: cleanStr(user.ffName || user.fullName, 80),
          type: 'entry_fee',
          gateway: 'wallet',
          amount: fee,
          charge: 0,
          netAmount: fee,
          senderOrAccountNumber: `Slot #${nextSlot}`,
          trxId: tournamentId,
          status: 'completed',
          adminNote: '',
          referenceId: tournamentId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      return nextSlot;
    });

    return slotAssigned;
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Missing or insufficient permissions')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `tournaments/${tournamentId}/registrations/${userId}`);
  }
}

export async function getTournamentRoomSecret(tournamentId: string): Promise<TournamentRoomSecret | null> {
  const path = `tournaments/${tournamentId}/secrets/room`;
  try {
    const snap = await getDoc(doc(db, 'tournaments', tournamentId, 'secrets', 'room'));
    if (!snap.exists()) return null;
    return snap.data() as TournamentRoomSecret;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getTournamentRegistrations(tournamentId: string): Promise<TournamentRegistration[]> {
  const path = `tournaments/${tournamentId}/registrations`;
  try {
    const q = query(collection(db, 'tournaments', tournamentId, 'registrations'), orderBy('slotNumber', 'asc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TournamentRegistration, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface AutoDepositResult {
  autoApproved: boolean;
  creditedAmount: number;
  txId: string;
  trxId: string;
}

export async function submitAutoDeposit(params: {
  userId: string;
  userName: string;
  gateway: Exclude<PaymentGateway, 'wallet'>;
  amount: number;
  senderNumber: string;
  trxId: string;
}): Promise<AutoDepositResult> {
  const cleanTrx = normalizeTrxId(params.trxId);
  if (cleanTrx.length < 4) {
    throw new Error('সঠিক Transaction ID (TrxID) লিখুন।');
  }
  const verifId = buildVerificationId(params.gateway, cleanTrx);
  const roundedAmount = Math.round(params.amount * 100) / 100;
  const userRef = doc(db, 'users', params.userId);
  const verifRef = doc(db, 'payment_verifications', verifId);

  try {
    return await runTransaction(db, async (tx) => {
      const [userSnap, verifSnap] = await Promise.all([tx.get(userRef), tx.get(verifRef)]);
      if (!userSnap.exists()) throw new Error('অ্যাকাউন্ট পাওয়া যায়নি।');
      const user = userSnap.data() as UserAccount;
      if (user.banned) throw new Error('অ্যাকাউন্টটি সাময়িকভাবে স্থগিত করা হয়েছে।');

      if (verifSnap.exists()) {
        const verif = verifSnap.data() as Omit<PaymentVerification, 'id'>;
        if (verif.status === 'claimed') {
          throw new Error('এই TrxID ইতিমধ্যেই ব্যবহার করা হয়েছে! পুনরায় ক্লেইম করা যাবে না।');
        }
        if (Math.abs(verif.amount - roundedAmount) > 0.01) {
          throw new Error(
            `TrxID (${cleanTrx})-তে ৳${verif.amount} পাওয়া গেছে, কিন্তু আপনি ৳${roundedAmount} লিখেছেন। সঠিক পরিমাণ দিন।`
          );
        }
        if (
          verif.senderNumber &&
          params.senderNumber.replace(/[^0-9]/g, '').length >= 8 &&
          verif.senderNumber.replace(/[^0-9]/g, '').slice(-8) !==
            params.senderNumber.replace(/[^0-9]/g, '').slice(-8)
        ) {
          throw new Error('সেন্ডার নাম্বার TrxID রেকর্ডের সাথে মিলছে না! সঠিক নাম্বার দিন।');
        }

        const txId = generateId('autodep');
        const newBalance = Number((user.balance + verif.amount).toFixed(2));
        const newTotalDeposit = Number((user.totalDeposit + verif.amount).toFixed(2));

        tx.update(userRef, {
          balance: newBalance,
          totalDeposit: newTotalDeposit,
          lastClaimId: verifId,
          updatedAt: serverTimestamp(),
        });

        tx.update(verifRef, {
          status: 'claimed',
          claimedBy: params.userId,
          claimedTxId: txId,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'transactions', txId), {
          userId: params.userId,
          userName: cleanStr(params.userName, 80),
          type: 'deposit',
          gateway: params.gateway,
          amount: verif.amount,
          charge: 0,
          netAmount: verif.amount,
          senderOrAccountNumber: cleanStr(params.senderNumber || verif.senderNumber, 30),
          trxId: cleanTrx,
          status: 'approved',
          adminNote: '',
          referenceId: verifId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        return {
          autoApproved: true,
          creditedAmount: verif.amount,
          txId,
          trxId: cleanTrx,
        };
      }

      // Not yet in auto-verification pool -> queue as pending deposit
      const txId = generateId('dep');
      tx.set(doc(db, 'transactions', txId), {
        userId: params.userId,
        userName: cleanStr(params.userName, 80),
        type: 'deposit',
        gateway: params.gateway,
        amount: roundedAmount,
        charge: 0,
        netAmount: roundedAmount,
        senderOrAccountNumber: cleanStr(params.senderNumber, 30),
        trxId: cleanTrx,
        status: 'pending',
        adminNote: '',
        referenceId: verifId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        autoApproved: false,
        creditedAmount: roundedAmount,
        txId,
        trxId: cleanTrx,
      };
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Missing or insufficient permissions')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `payment_verifications/${verifId}`);
  }
}

export async function submitDepositRequest(params: {
  userId: string;
  userName: string;
  gateway: Exclude<PaymentGateway, 'wallet'>;
  amount: number;
  senderNumber: string;
  trxId: string;
}): Promise<void> {
  await submitAutoDeposit(params);
}

export async function submitWithdrawRequest(params: {
  userId: string;
  userName: string;
  gateway: Exclude<PaymentGateway, 'wallet'>;
  amount: number;
  feePercent: number;
  accountNumber: string;
}): Promise<void> {
  const txId = generateId('wd');
  const amount = Math.round(params.amount * 100) / 100;
  const charge = Math.round(amount * (params.feePercent / 100) * 100) / 100;
  const netAmount = Math.max(0, Number((amount - charge).toFixed(2)));
  const userRef = doc(db, 'users', params.userId);
  const txRef = doc(db, 'transactions', txId);

  try {
    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('অ্যাকাউন্ট পাওয়া যায়নি।');
      const user = userSnap.data() as UserAccount;
      if (user.banned) throw new Error('অ্যাকাউন্টটি স্থগিত করা হয়েছে।');
      if (user.winningBalance < amount) {
        throw new Error(`উইথড্রযোগ্য উইনিং ব্যালেন্স কম! আপনার উইনিং ব্যালেন্স ৳${user.winningBalance.toFixed(2)}`);
      }

      tx.update(userRef, {
        winningBalance: Number((user.winningBalance - amount).toFixed(2)),
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        userId: params.userId,
        userName: cleanStr(params.userName, 80),
        type: 'withdraw',
        gateway: params.gateway,
        amount,
        charge,
        netAmount,
        senderOrAccountNumber: cleanStr(params.accountNumber, 30),
        trxId: '',
        status: 'pending',
        adminNote: '',
        referenceId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Missing or insufficient permissions')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `transactions/${txId}`);
  }
}

export async function createSupportTicket(params: {
  userId: string;
  userName: string;
  subject: string;
  message: string;
}): Promise<void> {
  const id = generateId('tkt');
  try {
    await setDoc(doc(db, 'support_tickets', id), {
      userId: params.userId,
      userName: cleanStr(params.userName, 80),
      subject: cleanStr(params.subject, 100),
      message: cleanStr(params.message, 500),
      status: 'open',
      adminReply: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `support_tickets/${id}`);
  }
}

// ==================== ADMIN ACTIONS ====================

export async function adminCreateNotification(params: {
  title: string;
  message: string;
  category: AppNotification['category'];
  tournamentId?: string;
  createdBy: string;
}): Promise<string> {
  const id = generateId('ntf');
  try {
    await setDoc(doc(db, 'notifications', id), {
      title: cleanStr(params.title, 100),
      message: cleanStr(params.message, 300),
      category: params.category,
      tournamentId: cleanStr(params.tournamentId || '', 128),
      createdBy: params.createdBy,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${id}`);
  }
}

export async function adminDeleteNotification(notifId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', notifId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notifications/${notifId}`);
  }
}

export async function adminCreateTournament(params: {
  title: string;
  gameMode: GameMode;
  map: GameMap;
  entryFee: number;
  perKillPrize: number;
  prizePool: number;
  maxSlots: number;
  matchTime: string;
  scheduledAt?: string;
  rules: string;
  imageUrl?: string;
  createdBy: string;
}): Promise<string> {
  const id = generateId('stb');
  const imageUrl = cleanStr(params.imageUrl || '', 150000);
  const scheduledAt = cleanStr(params.scheduledAt || '', 40);
  const titleClean = cleanStr(params.title, 100);
  const batch = writeBatch(db);
  batch.set(doc(db, 'tournaments', id), {
    title: titleClean,
    gameMode: params.gameMode,
    map: params.map,
    entryFee: Number(params.entryFee),
    perKillPrize: Number(params.perKillPrize),
    prizePool: Number(params.prizePool),
    maxSlots: Number(params.maxSlots),
    joinedSlots: 0,
    matchTime: cleanStr(params.matchTime, 60),
    scheduledAt,
    status: 'upcoming' as TournamentStatus,
    rules: cleanStr(params.rules, 1000),
    hasRoomCredentials: false,
    winnerName: '',
    imageUrl,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'notifications', generateId('ntf')), {
    title: 'নতুন টুর্নামেন্ট যুক্ত হয়েছে!',
    message: cleanStr(
      `${titleClean} (${params.gameMode} · ${params.map}) — এন্ট্রি ফি ৳${params.entryFee}`,
      300
    ),
    category: 'match',
    tournamentId: id,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tournaments/${id}`);
  }
}

export async function adminUpdateTournamentImage(tournamentId: string, imageUrl: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'tournaments', tournamentId), {
      imageUrl: cleanStr(imageUrl, 150000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tournaments/${tournamentId}`);
  }
}

export async function adminUpdateTournamentStatus(params: {
  tournamentId: string;
  status: TournamentStatus;
  winnerName?: string;
}): Promise<void> {
  const ref = doc(db, 'tournaments', params.tournamentId);
  const batch = writeBatch(db);
  const payload: Record<string, unknown> = {
    status: params.status,
    updatedAt: serverTimestamp(),
  };
  if (params.winnerName !== undefined) {
    payload.winnerName = cleanStr(params.winnerName, 80);
  }
  batch.update(ref, payload);

  const adminUid = auth.currentUser?.uid;
  if (adminUid) {
    const statusLabel =
      params.status === 'live'
        ? 'ম্যাচ এখন লাইভ চলছে!'
        : params.status === 'completed'
        ? 'ম্যাচের ফলাফল প্রকাশিত হয়েছে!'
        : params.status === 'cancelled'
        ? 'একটি ম্যাচ বাতিল করা হয়েছে'
        : 'ম্যাচের তথ্য আপডেট হয়েছে';
    batch.set(doc(db, 'notifications', generateId('ntf')), {
      title: statusLabel,
      message: cleanStr(
        params.winnerName
          ? `বিজয়ী: ${params.winnerName} — ফলাফল পেজে স্কোরবোর্ড দেখুন।`
          : 'ম্যাচ তালিকা বা মাই ম্যাচ পেজে আপডেট দেখুন।',
        300
      ),
      category: 'match',
      tournamentId: params.tournamentId,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tournaments/${params.tournamentId}`);
  }
}

export async function adminDeleteTournament(tournamentId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'tournaments', tournamentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tournaments/${tournamentId}`);
  }
}

export async function adminPublishRoomCredentials(params: {
  tournamentId: string;
  roomId: string;
  roomPass: string;
  note: string;
  setLive: boolean;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(db, 'tournaments', params.tournamentId, 'secrets', 'room'), {
    roomId: cleanStr(params.roomId, 40),
    roomPass: cleanStr(params.roomPass, 40),
    note: cleanStr(params.note, 200),
    updatedAt: serverTimestamp(),
  });
  const tourneyUpdate: Record<string, unknown> = {
    hasRoomCredentials: Boolean(params.roomId.trim()),
    updatedAt: serverTimestamp(),
  };
  if (params.setLive) {
    tourneyUpdate.status = 'live';
  }
  batch.update(doc(db, 'tournaments', params.tournamentId), tourneyUpdate);

  const adminUid = auth.currentUser?.uid;
  if (adminUid && params.roomId.trim()) {
    batch.set(doc(db, 'notifications', generateId('ntf')), {
      title: 'রুম আইডি ও পাসওয়ার্ড দেওয়া হয়েছে!',
      message: cleanStr(
        params.note || 'জয়েন করা প্লেয়াররা এখন মাই ম্যাচ পেজে রুম আইডি ও পাসওয়ার্ড দেখতে পারবেন।',
        300
      ),
      category: 'room',
      tournamentId: params.tournamentId,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tournaments/${params.tournamentId}/secrets/room`);
  }
}

export async function adminProcessTransaction(params: {
  transaction: WalletTransaction;
  decision: 'approved' | 'rejected';
  adminNote: string;
}): Promise<void> {
  const { transaction, decision } = params;
  const note = cleanStr(params.adminNote, 200);
  const txRef = doc(db, 'transactions', transaction.id);
  const userRef = doc(db, 'users', transaction.userId);

  try {
    await runTransaction(db, async (tx) => {
      const [txSnap, userSnap] = await Promise.all([tx.get(txRef), tx.get(userRef)]);
      if (!txSnap.exists()) throw new Error('ট্রানজেকশন পাওয়া যায়নি।');
      const currentTx = txSnap.data() as Omit<WalletTransaction, 'id'>;
      if (currentTx.status !== 'pending') {
        throw new Error('এই অনুরোধটি ইতিমধ্যেই প্রসেস করা হয়েছে।');
      }
      if (!userSnap.exists()) throw new Error('ইউজার পাওয়া যায়নি।');
      const user = userSnap.data() as UserAccount;

      if (currentTx.type === 'deposit' && decision === 'approved') {
        tx.update(userRef, {
          balance: Number((user.balance + currentTx.amount).toFixed(2)),
          totalDeposit: Number((user.totalDeposit + currentTx.amount).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      } else if (currentTx.type === 'withdraw') {
        if (decision === 'approved') {
          tx.update(userRef, {
            totalWithdraw: Number((user.totalWithdraw + currentTx.amount).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(userRef, {
            winningBalance: Number((user.winningBalance + currentTx.amount).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.update(txRef, {
        status: decision,
        adminNote: note,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Missing or insufficient permissions')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `transactions/${transaction.id}`);
  }
}

export async function adminAwardPlayerResult(params: {
  tournamentId: string;
  registration: TournamentRegistration;
  kills: number;
  prizeWon: number;
  placement: number;
}): Promise<void> {
  const { tournamentId, registration, kills, prizeWon, placement } = params;
  const regRef = doc(db, 'tournaments', tournamentId, 'registrations', registration.userId);
  const mirrorRef = doc(db, 'users', registration.userId, 'joined_matches', tournamentId);
  const userRef = doc(db, 'users', registration.userId);
  const publicRef = doc(db, 'players_public', registration.userId);

  try {
    await runTransaction(db, async (tx) => {
      const [regSnap, mirrorSnap, userSnap, pubSnap] = await Promise.all([
        tx.get(regRef),
        tx.get(mirrorRef),
        tx.get(userRef),
        tx.get(publicRef),
      ]);
      if (!regSnap.exists() || !userSnap.exists()) {
        throw new Error('রেজিস্ট্রেশন বা প্লেয়ার প্রোফাইল পাওয়া যায়নি।');
      }

      const prevReg = regSnap.data() as Omit<TournamentRegistration, 'id'>;
      const user = userSnap.data() as UserAccount;

      const deltaKills = kills - prevReg.kills;
      const deltaPrize = Number((prizeWon - prevReg.prizeWon).toFixed(2));
      const prevWonMatch = prevReg.placement === 1 ? 1 : 0;
      const nextWonMatch = placement === 1 ? 1 : 0;
      const deltaWins = nextWonMatch - prevWonMatch;

      const resultUpdate = {
        kills,
        prizeWon,
        placement,
        resultStatus: 'awarded',
        updatedAt: serverTimestamp(),
      };

      tx.update(regRef, resultUpdate);
      if (mirrorSnap.exists()) {
        tx.update(mirrorRef, resultUpdate);
      }

      tx.update(userRef, {
        winningBalance: Math.max(0, Number((user.winningBalance + deltaPrize).toFixed(2))),
        totalKills: Math.max(0, user.totalKills + deltaKills),
        totalWins: Math.max(0, user.totalWins + deltaWins),
        updatedAt: serverTimestamp(),
      });

      if (pubSnap.exists()) {
        const pub = pubSnap.data();
        tx.update(publicRef, {
          totalKills: Math.max(0, (pub.totalKills || 0) + deltaKills),
          totalWins: Math.max(0, (pub.totalWins || 0) + deltaWins),
          totalEarnings: Math.max(0, Number(((pub.totalEarnings || 0) + deltaPrize).toFixed(2))),
          updatedAt: serverTimestamp(),
        });
      }

      if (deltaPrize > 0) {
        const prizeTxId = generateId('prize');
        tx.set(doc(db, 'transactions', prizeTxId), {
          userId: registration.userId,
          userName: cleanStr(user.ffName || user.fullName, 80),
          type: 'prize_win',
          gateway: 'wallet',
          amount: deltaPrize,
          charge: 0,
          netAmount: deltaPrize,
          senderOrAccountNumber: `#${placement || '-'} (${kills} Kills)`,
          trxId: tournamentId,
          status: 'completed',
          adminNote: cleanStr(registration.tournamentTitle, 100),
          referenceId: tournamentId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Missing or insufficient permissions')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `tournaments/${tournamentId}/registrations/${registration.userId}`);
  }
}

export async function adminSaveAppSettings(settings: AppSettings): Promise<void> {
  const cleanedBanners = (settings.bannerImages || [])
    .map((u) => cleanStr(u, 150000))
    .filter((u) => u.length > 0)
    .slice(0, 6);
  try {
    await setDoc(doc(db, 'app_settings', 'payment_config'), {
      bkashNumber: cleanStr(settings.bkashNumber, 24),
      bkashType: cleanStr(settings.bkashType, 24),
      nagadNumber: cleanStr(settings.nagadNumber, 24),
      nagadType: cleanStr(settings.nagadType, 24),
      rocketNumber: cleanStr(settings.rocketNumber, 24),
      rocketType: cleanStr(settings.rocketType, 24),
      minDeposit: Number(settings.minDeposit),
      minWithdraw: Number(settings.minWithdraw),
      withdrawFeePercent: Number(settings.withdrawFeePercent),
      noticeBanner: cleanStr(settings.noticeBanner, 300),
      telegramLink: cleanStr(settings.telegramLink, 160),
      supportPhone: cleanStr(settings.supportPhone, 30),
      bannerImages: cleanedBanners,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'app_settings/payment_config');
  }
}

export async function adminUpdateUserWalletOrBan(params: {
  targetUser: UserAccount;
  newBalance: number;
  newWinningBalance: number;
  banned: boolean;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', params.targetUser.uid), {
      balance: Math.max(0, Number(params.newBalance)),
      winningBalance: Math.max(0, Number(params.newWinningBalance)),
      banned: params.banned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.targetUser.uid}`);
  }
}

export async function adminSetAdminRole(params: {
  targetUid: string;
  targetEmail: string;
  addedByUid: string;
  makeAdmin: boolean;
}): Promise<void> {
  const ref = doc(db, 'admins', params.targetUid);
  try {
    if (params.makeAdmin) {
      await setDoc(ref, {
        uid: params.targetUid,
        email: cleanStr(params.targetEmail, 120),
        addedBy: params.addedByUid,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${params.targetUid}`);
  }
}

export async function adminUpsertLeaderboardPlayer(params: {
  uid?: string;
  ffName: string;
  ffUid: string;
  matchesPlayed: number;
  totalKills: number;
  totalWins: number;
  totalEarnings: number;
}): Promise<void> {
  const uid = params.uid && params.uid.trim() ? params.uid.trim() : generateId('lb');
  const ffName = cleanStr(params.ffName, 40) || 'Player';
  const ffUid = params.ffUid.replace(/[^0-9]/g, '').slice(0, 20) || '000000';
  try {
    await setDoc(doc(db, 'players_public', uid), {
      uid,
      ffName,
      ffUid,
      matchesPlayed: Math.max(0, Number(params.matchesPlayed) || 0),
      totalKills: Math.max(0, Number(params.totalKills) || 0),
      totalWins: Math.max(0, Number(params.totalWins) || 0),
      totalEarnings: Math.max(0, Number(params.totalEarnings) || 0),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `players_public/${uid}`);
  }
}

export async function adminDeleteLeaderboardPlayer(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'players_public', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `players_public/${uid}`);
  }
}

export async function adminSyncAllUsersToLeaderboard(): Promise<number> {
  const users = await adminFetchAllUsers();
  const batch = writeBatch(db);
  for (const u of users) {
    batch.set(
      doc(db, 'players_public', u.uid),
      {
        uid: u.uid,
        ffName: cleanStr(u.ffName || u.fullName, 40) || 'Player',
        ffUid: (u.ffUid || '').replace(/[^0-9]/g, '').slice(0, 20),
        totalKills: Math.max(0, u.totalKills || 0),
        totalWins: Math.max(0, u.totalWins || 0),
        totalEarnings: Math.max(0, u.winningBalance || 0),
        matchesPlayed: Math.max(0, u.matchesPlayed || 0),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  }
  try {
    await batch.commit();
    return users.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'players_public');
  }
}

export async function adminReplySupportTicket(params: {
  ticketId: string;
  adminReply: string;
  status: 'open' | 'resolved';
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'support_tickets', params.ticketId), {
      adminReply: cleanStr(params.adminReply, 500),
      status: params.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `support_tickets/${params.ticketId}`);
  }
}

export async function adminFetchAllUsers(): Promise<UserAccount[]> {
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserAccount);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function adminFetchAdminUids(): Promise<string[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => d.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function adminFetchPaymentVerifications(): Promise<PaymentVerification[]> {
  try {
    const snap = await getDocs(query(collection(db, 'payment_verifications'), limit(60)));
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentVerification, 'id'>) }));
    list.sort((a, b) => {
      const ta = (a.createdAt as { toMillis?: () => number } | null)?.toMillis?.() ?? 0;
      const tb = (b.createdAt as { toMillis?: () => number } | null)?.toMillis?.() ?? 0;
      return tb - ta;
    });
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payment_verifications');
  }
}

export async function adminAddPaymentVerifications(params: {
  entries: ParsedSmsPayment[];
  adminUid: string;
  pendingTransactions: WalletTransaction[];
}): Promise<{ added: number; autoMatched: number; skipped: number }> {
  let added = 0;
  let autoMatched = 0;
  let skipped = 0;

  for (const entry of params.entries) {
    const verifRef = doc(db, 'payment_verifications', entry.verifId);
    try {
      const alreadyApproved = params.pendingTransactions.some(
        (tx) =>
          tx.type === 'deposit' &&
          tx.status === 'approved' &&
          tx.gateway === entry.gateway &&
          normalizeTrxId(tx.trxId) === entry.trxId
      );
      if (alreadyApproved) {
        skipped += 1;
        continue;
      }

      const existingSnap = await getDoc(verifRef);
      if (existingSnap.exists()) {
        skipped += 1;
        continue;
      }

      await setDoc(verifRef, {
        verifId: entry.verifId,
        gateway: entry.gateway,
        trxId: entry.trxId,
        amount: entry.amount,
        senderNumber: cleanStr(entry.senderNumber, 30),
        rawSms: cleanStr(entry.rawSms, 400),
        status: 'unclaimed',
        claimedBy: '',
        claimedTxId: '',
        createdBy: params.adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      added += 1;

      const matchingPending = params.pendingTransactions.find(
        (tx) =>
          tx.type === 'deposit' &&
          tx.status === 'pending' &&
          tx.gateway === entry.gateway &&
          normalizeTrxId(tx.trxId) === entry.trxId &&
          Math.abs(tx.amount - entry.amount) <= 0.01
      );

      if (matchingPending) {
        const txRef = doc(db, 'transactions', matchingPending.id);
        const userRef = doc(db, 'users', matchingPending.userId);
        await runTransaction(db, async (tx) => {
          const [txSnap, userSnap] = await Promise.all([tx.get(txRef), tx.get(userRef)]);
          if (!txSnap.exists() || !userSnap.exists()) return;
          const currentTx = txSnap.data() as Omit<WalletTransaction, 'id'>;
          if (currentTx.status !== 'pending') return;
          const user = userSnap.data() as UserAccount;

          tx.update(userRef, {
            balance: Number((user.balance + entry.amount).toFixed(2)),
            totalDeposit: Number((user.totalDeposit + entry.amount).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
          tx.update(txRef, {
            status: 'approved',
            adminNote: 'অটো-ভেরিফাইড (SMS Match)',
            referenceId: entry.verifId,
            updatedAt: serverTimestamp(),
          });
          tx.update(verifRef, {
            status: 'claimed',
            claimedBy: matchingPending.userId,
            claimedTxId: matchingPending.id,
            updatedAt: serverTimestamp(),
          });
        });
        autoMatched += 1;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `payment_verifications/${entry.verifId}`);
    }
  }

  return { added, autoMatched, skipped };
}

export async function adminDeletePaymentVerification(verifId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'payment_verifications', verifId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `payment_verifications/${verifId}`);
  }
}

export async function adminSeedInitialData(adminUid: string): Promise<void> {
  const batch = writeBatch(db);

  batch.set(doc(db, 'app_settings', 'payment_config'), {
    ...DEFAULT_APP_SETTINGS,
    updatedAt: serverTimestamp(),
  });

  const now = Date.now();
  const sampleTournaments: Array<{
    id: string;
    title: string;
    gameMode: GameMode;
    map: GameMap;
    entryFee: number;
    perKillPrize: number;
    prizePool: number;
    maxSlots: number;
    matchTime: string;
    scheduledAt: string;
    rules: string;
  }> = [
    {
      id: 'stb_bermuda_solo_01',
      title: 'STB Daily Solo Cup #104',
      gameMode: 'BR Solo',
      map: 'Bermuda',
      entryFee: 20,
      perKillPrize: 10,
      prizePool: 800,
      maxSlots: 48,
      matchTime: 'আজ রাত ০৯:০০ মিনিট',
      scheduledAt: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
      rules: 'হ্যাক বা টিম-আপ সম্পূর্ণ নিষিদ্ধ। ম্যাচ শুরুর ১০ মিনিট আগে রুম আইডি দেওয়া হবে।',
    },
    {
      id: 'stb_cs_squad_02',
      title: 'STB Clash Squad 4v4 Showdown',
      gameMode: 'Clash Squad',
      map: 'Bermuda',
      entryFee: 100,
      perKillPrize: 0,
      prizePool: 180,
      maxSlots: 2,
      matchTime: 'আজ রাত ১০:০০ মিনিট',
      scheduledAt: new Date(now + 4 * 60 * 60 * 1000).toISOString(),
      rules: 'লিমিটেড অ্যামো নো, ক্যারেক্টার স্কিল অফ, গ্রেনেড ও ফ্ল্যাশব্যাং নিষিদ্ধ।',
    },
    {
      id: 'stb_purgatory_squad_03',
      title: 'STB Weekend Squad Rush',
      gameMode: 'BR Squad',
      map: 'Purgatory',
      entryFee: 80,
      perKillPrize: 15,
      prizePool: 1500,
      maxSlots: 12,
      matchTime: 'আগামীকাল বিকাল ০৫:০০ মিনিট',
      scheduledAt: new Date(now + 18 * 60 * 60 * 1000).toISOString(),
      rules: 'সকল প্লেয়ারের লেভেল ৪০+ হতে হবে। পিসি প্লেয়ার অনুমোদিত নয়।',
    },
    {
      id: 'stb_lonewolf_04',
      title: 'STB Free Entry Practice Room',
      gameMode: 'Lone Wolf',
      map: 'Alpine',
      entryFee: 0,
      perKillPrize: 5,
      prizePool: 50,
      maxSlots: 16,
      matchTime: 'আজ বিকাল ০৪:৩০ মিনিট',
      scheduledAt: new Date(now + 45 * 60 * 1000).toISOString(),
      rules: 'ফ্রি প্র্যাকটিস ম্যাচ! কোনো এন্ট্রি ফি নেই, উইনার পাবে বোনাস প্রাইজ।',
    },
  ];

  for (const t of sampleTournaments) {
    batch.set(doc(db, 'tournaments', t.id), {
      title: t.title,
      gameMode: t.gameMode,
      map: t.map,
      entryFee: t.entryFee,
      perKillPrize: t.perKillPrize,
      prizePool: t.prizePool,
      maxSlots: t.maxSlots,
      joinedSlots: 0,
      matchTime: t.matchTime,
      scheduledAt: t.scheduledAt,
      status: 'upcoming',
      rules: t.rules,
      hasRoomCredentials: false,
      winnerName: '',
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed_initial_data');
  }
}

export async function fetchUserRegisteredTournamentIds(userId: string): Promise<Record<string, TournamentRegistration>> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'transactions'),
        where('userId', '==', userId),
        where('type', '==', 'entry_fee'),
        limit(50)
      )
    );
    void snap;
    return {};
  } catch {
    return {};
  }
}
