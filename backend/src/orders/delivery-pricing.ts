import type { DeliveryPricing } from '../config.js';

export interface Point {
  latitude: number;
  longitude: number;
}

const EARTH_RADIUS_KM = 6371;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/**
 * Straight-line ("as the crow flies") distance between two map points, in km.
 * The Haversine formula treats the Earth as a sphere; over a city that is accurate to a few metres.
 */
export function haversineKm(a: Point, b: Point): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export type DeliveryQuote =
  | { ok: true; distanceMeters: number; deliveryFee: number; smallOrderFee: number; freeDelivery: boolean }
  | { ok: false; distanceMeters: number; maxKm: number };

/**
 * The delivery price for a basket, like delivery apps do it:
 * 1. estimate the road distance (straight line x road factor)
 * 2. base fee for the first km, then a fee per started km; refuse if too far
 * 3. small baskets pay a small-order fee; big baskets get free delivery
 */
export function priceDelivery(from: Point, to: Point, subtotal: number, rules: DeliveryPricing): DeliveryQuote {
  const roadKm = (haversineKm(from, to) * rules.roadFactorPercent) / 100;
  const distanceMeters = Math.round(roadKm * 1000);
  if (distanceMeters > rules.maxKm * 1000) return { ok: false, distanceMeters, maxKm: rules.maxKm };

  // Work in whole metres so rounding errors never add a kilometre.
  const extraKm = Math.max(0, Math.ceil((distanceMeters - rules.baseKm * 1000) / 1000));
  const distanceFee = rules.baseFee + extraKm * rules.perKmFee;
  const freeDelivery = subtotal >= rules.freeDeliveryThreshold;
  return {
    ok: true,
    distanceMeters,
    deliveryFee: freeDelivery ? 0 : distanceFee,
    smallOrderFee: subtotal < rules.smallOrderThreshold ? rules.smallOrderFee : 0,
    freeDelivery,
  };
}
