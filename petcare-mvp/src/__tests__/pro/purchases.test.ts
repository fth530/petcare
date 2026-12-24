import { Platform } from 'react-native';

const mockPurchases = {
  configure: jest.fn(),
  addCustomerInfoUpdateListener: jest.fn(),
  getOfferings: jest.fn(),
  getCustomerInfo: jest.fn(),
  purchasePackage: jest.fn(),
  restorePurchases: jest.fn(),
  logIn: jest.fn(),
};
jest.mock('react-native-purchases', () => ({ __esModule: true, default: mockPurchases }));

const pkg = (id: string, type: string, price: string) => ({
  identifier: id, packageType: type, product: { priceString: price, title: `Pro ${type}`, introPrice: null },
});
const info = (active: boolean, expirationDate: string | null = '2027-12-23T00:00:00Z') => ({
  entitlements: { active: active ? { pro: { isActive: true, expirationDate, willRenew: true } } : {} },
});

describe('purchases without store keys', () => {
  beforeEach(() => {
    jest.resetModules();
    delete process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY;
    delete process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
  });

  it('stays off, offers nothing and never grants Pro', async () => {
    const svc = require('../../services/PurchaseService');
    expect(svc.isPurchasesAvailable()).toBe(false);
    expect(svc.initPurchases()).toBe(false);
    expect(await svc.getProOffers()).toEqual([]);
    expect(await svc.purchasePro('$rc_annual')).toEqual({ status: 'unavailable' });
    expect(await svc.restorePro()).toBeNull();
    expect(mockPurchases.configure).not.toHaveBeenCalled();
  });
});

describe('RevenueCat Test Store key', () => {
  const g = globalThis as unknown as { __DEV__: boolean };
  const dev = g.__DEV__;
  beforeEach(() => { jest.resetModules(); jest.clearAllMocks(); Platform.OS = 'android'; process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY = 'test_abc123'; });
  afterEach(() => { g.__DEV__ = dev; delete process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY; });

  it('is used in a development build', () => {
    g.__DEV__ = true;
    const svc = require('../../services/PurchaseService');
    expect(svc.initPurchases()).toBe(true);
    expect(mockPurchases.configure).toHaveBeenCalledWith({ apiKey: 'test_abc123' });
  });

  it('is never used in a release build, where the SDK would crash on purpose', () => {
    g.__DEV__ = false;
    const svc = require('../../services/PurchaseService');
    expect(svc.initPurchases()).toBe(false);
    expect(mockPurchases.configure).not.toHaveBeenCalled();
  });
});

describe('purchases with a store key', () => {
  let svc: typeof import('../../services/PurchaseService');
  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    Platform.OS = 'ios';
    process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY = 'appl_test';
    svc = require('../../services/PurchaseService');
    expect(svc.initPurchases()).toBe(true);
  });
  afterEach(() => { delete process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY; });

  it('shows the store prices as given', async () => {
    mockPurchases.getOfferings.mockResolvedValue({ current: { availablePackages: [pkg('$rc_monthly', 'MONTHLY', '₺49,99'), pkg('$rc_annual', 'ANNUAL', '₺399,99')] } });
    const offers = await svc.getProOffers();
    expect(offers.map((o) => [o.period, o.priceString])).toEqual([['monthly', '₺49,99'], ['annual', '₺399,99']]);
  });

  it('turns Pro on only when the store reports the entitlement', async () => {
    mockPurchases.getOfferings.mockResolvedValue({ current: { availablePackages: [pkg('$rc_annual', 'ANNUAL', '$29.99')] } });
    await svc.getProOffers();
    mockPurchases.purchasePackage.mockResolvedValueOnce({ customerInfo: info(true) });
    expect(await svc.purchasePro('$rc_annual')).toMatchObject({ status: 'purchased', pro: { isPro: true, willRenew: true } });
    mockPurchases.purchasePackage.mockResolvedValueOnce({ customerInfo: info(false) });
    expect(await svc.purchasePro('$rc_annual')).toMatchObject({ status: 'purchased', pro: { isPro: false } });
  });

  it('reports a cancel, a pending payment and an error without granting Pro', async () => {
    mockPurchases.getOfferings.mockResolvedValue({ current: { availablePackages: [pkg('$rc_annual', 'ANNUAL', '$29.99')] } });
    await svc.getProOffers();
    mockPurchases.purchasePackage.mockRejectedValueOnce({ userCancelled: true, code: '1' });
    expect(await svc.purchasePro('$rc_annual')).toEqual({ status: 'cancelled' });
    mockPurchases.purchasePackage.mockRejectedValueOnce({ code: '20' });
    expect(await svc.purchasePro('$rc_annual')).toEqual({ status: 'pending' });
    mockPurchases.purchasePackage.mockRejectedValueOnce({ code: '5', message: 'store problem' });
    expect(await svc.purchasePro('$rc_annual')).toEqual({ status: 'error', message: 'store problem' });
    expect(await svc.purchasePro('unknown')).toEqual({ status: 'unavailable' });
  });

  it('ties the store customer to the app user so the server can see Pro', async () => {
    mockPurchases.logIn.mockResolvedValueOnce({ customerInfo: info(false), created: false });
    expect(await svc.linkPurchasesUser('user-uuid')).toBe(true);
    expect(mockPurchases.logIn).toHaveBeenCalledWith('user-uuid');
    mockPurchases.logIn.mockRejectedValueOnce(new Error('offline'));
    expect(await svc.linkPurchasesUser('user-uuid')).toBe(false);
  });

  it('restores from the store', async () => {
    mockPurchases.restorePurchases.mockResolvedValueOnce(info(true, null));
    expect(await svc.restorePro()).toEqual({ isPro: true, expiresAt: null, willRenew: true });
    mockPurchases.restorePurchases.mockRejectedValueOnce(new Error('offline'));
    expect(await svc.restorePro()).toBeNull();
  });
});
