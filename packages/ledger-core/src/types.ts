export interface SubjectRecord {
  id: string;
  identityCode: string;
  manageTokenHash: string;
  failedAttempts: number;
  lockedUntil: string | null;
  createdAt: string;
}

export interface StoredSubQuestion {
  id: string;
  pinRule: number;
  garbler: number | null;
  rawdata: string;
}

export interface ChallengeRecord {
  id: string;
  subjectId: string;
  mode: "B";
  requiredCount: number;
  status: "pending" | "consumed" | "expired";
  issuedAt: string;
  expiresAt: string;
  consumedAt: string | null;
}

export interface ChallengeItemRecord extends StoredSubQuestion {
  position: number;
}

export interface ChallengeWithItems extends ChallengeRecord {
  items: ChallengeItemRecord[];
}

export interface VerificationAttemptInput {
  challengeId: string;
  subjectId: string;
  submittedAt: string;
  passed: boolean;
  matchedCount: number;
  totalCount: number;
  reason: string | null;
  nextFailedAttempts: number;
  nextLockedUntil: string | null;
}
