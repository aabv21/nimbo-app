// An Edge Function's error answer, read by its shape: on the phone supabase-js hands back expo/fetch's own response
// class, which is never `instanceof Response`, so a class check missed every status there.
import { FunctionsHttpError } from '@supabase/supabase-js';

import { isRecord } from './guards';

export interface FunctionResponse {
  status: number;
  json: () => Promise<unknown>;
}

/** The response a `FunctionsHttpError` carries, or null for any other error. */
export function functionResponse(error: unknown): FunctionResponse | null {
  if (!(error instanceof FunctionsHttpError)) return null;
  const context: unknown = error.context;
  if (!isRecord(context) || typeof context.status !== 'number' || typeof context.json !== 'function') return null;
  return context as unknown as FunctionResponse;
}
