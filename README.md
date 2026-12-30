# Prescription Reader

AI-powered prescription extraction system using Google Gemini vision models. Upload prescription images (handwritten or printed) and extract structured data including patient info, medications, dosages, and more.

## Features

- **Prescription Extraction**: Upload prescription images and extract structured medical data
- **Multi-Model Benchmarking**: Compare performance across Gemini models with real-time streaming results
- **Ground Truth Editing**: Correct AI outputs to build training datasets
- **Cost Tracking**: Monitor token usage and costs across models
- **Fine-tuning Export**: Export human-corrected data for model fine-tuning

## Quick Start

### Prerequisites
- Node.js 22 or newer
- Google Gemini API key
- Cloudflare account for deployment and remote resources

### Local Development

```bash
npm ci
cp .env.example .env
npm run db:local
npm run build
npx wrangler pages dev .svelte-kit/cloudflare
```

Set the Gemini key in the local environment file. Pages dev supplies local D1 and Queue bindings. For synchronous local extraction, set `PROCESSING_MODE=sync` in `.env`. Rebuild after source changes when using Pages dev. The Vite dev server alone does not provide the Cloudflare bindings.

## Architecture

### Tech Stack
- **Frontend**: SvelteKit 2 + Svelte 5
- **Backend**: SvelteKit server routes + Cloudflare Workers
- **Database**: Cloudflare D1 (SQLite)
- **AI**: Google Gemini API (vision models)
- **Storage**: Base64-encoded image chunks in Cloudflare D1
- **Deployment**: Cloudflare Pages

### Project Structure
```
src/
├── routes/                    # SvelteKit pages and API
│   ├── +page.svelte          # Home - prescription upload
│   ├── prescriptions/        # View/edit prescriptions
│   ├── benchmark/            # Model benchmarking
│   │   ├── +page.svelte      # Upload & list
│   │   ├── [id]/             # Detail & editor
│   │   ├── analysis/         # Charts & metrics
│   │   └── api/              # SSE streaming
│   ├── costs/                # Cost tracking
│   ├── settings/             # Configuration
│   └── finetune/             # Training data export
├── lib/
│   ├── server/               # Server modules
│   │   ├── ai.ts            # Gemini integration
│   │   ├── db.ts            # Database operations
│   │   ├── benchmark.ts     # Benchmark execution
│   │   └── loss.ts          # Loss calculation
│   └── *.svelte             # UI components
└── hooks.server.ts          # Auth middleware
```

## Usage

### Prescription Upload
1. Navigate to home page
2. Upload or drag-drop a prescription image
3. Select AI model (default: gemini-3.6-flash)
4. View extracted data with confidence scores

### Model Benchmarking
1. Go to `/benchmark`
2. Upload a prescription image
3. Watch real-time progress as all models process concurrently
4. View results with latency and token usage
5. Correct the driving model output to create ground truth
6. View analysis charts at `/benchmark/analysis`

### Analysis Dashboard
- **Bar Chart**: Average weighted loss per model
- **Heatmap**: Field-wise loss breakdown
- **Weight Sliders**: Adjust importance of each field (auto-normalizes to 100%)
- **Model Rankings**: Best model per field

## Cloudflare deployment

The production app runs on Cloudflare Pages. A separate Worker consumes the prescription queue. The medicine index is bundled with the application. D1 stores application records and base64-encoded chunks of uploaded prescriptions and benchmark images.

### One-time setup

Use Wrangler from the project after installing dependencies.

```bash
npx wrangler login
npx wrangler d1 create prescription-db
npx wrangler queues create prescription-generation
npx wrangler queues create prescription-generation-dlq
npx wrangler pages project create prescription-reader --production-branch main
```

The `prescription-db` D1 database, both queues and the `prescription-reader` Pages project have already been created for this workspace. Both initial and image-chunk migrations have been applied remotely. R2 is not required.

Prescription photos are resized in the browser to a maximum 2400-pixel edge and encoded as JPEG. Quality and dimensions are reduced as needed to keep the JPEG at or below 1,350,000 bytes. Each compressed image fits in one base64 D1 row. PDFs up to 10 MiB are stored in smaller base64 chunks without modification. Base64 adds roughly one third to the file size, and image storage counts toward the D1 database quota. Keep the original photo if fine handwriting needs a higher-resolution review.

Copy the D1 database ID returned by Wrangler into the `DB` binding in both `wrangler.jsonc` and `wrangler.processor.jsonc`. Both configurations must point to the same database. Adjust names in both files if using existing resources.

Configure `GEMINI_API_KEY` for the Pages project and the processor Worker. The processor can be deployed with `npm run deploy:processor` before setting its runtime value. Configure any application environment settings used by the existing deployment. Never commit environment files containing credentials.

Apply the database migrations and deploy.

```bash
npm run db:migrate
npm run deploy:processor
npm run deploy
```

### GitHub Actions

The workflow in `.github/workflows/cloudflare-pages.yml` checks pull requests and pushes. Pushes to `main` apply pending D1 migrations, deploy the processor, and deploy Pages after validation passes. It expects GitHub Actions secrets named `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Set these in the repository’s Actions secrets before the first deployment.

The workflow refuses to deploy while the D1 ID is a placeholder or an R2 binding is present. Runtime Gemini settings live in Cloudflare and are independent of the GitHub deployment secrets.

### Database changes and existing data

Add numbered SQL migrations in `migrations/`. Run `npm run db:local` to apply them locally and `npm run db:migrate` for the configured remote database. The initial migration creates a new D1 database schema. It does not transfer existing Neon records or files. Existing production data must be exported, converted and imported separately before switching traffic.

### Available Models
- `gemini-3.6-flash` (default, driving model)
- `gemini-3.5-flash`
- `gemini-3.5-flash-lite`
- `gemini-3.1-flash-lite`
- `gemini-2.5-flash`

## Extracted Data Schema

```typescript
interface PrescriptionData {
  patient: {
    name: string | null;
    age: string | null;
    sex: 'M' | 'F' | null;
    identifier: string | null;
  };
  prescriber: string | null;
  prescriptionDate: string | null;
  diagnosis: string | null;
  medications: Array<{
    name: string;
    strength: string | null;
    dosage: string | null;
    frequency: string | null;
    duration: string | null;
    route: string | null;
    quantity: string | null;
    instructions: string | null;
    confidence: number;
  }>;
  instructions: string[];
  otherFindings: string[];
  uncertainFields: string[];
  schemaVersion: '0.1';
  reviewRequired: boolean;
}
```

## API Reference

### Benchmark Streaming API
```
POST /benchmark/api/create
Content-Type: application/json
{
  "imageBase64": "...",
  "thumbnailBase64": "...",
  "mimeType": "image/jpeg",
  "originalResolution": "1920x1080",
  "storedResolution": "1024x768"
}
Response: { "benchmarkId": 123, "models": ["gemini-3.6-flash", ...] }

GET /benchmark/api/run/[id]
Response: Server-Sent Events
  data: {"type":"model_start","model":"gemini-3.6-flash"}
  data: {"type":"model_complete","model":"gemini-3.6-flash","success":true,"latencyMs":1234}
  data: {"type":"complete","benchmarkId":123}
```

### Medicine Autocomplete
```
GET /api/medicines/search?q=para
Response: [{"brand_name":"Paracetamol","strength":"500mg"}, ...]

GET /api/medicines/strengths?brand=Paracetamol
Response: [{"strength":"500mg"}, {"strength":"650mg"}, ...]
```

## Development

### Commands
```bash
npm run dev      # Start dev server
npm run build    # Production build
npm run check    # Type checking
npm run db:local  # Apply local D1 migrations
```

### Database Changes
Add a numbered SQLite migration in `migrations/` and test it locally before applying it remotely.

Apply D1 migrations with `npm run db:migrate`.

### Adding a New Model
1. Add to `MODELS` in `src/lib/server/config.ts`
2. Add pricing in a new D1 migration
3. Run `npm run db:local` to test the migration

## Known Issues & Solutions

### Form Submission Race Condition
Svelte reactivity may not update hidden input values before `requestSubmit()`. Use `fetch()` instead:
```javascript
// Use this pattern
const response = await fetch('/endpoint', {
  method: 'POST',
  body: new URLSearchParams({ data: JSON.stringify(data) })
});
```

### Charts Not Updating
Ensure Svelte tracks dependencies explicitly:
```javascript
$: chartData = (() => {
  const w = weights; // Explicit dependency
  return data.map(d => /* calculation using w */);
})();
```

## License

Private - DeshiCode

## Support

For issues, contact the development team or open an issue in the repository.
