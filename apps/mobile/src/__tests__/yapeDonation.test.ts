import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getYapeLaunchUrls, YAPE_DONATION_INFO } from '../utils/yapeDonationConfig';

describe('yapeDonationConfig', () => {
  it('exposes expected Yape recipient and phone metadata', () => {
    assert.equal(YAPE_DONATION_INFO.phoneNumber, '962970894');
    assert.equal(YAPE_DONATION_INFO.formattedPhoneNumber, '962 970 894');
    assert.equal(YAPE_DONATION_INFO.recipientName, 'Yarom Vargas');
    assert.equal(YAPE_DONATION_INFO.androidPackage, 'com.bcp.innovacxion.yapeapp');
  });

  it('returns Android package, deep link and Play Store fallback', () => {
    const plan = getYapeLaunchUrls('android');
    assert.equal(plan.androidPackage, YAPE_DONATION_INFO.androidPackage);
    assert.deepEqual(plan.appUrls, ['yape://']);
    assert.equal(plan.storeUrl, YAPE_DONATION_INFO.androidStoreUrl);
  });

  it('returns iOS deep link and App Store fallback', () => {
    const plan = getYapeLaunchUrls('ios');
    assert.equal(plan.androidPackage, null);
    assert.deepEqual(plan.appUrls, ['yape://']);
    assert.equal(plan.storeUrl, YAPE_DONATION_INFO.iosStoreUrl);
  });

  it('returns no app deep links on web', () => {
    const plan = getYapeLaunchUrls('web');
    assert.equal(plan.androidPackage, null);
    assert.deepEqual(plan.appUrls, []);
    assert.equal(plan.storeUrl, null);
  });
});
