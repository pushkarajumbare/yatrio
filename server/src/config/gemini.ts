export const geminiModel = () => (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').replace(/^models\//, '');
export const geminiModelChain = () => {
  const fallbackStr = process.env.GEMINI_FALLBACK_MODELS !== undefined
    ? process.env.GEMINI_FALLBACK_MODELS
    : '';
  const fallbacks = fallbackStr.split(',').map(s => s.trim().replace(/^models\//, '')).filter(Boolean);
  return [...new Set([geminiModel(), ...fallbacks])];
};
export const geminiUrl = (method: 'generateContent' | 'streamGenerateContent' = 'generateContent') =>
  `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel()}:${method}` + (method === 'streamGenerateContent' ? '?alt=sse' : '');
export const geminiHeaders = () => ({ 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '' });
