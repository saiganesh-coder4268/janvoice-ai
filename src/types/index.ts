export type UserRole = "citizen" | "authority" | "mp" | "admin";
export type ComplaintStatus = "reported" | "under_review" | "assigned" | "resolved" | "flagged";
export type ComplaintCategory = "roads" | "water" | "health" | "sanitation" | "safety" | "electricity" | "other";
export type ComplaintSeverity = "critical" | "high" | "medium" | "low";
export type VoteType = "yes" | "no";
export type LocationSource = "gps" | "pin" | "search" | "manual";
export type CommunityDisplayMode = "full_name" | "first_initial" | "nickname" | "private";
export type ProfileSetupStatus = "complete" | "pending";

export interface User {
  uid: string;
  name: string;
  firstLoggedName?: string;
  email: string;
  role: UserRole;
  department?: string; // If authority
  ward?: string; // GVMC ward number
  preferredLanguage?: string;
  avatarId?: string;
  displayMode?: CommunityDisplayMode;
  publicName?: string;
  profileSetup?: ProfileSetupStatus;
  publicUsername?: string;
  isPublicProfile?: boolean;
  showActivityPublic?: boolean;
  contributionScore?: number;
  contributorLevel?: string;
  earnedAchievementIds?: string[];
  presentedAchievementIds?: string[];
  createdAt: Date;
}

export interface Complaint {
  id?: string; // Firestore document ID
  title: string;
  description: string;
  originalTranscript?: string; // Preserved verbatim voice transcript (never overwritten by user edits or translations)
  originalLanguage?: string;
  translatedText?: string;
  category: ComplaintCategory;
  severity: ComplaintSeverity;
  priorityScore: number;
  status: ComplaintStatus;
  archived?: boolean;
  deletedAt?: Date | string | null;
  idempotencyKey?: string;
  resolvedImageURLs?: string[];
  authorityNote?: string;
  location: {
    lat: number;
    lng: number;
    address: string;
    ward: string; // GVMC ward number
    accuracyMeters?: number;
    locationSource?: LocationSource;
    locationConfirmed?: boolean;
  };
  imageURLs: string[];
  voiceURL: string | null;
  createdBy: string; // uid
  authorName?: string;
  authorAvatarId?: string;
  authorPublicUsername?: string;
  assignedTo?: string; // uid
  createdAt: Date;
  updatedAt: Date;
}

export interface AIAnalysis {
  id?: string; // Usually matches complaintId
  complaintId: string;
  summary: string;
  keywords: string[];
  duplicateOf: string | null; // complaintId or null
  duplicateHint?: string | null;
  confidenceScore: number;
  recommendation: string;
  model?: string;
  ruleVersion?: string;
  isFallback?: boolean;
  completenessAssessment?: {
    hasSpecificLocation: boolean;
    hasActionableDescription: boolean;
    hasClearEvidence: boolean;
    qualityFlags: string[];
  };
  priorityBreakdown: {
    frequency: number;
    severity: number;
    infrastructure: number;
    wardPopulationTier: number;
    recurrence: number;
  };
}

export interface Resolution {
  id?: string;
  complaintId: string;
  beforeImage: string;
  afterImage: string;
  verificationStatus: "Verified" | "Needs Review" | "Not Resolved";
  confidence: number;
  aiExplanation: string;
  verifiedAt: Date;
}

export interface CommunityVote {
  id?: string;
  complaintId: string;
  userId: string;
  vote: VoteType;
  comment?: string;
  timestamp: Date;
}

export interface ContributorAppreciation {
  id?: string;
  targetUid: string;
  fromUid: string;
  createdAt: Date;
}

export type AppNotificationType =
  | "status_change"
  | "authority_update"
  | "appreciation"
  | "achievement";

export interface AppNotification {
  id: string;
  eventKey: string;
  recipientUid: string;
  type: AppNotificationType;
  title: string;
  message: string;
  complaintId?: string;
  badgeId?: string;
  actorUid?: string;
  read: boolean;
  readAt?: Date | string | null;
  createdAt: Date | string;
}

export interface DevelopmentRecommendation {
  id: string;
  title: string;
  reasoning: string[];
  supportingComplaintIds: string[];
  confidence: number;
  estimatedImpact: string;
  generatedAt: Date;
}

export interface WeeklySummary {
  id: string;
  weekOf: string;
  majorIssues: string[];
  topAreas: string[];
  recommendedActions: string[];
  generatedAt: Date;
}

export interface GVMCWard {
  wardNumber: string;
  wardName: string;
  localities: string[];
  population: number;
  densityTier: "Low" | "Medium" | "High";
  geoJsonRef?: string;
}
