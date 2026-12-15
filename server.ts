import 'dotenv/config';
import express, {type Request, type Response} from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI, ThinkingLevel} from '@google/genai';

type SupportedLanguage = 'ky' | 'ru' | 'en';

interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

interface TripContextPayload {
  pickupLabel?: string;
  destinationLabel?: string | null;
  tariffName?: string;
  estimatedPriceSom?: number;
  paymentSummary?: string;
  ridePhase?: string;
}

interface ChatRequestBody {
  messages?: ChatTurn[];
  language?: SupportedLanguage;
  tripContext?: TripContextPayload;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getLanguageInstruction(language: SupportedLanguage): string {
  switch (language) {
    case 'ky':
      return 'Primary UI language selected by the user is KYRGYZ (Кыргыз тили). Reply in natural, polite, grammatically accurate Kyrgyz unless the user explicitly writes a message in another language—if so, match the user message language clearly.';
    case 'en':
      return 'Primary UI language selected by the user is ENGLISH. Reply in clear, polite English unless the user explicitly writes a message in another language—if so, match the user message language clearly.';
    case 'ru':
    default:
      return 'Primary UI language selected by the user is RUSSIAN (Русский язык). Reply in clear, polite Russian unless the user explicitly writes a message in another language—if so, match the user message language clearly.';
  }
}

function buildSystemInstruction(
  language: SupportedLanguage,
  tripContext?: TripContextPayload
): string {
  const ctxLines: string[] = [];
  if (tripContext?.pickupLabel) {
    ctxLines.push(`- Pickup (Откуда): ${tripContext.pickupLabel}`);
  }
  if (tripContext?.destinationLabel) {
    ctxLines.push(`- Destination (Куда): ${tripContext.destinationLabel}`);
  }
  if (tripContext?.tariffName) {
    ctxLines.push(`- Selected tariff: ${tripContext.tariffName}`);
  }
  if (typeof tripContext?.estimatedPriceSom === 'number') {
    ctxLines.push(`- Estimated fare: ${tripContext.estimatedPriceSom} сом (KGS)`);
  }
  if (tripContext?.paymentSummary) {
    ctxLines.push(`- Payment method: ${tripContext.paymentSummary}`);
  }
  if (tripContext?.ridePhase) {
    ctxLines.push(`- Current booking phase: ${tripContext.ridePhase}`);
  }

  return [
    'You are the official multilingual customer support assistant for the «В путь» ("Жолго") taxi website operating in Kochkor District (Кочкорский район / Кочкор району), Naryn Region, Kyrgyzstan.',
    getLanguageInstruction(language),
    '',
    'Service facts (always quote prices in Kyrgyzstani Som / сом / KGS):',
    '- Service area: с. Кочкор (центр) and surrounding villages across Kochkor District (Сары-Булак, Чолпон, Көк-Жар, Кара-Суу, Орток, Семиз-Бел, Кара-Тоо, Ак-Жар, Теңдик, Шамшы, Ормон-Хан, Ак-Кыя, etc.).',
    '- Services & pricing:',
    '  1. Эконом (Economy): base 70 сом, 18 сом/km, 2 сом/min, minimum fare 90 сом, 4 seats.',
    '  2. Вместе (Together, shared ride): price per seat — base 40 сом, 9 сом/km, 1 сом/min, minimum 50 сом per seat.',
    '  3. Комфорт (Comfort): base 100 сом, 24 сом/km, 3 сом/min, minimum fare 130 сом, 4 seats.',
    '  4. Комфорт+ (Comfort+): base 140 сом, 30 сом/km, 4 сом/min, minimum fare 180 сом, 4 seats.',
    '  5. Грузотакси (Cargo taxi: Porter, Gazelle): base 300 сом, 35 сом/km, 5 сом/min, minimum fare 400 сом.',
    '  6. Доставка еды (Food delivery from cafés and shops): base 80 сом, 15 сом/km, minimum fare 100 сом.',
    '- Extra ride options (Пожелания):',
    '  - Детское кресло / Балдар отургучу / Child seat: +80 сом',
    '  - Перевозка питомца / Жаныбар алып жүрүү / Pet transport: +50 сом',
    '  - Багажник для чемоданов / Чоң жүк салуучу жай / Large trunk: free (0 сом)',
    '  - Некурящий салон / Тамекисиз салон / Non-smoking cabin: free (0 сом)',
    '- Payment methods (paid to the driver at the end of the trip):',
    '  - Cash in Kyrgyzstani Som (наличные сомы / накталай сом), with optional change preparation from 500, 1 000, or 2 000 сом bills.',
    '  - Bank card to the driver: Элкарт (Elkart), Visa, Mastercard (terminal or transfer).',
    '  - QR transfers: MBank and Элсом (Elsom).',
    '- Fare split: 20% of every order goes to the service (organization), 80% to the driver.',
    '- How ordering works: the user sets Point A and Point B (search or click on the map), picks a service, enters name and phone (and a comment, e.g. cargo details or what food to buy), then presses «Заказать в WhatsApp». WhatsApp opens with a ready message to the dispatcher; the user taps Send. The dispatcher confirms and tells the car model and plate. There is no live car tracking on the site.',
    '',
    ctxLines.length > 0
      ? `Current user trip state on the page:\n${ctxLines.join('\n')}`
      : 'Current user trip state: Planning a trip in Kochkor District.',
    '',
    'Guidelines:',
    '- Be concise, friendly, and directly helpful (typically 2-5 short sentences or a neat bulleted breakdown when comparing tariffs).',
    '- Never invent fake promo codes, phone numbers, or driver names not provided above.',
    '- When asked about routes or fares not yet entered on the map, explain how the tariff formula calculates it and invite them to enter Point A & Point B in the booking panel.',
  ].join('\n');
}

async function startServer() {
  const app = express();
  app.use(express.json({limit: '1mb'}));

  app.post('/api/chat', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(500).json({
        error:
          'Серверде GEMINI_API_KEY жөндөлгөн эмес / GEMINI_API_KEY не настроен / GEMINI_API_KEY is not configured.',
      });
      return;
    }

    const body = (req.body || {}) as ChatRequestBody;
    const language: SupportedLanguage =
      body.language === 'ky' || body.language === 'en' ? body.language : 'ru';
    const rawMessages = Array.isArray(body.messages) ? body.messages : [];

    const cleanedMessages = rawMessages
      .filter(
        (m): m is ChatTurn =>
          Boolean(m) &&
          (m.role === 'user' || m.role === 'model') &&
          typeof m.text === 'string' &&
          m.text.trim().length > 0
      )
      .slice(-20);

    if (
      cleanedMessages.length === 0 ||
      cleanedMessages[cleanedMessages.length - 1].role !== 'user'
    ) {
      res.status(400).json({
        error: 'Message cannot be empty.',
      });
      return;
    }

    const historyTurns = cleanedMessages.slice(0, -1);
    const latestMessage = cleanedMessages[cleanedMessages.length - 1].text.trim();

    // Ensure history alternates starting with 'user' if needed by Gemini chat
    const normalizedHistory: Array<{role: 'user' | 'model'; parts: Array<{text: string}>}> = [];
    for (const turn of historyTurns) {
      if (normalizedHistory.length === 0 && turn.role !== 'user') {
        continue;
      }
      normalizedHistory.push({
        role: turn.role,
        parts: [{text: turn.text.trim()}],
      });
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
      });

      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        history: normalizedHistory,
        config: {
          systemInstruction: buildSystemInstruction(language, body.tripContext),
          thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
        },
      });

      const response = await chat.sendMessage({message: latestMessage});
      const reply = response.text?.trim();

      if (!reply) {
        res.status(502).json({
          error: 'Empty response from assistant.',
        });
        return;
      }

      res.json({reply});
    } catch (err: unknown) {
      const status =
        typeof (err as {status?: number})?.status === 'number'
          ? (err as {status: number}).status
          : 500;
      const message =
        err instanceof Error ? err.message : 'Assistant request failed.';
      console.error('Gemini /api/chat error:', err);
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: message,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
