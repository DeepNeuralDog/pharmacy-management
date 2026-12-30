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
- Node.js 18+
- PostgreSQL database (Neon recommended)
- Google Gemini API key
- Cloudflare account (for deployment)

### Local Development

1. **Clone and install**
   ```bash
   git clone <repo-url>
   cd prescription-reader
   npm install
   ```

2. **Set up environment**
   ```bash
   cp .env.example .env
   ```
   
   Edit `.env`:
   ```
   DATABASE_URL=postgresql://user:password@host/database?sslmode=require
   GEMINI_API_KEY=your-gemini-api-key
   DESHICODE_KEY=deshicode-31
   ```

3. **Initialize database**
   ```bash
   npm run db:push
   ```

4. **Start development server**
   ```bash
   npm run dev
   ```
   
   Open http://localhost:5173

## Architecture

### Tech Stack
- **Frontend**: SvelteKit 2 + Svelte 5
- **Backend**: SvelteKit server routes + Cloudflare Workers
- **Database**: Neon PostgreSQL
- **AI**: Google Gemini API (vision models)
- **Storage**: Cloudflare R2 (images)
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

## Deployment

### Cloudflare Pages (Synchronous)
```bash
npm run deploy
```

### Cloudflare with Queue Processing (Production)
```bash
# Create queues
npx wrangler queues create prescription-generation
npx wrangler queues create prescription-generation-dlq

# Deploy main app
npm run deploy

# Configure processor secrets
npx wrangler secret put DATABASE_URL --config wrangler.processor.jsonc
npx wrangler secret put GEMINI_API_KEY --config wrangler.processor.jsonc

# Deploy processor
npm run deploy:processor
```

Set `PROCESSING_MODE=queue` in Cloudflare Pages environment variables.

## Configuration

### Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | Yes | - | PostgreSQL connection string |
| `GEMINI_API_KEY` | Yes | - | Google Gemini API key |
| `DESHICODE_KEY` | No | `deshicode-31` | Authentication key |
| `PROCESSING_MODE` | No | `sync` | `queue` for async processing |
| `BENCHMARK_IMAGE_MAX_WIDTH` | No | `1024` | Max image width |
| `BENCHMARK_IMAGE_MAX_HEIGHT` | No | `1024` | Max image height |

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
npm run db:push  # Apply schema changes
```

### Database Changes
Edit `db/schema.sql` using idempotent patterns:
```sql
CREATE TABLE IF NOT EXISTS ...
ALTER TABLE ... ADD COLUMN IF NOT EXISTS ...
```

Apply with `npm run db:push`.

### Adding a New Model
1. Add to `MODELS` in `src/lib/server/config.ts`
2. Add pricing in `db/schema.sql`
3. Run `npm run db:push`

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
