# AGENTS.md

Quick reference for AI agents working on this codebase.

## Tech Stack

- **Framework**: SvelteKit 2 with Svelte 5 (runes mode)
- **Deployment**: Cloudflare Pages + Workers (adapter-cloudflare)
- **Database**: Neon PostgreSQL (`@neondatabase/serverless`)
- **AI**: Google Gemini API (`@google/genai`)
- **Storage**: Cloudflare R2 (images, thumbnails, medicine JSON)
- **Build**: Vite 7
- **Language**: JavaScript with TypeScript checking via `jsconfig.json`

## Commands

```sh
npm run dev           # Start dev server (http://localhost:5173)
npm run build         # Production build for Cloudflare
npm run check         # Type checking (svelte-kit sync + svelte-check)
npm run deploy        # Build + deploy to Cloudflare Pages
npm run deploy:processor  # Deploy queue processor Worker
npm run db:push       # Apply db/schema.sql to DATABASE_URL (requires psql)
```

## Environment Variables

Copy `.env.example` to `.env`:

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | Neon PostgreSQL connection string |
| `GEMINI_API_KEY` | Yes | Google Gemini API key |
| `DESHICODE_KEY` | No | Legacy key auth (default: `deshicode-31`) |
| `PROCESSING_MODE` | No | `queue` for async, omit for sync |
| `AI_TIMEOUT_MS` | No | Gemini timeout (default: 600000) |

## Project Structure

Two main domains:
1. **Prescription AI** - Upload prescriptions, extract via Gemini, benchmark models
2. **Pharmacy Management** - Products, inventory, suppliers, sales, RBAC

```
src/
├── routes/
│   ├── +page.svelte          # Home - prescription upload
│   ├── login/                # Session-based auth for pharmacy
│   ├── prescriptions/        # Prescription list and detail
│   ├── benchmark/            # Model benchmarking + analysis
│   ├── pharmacy/             # Full pharmacy management
│   │   ├── products/         # Product catalog + batches
│   │   ├── inventory/        # Stock view + import
│   │   ├── suppliers/        # Supplier management
│   │   ├── orders/           # Purchase orders
│   │   ├── sales/            # POS and sales history
│   │   └── reports/          # Dashboard analytics
│   ├── costs/                # Token usage tracking
│   ├── settings/             # App settings
│   └── api/                  # REST endpoints
├── lib/
│   ├── server/
│   │   ├── ai.ts            # Gemini integration + extraction schema
│   │   ├── auth.ts          # Session auth + RBAC (owner/pharmacist/staff)
│   │   ├── config.ts        # Models, auth constants
│   │   ├── pharmacy.ts      # Pharmacy CRUD
│   │   └── ...              # Other server modules
│   └── *.svelte             # Shared components
├── hooks.server.ts           # Dual auth: legacy key + session
└── app.d.ts
db/
└── schema.sql                # PostgreSQL schema (idempotent)
workers/
└── prescription-processor.ts # Queue consumer Worker
```

## Key Patterns

### Authentication
- **Dual auth system** in `src/hooks.server.ts`:
  - Legacy key auth: cookie `deshicode_key` or header `X-DeshiCode-Key`
  - Session auth: cookie `pharmacy_session` (7-day sessions for pharmacy users)
- RBAC roles: `owner`, `pharmacist`, `staff` (see `src/lib/server/auth.ts:canPerform`)
- Default admin: `admin` / `admin123` (change immediately)

### AI Integration
- All models use Gemini API via `@google/genai`
- Models configured in `src/lib/server/config.ts`
- Current models: `gemini-3.6-flash`, `gemini-3.5-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-2.5-flash`
- Schema enforcement in `src/lib/server/ai.ts:GEMINI_OUTPUT_SCHEMA`
- Retry logic with exponential backoff (3 retries, 120s timeout)

### Prescription Extraction Schema
```typescript
{
  patient: { name, age, sex, identifier },
  prescriber: string,
  prescriptionDate: string,
  diagnosis: string,
  medications: [{
    name, strength, dosage, frequency, duration,
    route, quantity, instructions, confidence
  }],
  instructions: string[],
  otherFindings: string[],
  uncertainFields: string[],
  schemaVersion: "0.1",
  reviewRequired: boolean
}
```

### Benchmark System
- **Driving model**: `gemini-3.6-flash` (user corrects this output)
- **Benchmark models**: All other models run for comparison
- **Flow**: Upload image → Run all models concurrently → User corrects driving model output → Save as ground truth → Calculate losses
- **Streaming**: SSE endpoint streams model results as they complete
- **Loss calculation**: Levenshtein distance for strings, Hungarian algorithm for medication matching

### Form Submission Pattern
**Important**: Avoid using hidden forms with `requestSubmit()` - Svelte's reactivity may not update values in time. Use `fetch()` API instead:

```javascript
// Bad - race condition
function handleSave(data) {
  hiddenInput.value = JSON.stringify(data);
  form.requestSubmit(); // Value might not be updated yet!
}

// Good - direct fetch
async function handleSave(data) {
  await fetch('/endpoint', {
    method: 'POST',
    body: new URLSearchParams({ data: JSON.stringify(data) })
  });
  await invalidateAll();
}
```

### Reactive Charts
When using reactive statements with function calls, explicitly reference dependencies:

```javascript
// Bad - Svelte won't track weights dependency
$: chartData = data.map(d => calculateLoss(d)); // calculateLoss uses weights

// Good - explicit dependency
$: chartData = (() => {
  const w = weights; // Svelte sees this dependency
  return data.map(d => /* inline calculation using w */);
})();
```

## Database

### Tables
- `prescription_uploads` - Original prescriptions
- `prescription_versions` - Extraction versions with token usage
- `benchmarks` - Benchmark records with images
- `benchmark_results` - Per-model results with loss metrics
- `benchmark_weight_presets` - Configurable loss weights
- `finetuning_corrections` - Human-corrected data for training
- `model_pricing` - Token costs per model
- `app_settings` - App-wide settings
- `currency_rates` - Exchange rates
- `processing_notifications` - Async completion notices

### Schema Changes
- All changes in `db/schema.sql`
- Use idempotent patterns: `CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`
- Run `npm run db:push` to apply

## API Endpoints

### Benchmark API (SSE Streaming)
```
POST /benchmark/api/create
  Body: { imageBase64, thumbnailBase64, mimeType, originalResolution, storedResolution }
  Returns: { benchmarkId, models }

GET /benchmark/api/run/[id]
  Returns: Server-Sent Events stream
  Events:
    - { type: 'model_start', model }
    - { type: 'model_complete', model, success, error?, latencyMs }
    - { type: 'complete', benchmarkId }
    - { type: 'error', error }
```

### Medicine Autocomplete
```
GET /api/medicines/search?q=<query>
GET /api/medicines/strengths?brand=<name>
```

### Prescription Status
```
GET /api/prescriptions/status
GET /api/prescriptions/[id]/status
```

## Common Tasks

### Add a New Model
1. Add to `MODELS` array in `src/lib/server/config.ts`
2. Add pricing in `db/schema.sql` INSERT statement
3. Run `npm run db:push`

### Add a New Route
1. Create `src/routes/[name]/+page.svelte`
2. Add server logic in `+page.server.ts`
3. Add navigation link in `src/lib/Header.svelte`

### Modify Extraction Schema
1. Update `GEMINI_OUTPUT_SCHEMA` in `src/lib/server/ai.ts`
2. Update TypeScript types
3. Update editor components (`BenchmarkEditor.svelte`, `PrescriptionEditor.svelte`)
4. Update loss calculation in `src/lib/server/loss.ts`

## Debugging

### Common Issues
- **"Missing required image data"**: Form submission race condition - use fetch() instead
- **"R2 bucket binding not configured"**: Add `PRESCRIPTION_BUCKET` binding in wrangler config
- **Charts not updating**: Check reactive dependencies are explicit
- **Rate limits**: Gemini has per-minute quotas; retry logic handles this

### Logs
- Server logs appear in terminal (dev) or Cloudflare dashboard (prod)
- Benchmark runs are logged with `[runId]` prefix for tracing
- Queue processing logged with `[Queue]` prefix


