export interface AiStatus {
  available: boolean;
  reason: 'quota_daily' | 'overloaded' | 'config' | null;
  resetsAt?: string;
}

export function aiStatusMessage(status?: AiStatus): string {
  if (!status?.available && status?.reason === 'quota_daily') {
    const reset = status.resetsAt ? new Date(status.resetsAt).getTime() : NaN;
    const hours = Number.isFinite(reset) ? Math.max(1, Math.round((reset - Date.now()) / 3600000)) : undefined;
    return `Daily AI limit reached${hours ? `; it resets in about ${hours} h` : ''}. Plan edits you type still work.`;
  }
  if (status?.reason === 'config') return 'AI is not configured. Plan edits you type still work.';
  return 'AI is busy; retrying. Your plan edits still work.';
}
