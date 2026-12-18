export type PendingAuthActionType =
  | 'save_trip'
  | 'share_trip'
  | 'invite_friends'
  | 'save_budget'
  | 'save_vote'
  | 'save_preferences';

export interface PendingAuthAction {
  returnTo: string;
  actionType: PendingAuthActionType;
  label: string;
  payload?: any;
  createdAt: string;
}

const STORAGE_KEY = 'yatrio_pending_auth_action';

export function setPendingAuthAction(action: Omit<PendingAuthAction, 'createdAt'>): void {
  try {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...action, createdAt: new Date().toISOString() })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function getPendingAuthAction(): PendingAuthAction | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PendingAuthAction) : null;
  } catch {
    return null;
  }
}

export function clearPendingAuthAction(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
