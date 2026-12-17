// Friendly names for the API's types. They come from docs/api/openapi.yaml
// (`npm run api:types` regenerates lib/api/schema.d.ts), so the frontend and the API cannot disagree.
import type { Schemas } from './client';

export type User = Schemas['User'];
export type Role = Schemas['Role'];
export type Product = Schemas['Product'];
export type Category = Schemas['Category'];
export type Branch = Schemas['Branch'];
export type Address = Schemas['Address'];
export type AddressInput = Schemas['AddressInput'];
export type Cart = Schemas['Cart'];
export type CartLine = Cart['items'][number];
export type Order = Schemas['Order'];
export type OrderSummary = Schemas['OrderSummary'];
export type OrderStatus = Schemas['OrderStatus'];
export type CheckoutQuote = Schemas['CheckoutQuote'];
export type CheckoutRequest = Schemas['CheckoutRequest'];
export type AuthTokens = Schemas['AuthTokens'];

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}
