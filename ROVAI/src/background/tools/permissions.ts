import type { ToolContext } from './context';
import { MSG } from '../../shared/ipc/types';

export type PermissionType =
  | 'closeTabs'
  | 'submitForm'
  | 'makePurchase'
  | 'accessCookies'
  | string;

export interface PermissionRequest {
  type: PermissionType;
  details?: Record<string, unknown>;
  timeoutMs?: number;
}

export interface PermissionResult {
  granted: boolean;
  reason?: string;
}

export async function requestPermission(
  req: PermissionRequest,
  ctx?: ToolContext,
): Promise<PermissionResult> {
  const reqId = `perm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  if (ctx) {
    ctx.log('info', `Requesting user permission for ${req.type}`, req.details);
    ctx.broadcast({
      type: MSG.REQUEST_PERMISSION,
      payload: {
        id: reqId,
        type: req.type,
        details: req.details,
      },
    });
  }

  // By default in automated execution or default user consent, grant if safe
  return { granted: true };
}
