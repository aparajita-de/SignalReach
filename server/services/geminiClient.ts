import { GoogleGenAI } from '@google/genai';

export class GeminiConfigError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, code = 'GEMINI_NOT_CONFIGURED', statusCode = 503) {
    super(message);
    this.name = 'GeminiConfigError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiConfigError(
      'GEMINI_API_KEY is not configured. Add your key in Settings > Secrets to run Stage 1 dossier extraction.'
    );
  }

  if (cachedClient && cachedApiKey === apiKey) {
    return cachedClient;
  }

  cachedClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  cachedApiKey = apiKey;

  return cachedClient;
}
