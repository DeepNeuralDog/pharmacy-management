# Routes

## SvelteKit File-Based Routing

| URL Path | Component File | Layout | Description |
|----------|----------------|--------|-------------|
| `/` | `src/routes/+page.svelte` | Root layout | Upload page (authenticated) / Login gate (unauthenticated) |
| `/prescriptions` | `src/routes/prescriptions/+page.svelte` | Root layout | Prescription library listing |
| `/prescriptions/[id]` | `src/routes/prescriptions/[id]/+page.svelte` | Root layout | Individual prescription detail |
| `/benchmark` | `src/routes/benchmark/+page.svelte` | Root layout | Benchmark dashboard |
| `/benchmark/[id]` | `src/routes/benchmark/[id]/+page.svelte` | Root layout | Benchmark detail |
| `/benchmark/analysis` | `src/routes/benchmark/analysis/+page.svelte` | Root layout | Benchmark analysis |
| `/finetune` | `src/routes/finetune/+page.svelte` | Root layout | Fine-tuning interface |
| `/costs` | `src/routes/costs/+page.svelte` | Root layout | AI cost viewer with pricing table |
| `/settings` | `src/routes/settings/+page.svelte` | Root layout | Settings page |

## API Routes

| URL Path | File | Description |
|----------|------|-------------|
| `/api/prescriptions/[id]/status` | `src/routes/api/prescriptions/[id]/status/+server.ts` | Prescription status polling |
| `/api/prescriptions/status` | `src/routes/api/prescriptions/status/+server.ts` | Bulk prescription status |
| `/api/medicines/search` | `src/routes/api/medicines/search/+server.ts` | Medicine autocomplete search |
| `/api/notifications` | `src/routes/api/notifications/+server.ts` | Notification polling |

## Page Summaries

### Home (/) - Upload Page
When authenticated: Two-panel workspace grid
- Left panel: Upload form with file dropzone, model selector
- Right panel: Extracted data display with human/JSON toggle, edit mode
When unauthenticated: Login gate with access key form

### Prescriptions (/prescriptions) - Library
Card-based list of uploaded prescriptions with status badges, file type indicators, timestamps

### Costs (/costs) - AI Cost Viewer
- Summary cards: Latest version total, all attempts total
- Model pricing table: Editable rates per model
- Usage ledger: Table of extraction costs per prescription

### Settings (/settings)
- Currency selection
- Default extraction model
- Exchange rate management
