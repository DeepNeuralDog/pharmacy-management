# Page Component Dependency Trees

## / (Home Page - Upload)
Entry: `src/routes/+page.svelte`
Dependencies:
- `src/lib/Header.svelte`
- `src/lib/PrescriptionEditor.svelte`
  - `src/lib/MedicineAutocomplete.svelte`
  - `src/lib/StrengthAutocomplete.svelte`
- `src/lib/ProcessingNotice.svelte`

**Contexts needed:**
- Layout: +layout.svelte (navigation progress)
- Components: Header.svelte, PrescriptionEditor.svelte, ProcessingNotice.svelte
- Styles: Inline in +page.svelte (897 lines total)

## /prescriptions (Prescription Library)
Entry: `src/routes/prescriptions/+page.svelte`
Dependencies:
- `src/lib/Header.svelte`
- `src/lib/ProcessingNotice.svelte`

**Contexts needed:**
- Components: Header.svelte, ProcessingNotice.svelte
- Styles: Inline (129 lines)

## /prescriptions/[id] (Prescription Detail)
Entry: `src/routes/prescriptions/[id]/+page.svelte`
Dependencies:
- `src/lib/Header.svelte`
- `src/lib/PrescriptionEditor.svelte`
  - `src/lib/MedicineAutocomplete.svelte`
  - `src/lib/StrengthAutocomplete.svelte`
- `src/lib/ProcessingNotice.svelte`

## /costs (AI Cost Viewer)
Entry: `src/routes/costs/+page.svelte`
Dependencies:
- `src/lib/Header.svelte`
- `src/lib/currency.ts`

**Contexts needed:**
- Components: Header.svelte
- Utilities: currency.ts
- Styles: Inline (128 lines)

## /settings (Settings Page)
Entry: `src/routes/settings/+page.svelte`
Dependencies:
- `src/lib/Header.svelte`

**Contexts needed:**
- Components: Header.svelte
- Styles: Inline (28 lines - minified)

## /benchmark (Benchmark Dashboard)
Entry: `src/routes/benchmark/+page.svelte`
Dependencies:
- `src/lib/Header.svelte`
- `src/lib/ModelBarChart.svelte`

## /finetune (Fine-tuning)
Entry: `src/routes/finetune/+page.svelte`
Dependencies:
- `src/lib/Header.svelte`
- `src/lib/LossHeatmap.svelte`
- `src/lib/WeightSlider.svelte`
- `src/lib/BenchmarkEditor.svelte`
