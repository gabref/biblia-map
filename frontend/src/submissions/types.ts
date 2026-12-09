export type SubmissionKind = 'person' | 'event' | 'place' | 'prophecy' | 'writing' | 'other';
export type Basis = 'scripture' | 'publication' | 'historical';
export type PublicState = 'received' | 'in_review' | 'needs_info' | 'accepted' | 'published' | 'rejected' | 'withdrawn';

export interface Challenge {
   algorithm: 'SHA-256';
   challenge: string;
   maxNumber: number;
   salt: string;
   signature: string;
}

export type PowSolution = Omit<Challenge, 'maxNumber'> & { number: number };

export interface SubmissionBody {
   kind: SubmissionKind;
   title: string;
   existingEntry?: string | null;
   claim: string;
   sources: { basis: Basis; citation: string; link?: string | null }[];
   reasoning?: string | null;
   credit: boolean;
   name?: string | null;
   email?: string | null;
   age16: boolean;
   licence: boolean;
   privacy: boolean;
   noticeVersion: string;
   licenceVersion: string;
   lang: 'en' | 'it';
   website?: string | null;
   pow: PowSolution;
}

export interface SubmitResult {
   reference: string;
   token: string;
}

export interface FieldError {
   field: string;
   code: string;
   max?: number;
}

export interface Receipt {
   reference: string;
   createdAt: string;
   title: string | null;
   kind: SubmissionKind;
   state: PublicState;
   rejectReason: string | null;
   questions: { at: string; author: 'owner' | 'contributor'; text: string }[];
   publishedEntries: string[];
   credit: { credited: boolean; name: string | null; proposedName: string | null };
   hasEmail: boolean;
}
