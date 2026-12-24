import { Platform } from 'react-native';
import type { CustomerInfo, PurchasesPackage } from 'react-native-purchases';

/**
 * In-app purchases through RevenueCat (react-native-purchases), which talks to the App Store and
 * Google Play and checks receipts on its own servers, so the app needs no backend of its own.
 *
 * Everything here is off until the owner's public SDK keys are set at build time:
 *   EXPO_PUBLIC_REVENUECAT_IOS_KEY, EXPO_PUBLIC_REVENUECAT_ANDROID_KEY
 * Without a key (and always on web) nothing is configured, no offer is shown as buyable and Pro is
 * never granted. Pro is only ever granted from the store's answer: an active "pro" entitlement.
 */
export const PRO_ENTITLEMENT = 'pro';

export type ProPeriod = 'weekly' | 'monthly' | 'two_months' | 'three_months' | 'six_months' | 'annual' | 'lifetime' | 'other';

export interface ProOffer {
  id: string;
  /** The store's own price text, in the buyer's currency, e.g. "₺149,99". */
  priceString: string;
  period: ProPeriod;
  /** Store product title, shown as given. */
  title: string;
  /** Free trial or intro text from the store, if the product has one. */
  introPrice?: string;
}

export type PurchaseOutcome =
  | { status: 'purchased'; pro: ProStatus }
  | { status: 'cancelled' }
  | { status: 'pending' }
  | { status: 'unavailable' }
  | { status: 'error'; message: string };

export interface ProStatus {
  isPro: boolean;
  /** ISO date when the current period ends; null for lifetime or unknown. */
  expiresAt: string | null;
  willRenew: boolean;
}

type PurchasesModule = typeof import('react-native-purchases').default;

let purchases: PurchasesModule | null = null;
let configured = false;
const packages = new Map<string, PurchasesPackage>();

function apiKey(): string | null {
  const key = Platform.OS === 'ios'
    ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY
    : Platform.OS === 'android'
      ? process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY
      : undefined;
  if (!key || key.trim().length === 0) return null;
  // RevenueCat's Test Store key (test_...) only works in debug builds; the SDK crashes on purpose in a
  // release build. So it is used only while developing and never in a preview or store build.
  if (isTestStoreKey(key) && !isDevBuild()) return null;
  return key.trim();
}

export function isTestStoreKey(key: string): boolean {
  return key.trim().startsWith('test_');
}

function isDevBuild(): boolean {
  return typeof __DEV__ !== 'undefined' && __DEV__ === true;
}

export function isPurchasesAvailable(): boolean {
  return apiKey() !== null;
}

function load(): PurchasesModule | null {
  if (purchases) return purchases;
  try {
    // Loaded lazily so the web build and tests never touch the native module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    purchases = (require('react-native-purchases') as { default: PurchasesModule }).default;
  } catch {
    purchases = null;
  }
  return purchases;
}

/** Sets up the SDK once. Returns false when purchases can't be used in this build. */
export function initPurchases(onChange?: (status: ProStatus) => void): boolean {
  if (configured) return true;
  const key = apiKey();
  const P = key ? load() : null;
  if (!key || !P) return false;
  try {
    P.configure({ apiKey: key });
    if (onChange) P.addCustomerInfoUpdateListener((info) => onChange(statusFrom(info)));
    configured = true;
  } catch {
    configured = false;
  }
  return configured;
}

/**
 * Ties the store customer to the Supabase user id, so the server (which asks RevenueCat by that id)
 * knows who is Pro. A purchase made before this call moves over to the id.
 */
export async function linkPurchasesUser(userId: string): Promise<boolean> {
  const P = configured ? load() : null;
  if (!P || !userId) return false;
  try {
    await P.logIn(userId);
    return true;
  } catch {
    return false;
  }
}

export function statusFrom(info: CustomerInfo | null | undefined): ProStatus {
  const ent = info?.entitlements?.active?.[PRO_ENTITLEMENT];
  return {
    isPro: Boolean(ent?.isActive),
    expiresAt: ent?.expirationDate ?? null,
    willRenew: Boolean(ent?.willRenew),
  };
}

function periodOf(pkg: PurchasesPackage): ProPeriod {
  switch (pkg.packageType) {
    case 'WEEKLY': return 'weekly';
    case 'MONTHLY': return 'monthly';
    case 'TWO_MONTH': return 'two_months';
    case 'THREE_MONTH': return 'three_months';
    case 'SIX_MONTH': return 'six_months';
    case 'ANNUAL': return 'annual';
    case 'LIFETIME': return 'lifetime';
    default: return 'other';
  }
}

/** The current offering's packages, with prices exactly as the store gives them. */
export async function getProOffers(): Promise<ProOffer[]> {
  if (!configured || !purchases) return [];
  try {
    const offerings = await purchases.getOfferings();
    const list = offerings.current?.availablePackages ?? [];
    packages.clear();
    return list.map((pkg) => {
      packages.set(pkg.identifier, pkg);
      return {
        id: pkg.identifier,
        priceString: pkg.product.priceString,
        period: periodOf(pkg),
        title: pkg.product.title,
        introPrice: pkg.product.introPrice?.priceString,
      };
    });
  } catch {
    return [];
  }
}

export async function getProStatus(): Promise<ProStatus | null> {
  if (!configured || !purchases) return null;
  try {
    return statusFrom(await purchases.getCustomerInfo());
  } catch {
    return null;
  }
}

export async function purchasePro(offerId: string): Promise<PurchaseOutcome> {
  const pkg = packages.get(offerId);
  if (!configured || !purchases || !pkg) return { status: 'unavailable' };
  try {
    const { customerInfo } = await purchases.purchasePackage(pkg);
    return { status: 'purchased', pro: statusFrom(customerInfo) };
  } catch (e) {
    const err = e as { userCancelled?: boolean | null; code?: string; message?: string };
    if (err.userCancelled || err.code === 'PURCHASE_CANCELLED_ERROR' || err.code === '1') return { status: 'cancelled' };
    if (err.code === 'PAYMENT_PENDING_ERROR' || err.code === '20') return { status: 'pending' };
    return { status: 'error', message: err.message ?? '' };
  }
}

export async function restorePro(): Promise<ProStatus | null> {
  if (!configured || !purchases) return null;
  try {
    return statusFrom(await purchases.restorePurchases());
  } catch {
    return null;
  }
}

/** For tests only. */
export function __resetPurchasesForTests(): void {
  purchases = null;
  configured = false;
  packages.clear();
}
