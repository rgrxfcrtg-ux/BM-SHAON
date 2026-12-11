// Security Rules TDD Verification Matrix for STORM BREAKERS (STB)
// Verifies the Dirty Dozen adversarial payloads against Firestore Security Rules.

export interface DirtyDozenCase {
  id: number;
  name: string;
  targetPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedOutcome: 'PERMISSION_DENIED';
  enforcingRule: string;
}

export const dirtyDozenSecurityCases: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Minted Balance on Signup',
    targetPath: '/users/attackerUid',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'incoming().balance == 0 && incoming().winningBalance == 0',
  },
  {
    id: 2,
    name: 'Self-Credited Balance on Update',
    targetPath: '/users/attackerUid',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'incoming().balance <= existing().balance && incoming().winningBalance <= existing().winningBalance',
  },
  {
    id: 3,
    name: 'Self-Promotion to Admin',
    targetPath: '/admins/attackerUid',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'allow create: if isAdmin()',
  },
  {
    id: 4,
    name: 'Unverified Email Spoof',
    targetPath: '/tournaments/tourney1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'request.auth.token.email_verified == true',
  },
  {
    id: 5,
    name: 'Cross-User PII Read',
    targetPath: '/users/victimUid',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'isOwner(userId) || isAdmin()',
  },
  {
    id: 6,
    name: 'Unauthorized Room ID Leak',
    targetPath: '/tournaments/tourney1/secrets/room',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'isAdmin() || exists(.../registrations/$(request.auth.uid))',
  },
  {
    id: 7,
    name: 'Shadow Ghost Field Injection',
    targetPath: '/users/attackerUid',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'data.keys().hasOnly([...])',
  },
  {
    id: 8,
    name: 'Fake Deposit Auto-Approval',
    targetPath: '/transactions/txFake1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: "incoming().status == 'pending'",
  },
  {
    id: 9,
    name: 'Transaction Status Tampering',
    targetPath: '/transactions/txPending1',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'allow update: if isAdmin()',
  },
  {
    id: 10,
    name: 'Free Slot Overflow Join without Registration',
    targetPath: '/tournaments/tourney1',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'existsAfter(.../registrations/$(request.auth.uid))',
  },
  {
    id: 11,
    name: 'Kill & Prize Forgery on Registration',
    targetPath: '/tournaments/tourney1/registrations/attackerUid',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: 'incoming().kills == 0 && incoming().prizeWon == 0',
  },
  {
    id: 12,
    name: 'Resource Poisoning (1MB Title / Bad ID)',
    targetPath: '/tournaments/bad..id',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingRule: "isValidId(tournamentId) && data.title.size() <= 100",
  },
];
