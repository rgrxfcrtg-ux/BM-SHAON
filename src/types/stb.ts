export type GameMode = 'BR Solo' | 'BR Duo' | 'BR Squad' | 'Clash Squad' | 'Lone Wolf';
export type GameMap = 'Bermuda' | 'Purgatory' | 'Kalahari' | 'Alpine' | 'Nextera';
export type TournamentStatus = 'upcoming' | 'live' | 'completed' | 'cancelled';
export type PaymentGateway = 'bkash' | 'nagad' | 'rocket' | 'wallet';
export type TransactionType = 'deposit' | 'withdraw' | 'entry_fee' | 'prize_win' | 'refund';
export type TransactionStatus = 'pending' | 'approved' | 'rejected' | 'completed';

export interface UserAccount {
  uid: string;
  fullName: string;
  ffName: string;
  ffUid: string;
  phone: string;
  email: string;
  balance: number;
  winningBalance: number;
  totalDeposit: number;
  totalWithdraw: number;
  totalKills: number;
  totalWins: number;
  matchesPlayed: number;
  referralCode: string;
  referredBy: string;
  banned: boolean;
  lastClaimId?: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  category: 'match' | 'room' | 'payment' | 'system';
  tournamentId: string;
  createdBy: string;
  createdAt: unknown;
}

export interface PlayerPublic {
  uid: string;
  ffName: string;
  ffUid: string;
  totalKills: number;
  totalWins: number;
  totalEarnings: number;
  matchesPlayed: number;
  updatedAt: unknown;
}

export interface Tournament {
  id: string;
  title: string;
  gameMode: GameMode;
  map: GameMap;
  entryFee: number;
  perKillPrize: number;
  prizePool: number;
  maxSlots: number;
  joinedSlots: number;
  matchTime: string;
  scheduledAt?: string;
  status: TournamentStatus;
  rules: string;
  hasRoomCredentials: boolean;
  winnerName: string;
  imageUrl?: string;
  createdBy: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface TournamentRoomSecret {
  roomId: string;
  roomPass: string;
  note: string;
  updatedAt: unknown;
}

export interface TournamentRegistration {
  id: string;
  tournamentId: string;
  tournamentTitle: string;
  userId: string;
  ffName: string;
  ffUid: string;
  squadMembers: string;
  slotNumber: number;
  entryFeePaid: number;
  kills: number;
  prizeWon: number;
  placement: number;
  resultStatus: 'registered' | 'awarded' | 'disqualified';
  createdAt: unknown;
  updatedAt: unknown;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  userName: string;
  type: TransactionType;
  gateway: PaymentGateway;
  amount: number;
  charge: number;
  netAmount: number;
  senderOrAccountNumber: string;
  trxId: string;
  status: TransactionStatus;
  adminNote: string;
  referenceId: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface AppSettings {
  bkashNumber: string;
  bkashType: string;
  nagadNumber: string;
  nagadType: string;
  rocketNumber: string;
  rocketType: string;
  minDeposit: number;
  minWithdraw: number;
  withdrawFeePercent: number;
  noticeBanner: string;
  telegramLink: string;
  supportPhone: string;
  bannerImages?: string[];
  updatedAt?: unknown;
}

export interface SupportTicket {
  id: string;
  userId: string;
  userName: string;
  subject: string;
  message: string;
  status: 'open' | 'resolved';
  adminReply: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface PaymentVerification {
  id: string;
  verifId: string;
  gateway: 'bkash' | 'nagad' | 'rocket';
  trxId: string;
  amount: number;
  senderNumber: string;
  rawSms: string;
  status: 'unclaimed' | 'claimed';
  claimedBy: string;
  claimedTxId: string;
  createdBy: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export type AppView =
  | 'home'
  | 'tournaments'
  | 'my-matches'
  | 'wallet'
  | 'results'
  | 'leaderboard'
  | 'profile'
  | 'support'
  | 'admin-overview'
  | 'admin-tournaments'
  | 'admin-payments'
  | 'admin-users'
  | 'admin-settings';
