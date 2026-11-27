/**
 * Payload-First Security TDD specification for Firestore rules verification.
 * Verifies that all 12 adversarial "Dirty Dozen" payloads are rejected by firestore.rules.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'create' | 'update' | 'get' | 'list';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unverified Email Spoof',
    operation: 'create',
    path: 'rooms/FMN101',
    auth: { uid: 'hostA', email_verified: false },
    payload: { roomId: 'FMN101', hostUid: 'hostA', status: 'lobby' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Identity Spoofing on Room Create',
    operation: 'create',
    path: 'rooms/FMN102',
    auth: { uid: 'attacker', email_verified: true },
    payload: { roomId: 'FMN102', hostUid: 'victimHost', status: 'lobby' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Room Create',
    operation: 'create',
    path: 'rooms/FMN103',
    auth: { uid: 'hostA', email_verified: true },
    payload: { roomId: 'FMN103', hostUid: 'hostA', isVerified: true, status: 'lobby' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Non-Host Room Status Hijack',
    operation: 'update',
    path: 'rooms/FMN101',
    auth: { uid: 'playerB', email_verified: true },
    payload: { status: 'reveal' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Terminal State Mutation After Finished',
    operation: 'update',
    path: 'rooms/FMN999',
    auth: { uid: 'hostA', email_verified: true },
    payload: { status: 'lobby' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Path Variable ID Poisoning',
    operation: 'create',
    path: 'rooms/invalid_room_code_1234567890',
    auth: { uid: 'hostA', email_verified: true },
    payload: { roomId: 'invalid_room_code_1234567890', hostUid: 'hostA' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Self-Assigned Host Escalation',
    operation: 'create',
    path: 'rooms/FMN101/players/playerB',
    auth: { uid: 'playerB', email_verified: true },
    payload: { uid: 'playerB', roomId: 'FMN101', isHost: true, score: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Pre-Loaded Score Cheat on Join',
    operation: 'create',
    path: 'rooms/FMN101/players/playerB',
    auth: { uid: 'playerB', email_verified: true },
    payload: { uid: 'playerB', roomId: 'FMN101', isHost: false, score: 9999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Score Inflation Value Poisoning',
    operation: 'update',
    path: 'rooms/FMN101/players/playerB',
    auth: { uid: 'playerB', email_verified: true },
    payload: { score: 50000, correctCount: 1, streak: 1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: 'rooms/FMN101/submissions/0_playerB',
    auth: { uid: 'playerB', email_verified: true },
    payload: { roomId: 'FMN101', uid: 'playerB', roundIndex: 0, submittedAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Post-Reveal Late Submission',
    operation: 'create',
    path: 'rooms/FMN101/submissions/0_playerB',
    auth: { uid: 'playerB', email_verified: true },
    payload: { roomId: 'FMN101', uid: 'playerB', roundIndex: 0, isCorrect: true, pointsAwarded: 800 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Points Awarded on Incorrect Submission',
    operation: 'create',
    path: 'rooms/FMN101/submissions/0_playerB',
    auth: { uid: 'playerB', email_verified: true },
    payload: { roomId: 'FMN101', uid: 'playerB', roundIndex: 0, isCorrect: false, pointsAwarded: 950 },
    expected: 'PERMISSION_DENIED',
  },
];
