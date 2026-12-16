// Unit tests for the delivery price (no database needed).
import { haversineKm, priceDelivery } from '../src/orders/delivery-pricing.js';
import type { DeliveryPricing } from '../src/config.js';

const rules: DeliveryPricing = {
  baseFee: 800,
  baseKm: 2,
  perKmFee: 150,
  maxKm: 15,
  roadFactorPercent: 100, // straight line, so distances are easy to check by hand
  smallOrderThreshold: 5000,
  smallOrderFee: 500,
  freeDeliveryThreshold: 30000,
};

// One degree of latitude is about 111.19 km on this sphere, so 0.009 degrees is about 1 km.
const origin = { latitude: -1.95, longitude: 30.06 };
const north = (km: number) => ({ latitude: origin.latitude + km / 111.195, longitude: origin.longitude });

describe('haversineKm', () => {
  it('is 0 for the same point and about 111 km for one degree of latitude', () => {
    expect(haversineKm(origin, origin)).toBe(0);
    expect(haversineKm({ latitude: 0, longitude: 30 }, { latitude: 1, longitude: 30 })).toBeCloseTo(111.19, 1);
  });

  it('measures Kigali Central to Simba Ruhengeri as roughly 70 km in a straight line', () => {
    const km = haversineKm({ latitude: -1.9441, longitude: 30.0619 }, { latitude: -1.4996, longitude: 29.6344 });
    expect(km).toBeGreaterThan(65);
    expect(km).toBeLessThan(72);
  });
});

describe('priceDelivery', () => {
  it('charges only the base fee within the first 2 km', () => {
    expect(priceDelivery(origin, north(1.5), 10000, rules)).toMatchObject({ ok: true, deliveryFee: 800, smallOrderFee: 0 });
    expect(priceDelivery(origin, north(2), 10000, rules)).toMatchObject({ deliveryFee: 800 });
  });

  it('adds 150 RWF per started extra km', () => {
    expect(priceDelivery(origin, north(2.1), 10000, rules)).toMatchObject({ deliveryFee: 950 });
    expect(priceDelivery(origin, north(5), 10000, rules)).toMatchObject({ deliveryFee: 1250 });
    expect(priceDelivery(origin, north(10), 10000, rules)).toMatchObject({ deliveryFee: 2000 });
  });

  it('applies the road factor before pricing', () => {
    // 4 km straight x 130% = 5.2 km by road -> base + 4 started km
    const quote = priceDelivery(origin, north(4), 10000, { ...rules, roadFactorPercent: 130 });
    expect(quote).toMatchObject({ ok: true, distanceMeters: 5200, deliveryFee: 800 + 4 * 150 });
  });

  it('refuses deliveries farther than the maximum', () => {
    expect(priceDelivery(origin, north(15.5), 10000, rules)).toMatchObject({ ok: false, maxKm: 15 });
    expect(priceDelivery(origin, north(14.9), 10000, rules)).toMatchObject({ ok: true });
  });

  it('adds the small-order fee below 5,000 RWF only', () => {
    expect(priceDelivery(origin, north(1), 4999, rules)).toMatchObject({ deliveryFee: 800, smallOrderFee: 500 });
    expect(priceDelivery(origin, north(1), 5000, rules)).toMatchObject({ smallOrderFee: 0 });
  });

  it('makes delivery free from 30,000 RWF, at any allowed distance', () => {
    expect(priceDelivery(origin, north(12), 29999, rules)).toMatchObject({ deliveryFee: 2300, freeDelivery: false });
    expect(priceDelivery(origin, north(12), 30000, rules)).toMatchObject({ deliveryFee: 0, smallOrderFee: 0, freeDelivery: true });
  });
});
