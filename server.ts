import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // 1. Chat With Your Stock Market Scanner (Natural Language -> Chartink Rules)
  app.post('/api/ai/build-scanner', async (req, res) => {
    try {
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      if (!prompt) {
        res.status(400).json({ error: 'Please enter a scanner description.' });
        return;
      }

      const ai = getGeminiClient();
      const systemInstruction = `You are a quantitative NSE stock market screener architect for an Indian equities & F&O platform (like Chartink.com).
Convert the user's natural-language trading scan request into structured multi-timeframe scanner rules.

Allowed values:
- universe: "NIFTY 50", "NIFTY 200", or "F&O"
- matchMode: "ALL" (AND) or "ANY" (OR)
- category: "Bullish", "Bearish", "Intraday", "Multi-TF", "Volume", or "AI Custom"
- timeframe: "2m", "5m", "15m", "1h", or "1D"
- operands (for left and rightIndicator):
  "close", "open", "high", "low", "rsi14", "macdLine", "macdSignal", "macdHist", "ema20", "ema50", "vwap", "supertrend", "volume", "avgVol20", "relVol", "gapPct", "changePct"
- operator: ">", "<", ">=", "<=", "crosses_above", "crosses_below"
- rightType: "indicator" or "number"

Guidelines:
- For "MACD bullish crossover", use left="macdLine", operator="crosses_above" or ">" (use ">" when user asks for confirmed alignment across multiple timeframes, or "crosses_above" on the entry timeframe and ">" on higher confirmation timeframes), rightType="indicator", rightIndicator="macdSignal".
- For "volume above average" or "volume surge", use left="relVol", operator=">", rightType="number", rightValue=1.2 (or 1.5 for surge), OR left="volume", operator=">", rightType="indicator", rightIndicator="avgVol20", rightMultiplier=1.2.
- Always produce 2 to 6 practical rules that faithfully match the user's request.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Create a stock scanner for: "${prompt}"`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              description: { type: Type.STRING },
              universe: { type: Type.STRING },
              matchMode: { type: Type.STRING },
              category: { type: Type.STRING },
              explanation: { type: Type.STRING },
              rules: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    timeframe: { type: Type.STRING },
                    left: { type: Type.STRING },
                    operator: { type: Type.STRING },
                    rightType: { type: Type.STRING },
                    rightIndicator: { type: Type.STRING },
                    rightMultiplier: { type: Type.NUMBER },
                    rightValue: { type: Type.NUMBER },
                  },
                  required: ['timeframe', 'left', 'operator', 'rightType'],
                },
              },
            },
            required: ['name', 'description', 'universe', 'matchMode', 'category', 'explanation', 'rules'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to build AI scanner.';
      console.error('AI build-scanner error:', err);
      res.status(500).json({ error: message });
    }
  });

  // 2. AI Stock Prediction & Technical Analysis
  app.post('/api/ai/analyze-stock', async (req, res) => {
    try {
      const payload = req.body;
      if (!payload || !payload.symbol) {
        res.status(400).json({ error: 'Stock technical snapshot is required.' });
        return;
      }

      const ai = getGeminiClient();
      const systemInstruction = `You are a disciplined NSE institutional equity & intraday derivatives analyst.
Analyze the provided technical snapshot, multi-timeframe indicators, volume intelligence, support/resistance zones, and historical breakout statistics.
Never guarantee profits. Present probabilistic, evidence-based technical assessment with clear invalidation/stop-loss discipline.
Ensure suggestedEntry, suggestedStopLoss, and suggestedTarget are realistic INR prices grounded directly in the stock's current price and support/resistance levels.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze this NSE stock snapshot and provide a structured trading intelligence report:\n${JSON.stringify(payload, null, 2)}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              symbol: { type: Type.STRING },
              outlook: { type: Type.STRING },
              confidenceLabel: { type: Type.STRING },
              momentumSummary: { type: Type.STRING },
              trendDirection: { type: Type.STRING },
              keySupport: { type: Type.NUMBER },
              keyResistance: { type: Type.NUMBER },
              breakoutAssessment: { type: Type.STRING },
              falseBreakoutRisk: { type: Type.STRING },
              suggestedEntry: { type: Type.NUMBER },
              suggestedStopLoss: { type: Type.NUMBER },
              suggestedTarget: { type: Type.NUMBER },
              riskNote: { type: Type.STRING },
            },
            required: [
              'symbol',
              'outlook',
              'confidenceLabel',
              'momentumSummary',
              'trendDirection',
              'keySupport',
              'keyResistance',
              'breakoutAssessment',
              'falseBreakoutRisk',
              'suggestedEntry',
              'suggestedStopLoss',
              'suggestedTarget',
              'riskNote',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to analyze stock.';
      console.error('AI analyze-stock error:', err);
      res.status(500).json({ error: message });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ChartPulse server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
