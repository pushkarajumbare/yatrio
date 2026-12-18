/**
 * Yatrio Observability & Security Logger
 * Provides structured logging with strict key redaction and prompt-injection sanitization.
 */

const KEY_PATTERNS = [
  /AIza[0-9A-Za-z-_]{35}/g,
  /(?:key|apiKey|token|secret|password)=([a-zA-Z0-9_\-\.]+)/gi,
  /(?:Bearer\s+)([a-zA-Z0-9_\-\.]+)/gi,
  /(?:x-goog-api-key['"]?\s*:\s*['"])([^'"]+)(['"])/gi
];

/**
 * Recursively redacts sensitive keys, tokens, and authorization strings from any data structure
 */
export function redactSecrets<T>(data: T): T {
  if (data === null || data === undefined) return data;
  if (typeof data === 'string') {
    let result: string = data;
    // Redact Google API keys
    result = result.replace(/AIza[0-9A-Za-z-_]{35}/g, '[REDACTED_API_KEY]');
    // Redact key=... parameters
    result = result.replace(/([?&](?:apiKey|key|token|auth)=)[^\s&]+/gi, '$1[REDACTED]');
    // Redact bearer tokens
    result = result.replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED_TOKEN]');
    return result as unknown as T;
  }
  if (Array.isArray(data)) {
    return data.map(item => redactSecrets(item)) as unknown as T;
  }
  if (typeof data === 'object') {
    const copy: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      const lowerKey = key.toLowerCase();
      const isNumericTokenCount = (lowerKey === 'prompttokens' || lowerKey === 'outputtokens') && (typeof value === 'number' || value == null);
      if (
        (!isNumericTokenCount && lowerKey.includes('key')) || 
        lowerKey.includes('secret') || 
        lowerKey.includes('password') || 
        lowerKey.includes('credential') || 
        (!isNumericTokenCount && lowerKey.includes('token')) || 
        lowerKey.includes('auth') || 
        lowerKey.includes('cookie')
      ) {
        copy[key] = '[REDACTED]';
      } else {
        copy[key] = redactSecrets(value);
      }
    }
    return copy as T;
  }
  return data;
}

/**
 * Sanitizes external or user-provided text before embedding into system context or prompts.
 * Strips prompt-injection patterns, control characters, and truncates to safe length.
 */
export function sanitizeInput(text: string, maxLength = 2000): string {
  if (!text || typeof text !== 'string') return '';
  let clean = text.normalize('NFKC');
  
  // Neutralize common prompt injection directives
  const injectionPatterns = [
    /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/gi,
    /system\s*prompt/gi,
    /you\s+are\s+now\s+in\s+developer\s+mode/gi,
    /jailbreak/gi,
    /disregard\s+(the\s+)?rules/gi,
    /new\s+system\s+directive/gi
  ];

  for (const pattern of injectionPatterns) {
    clean = clean.replace(pattern, '[filtered]');
  }

  // Remove potential terminal escape codes / non-printable control characters (except common whitespace)
  clean = clean.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

  return clean.slice(0, maxLength).trim();
}

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogContext {
  requestId?: string;
  stage?: string;
  provider?: string;
  latencyMs?: number;
  status?: number | string;
  code?: string | number;
  [key: string]: any;
}

function formatLog(level: LogLevel, message: string, context?: LogContext): string {
  const timestamp = new Date().toISOString();
  const safeContext = context ? redactSecrets(context) : undefined;
  const safeMessage = redactSecrets(message);
  return JSON.stringify({
    timestamp,
    level,
    message: safeMessage,
    ...safeContext
  });
}

export const logger = {
  debug(message: string, context?: LogContext) {
    if (process.env.NODE_ENV === 'development') {
      console.debug(formatLog('debug', message, context));
    }
  },
  info(message: string, context?: LogContext) {
    console.log(formatLog('info', message, context));
  },
  warn(message: string, context?: LogContext) {
    console.warn(formatLog('warn', message, context));
  },
  error(message: string, context?: LogContext) {
    console.error(formatLog('error', message, context));
  }
};
