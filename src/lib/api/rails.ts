/**
 * Sovereign payment rail status (`GET /api/v1/rails/status`) — which payment
 * rails are enabled on the host (fiat, onchain, lightning, liquid, paynym,
 * nostr) plus the current CAD-per-BTC rate used for quoting.
 */

import { apiFetch } from './client';
import { getToken } from './token';

export interface RailInfo {
  enabled: boolean;
  label?: string;
}

export interface RailsStatus {
  rails: Record<string, RailInfo>;
  cadPerBtc: number;
}

/**
 * Sample CAD-per-BTC figure used when no host is connected.
 * Tiles read it through `cad-rate.ts`, which also applies the host rate from
 * /api/v1/rails/status. This is a sample, not a market quote.
 */
export const DEMO_CAD_PER_BTC = 96_500;

export async function fetchRailsStatus(): Promise<RailsStatus> {
  return apiFetch<RailsStatus>('/api/v1/rails/status', { token: getToken() });
}
