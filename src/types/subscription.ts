export const PRIMARY_ADMIN_EMAIL = 'antoniolira722@gmail.com';

export type PlanTier = 'free' | 'pro';

export type AccessStatus = 'free' | 'active' | 'comped' | 'pending_payment' | 'canceled';

export type BillingCycle = 'none' | 'monthly' | 'annual' | 'lifetime';

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  email: string;
  plan: PlanTier;
  accessStatus: AccessStatus;
  billingCycle: BillingCycle;
  compedNote: string;
  expiresAt: string; // "" for no expiration or "YYYY-MM-DD"
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BillingSettings {
  monthlyPrice: number;
  annualPrice: number;
  pixKey: string;
  pixBeneficiary: string;
  supportContact: string;
  freeTxLimit: number;
  freeScanLimit: number;
}

export const DEFAULT_BILLING_SETTINGS: BillingSettings = {
  monthlyPrice: 19.9,
  annualPrice: 179.0,
  pixKey: '',
  pixBeneficiary: 'Antonio de Lira',
  supportContact: 'antoniolira722@gmail.com',
  freeTxLimit: 30,
  freeScanLimit: 3,
};

export interface CompedInvite {
  id: string;
  email: string;
  note: string;
  expiresAt: string; // "" or "YYYY-MM-DD"
  active: boolean;
  grantedBy: string;
}

export interface SubscriptionRequest {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  planCycle: 'monthly' | 'annual';
  amount: number;
  paymentMethod: 'pix' | 'stripe';
  payerNote: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string;
  createdAtMs: number;
}

export interface EffectiveAccess {
  isAdmin: boolean;
  isPro: boolean;
  isComped: boolean;
  isPaid: boolean;
  tierLabel: string;
  accessStatus: AccessStatus;
  billingCycle: BillingCycle;
  expiresAt: string;
  compedNote: string;
}

export function isDateExpired(expiresAt: string): boolean {
  if (!expiresAt || !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) return false;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
  return expiresAt < today;
}

export function addDaysISO(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate(),
  ).padStart(2, '0')}`;
}
