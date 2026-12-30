# Extractable Components

## Layout Components

### Header
- Source: `src/lib/Header.svelte`
- Category: layout
- Description: Main top navigation with brand, nav links, currency selector, and sign-out
- Extractable props: activeItem (string, default: "/")
- Hardcoded: Brand text "DeshiCode proof of concept" / "Prescription Reader", nav link items (Upload, Prescriptions, Benchmark, Finetune, AI costs, Settings), all CSS

## Basic Components

### ProcessingNotice
- Source: `src/lib/ProcessingNotice.svelte`
- Category: basic
- Description: Toast notification with auto-dismiss timer and progress bar
- Extractable props: kind ('success' | 'error'), message (string)
- Hardcoded: Icon SVGs, timing (6s), animation transitions, all CSS

### MedicineAutocomplete
- Source: `src/lib/MedicineAutocomplete.svelte`
- Category: basic
- Description: Autocomplete input for medicine names with dropdown suggestions
- Extractable props: value (string), placeholder (string)
- Hardcoded: Keyboard handling, API endpoint path, all CSS

### StrengthAutocomplete
- Source: `src/lib/StrengthAutocomplete.svelte`
- Category: basic
- Description: Autocomplete input for medicine strength values
- Extractable props: value (string), brandName (string), placeholder (string)
- Hardcoded: API logic, all CSS

### PrescriptionEditor
- Source: `src/lib/PrescriptionEditor.svelte`
- Category: basic
- Description: Full prescription data editor with patient info, medications, instructions sections
- Extractable props: isEditing (boolean)
- Hardcoded: Field structure (patient, medications array, instructions), form layout, all CSS

## UI Primitives (inline, not extracted)

The following are implemented inline within page components and do not warrant extraction:

- **Dropzone**: File upload area in home page
- **Mode Switch**: Human/JSON toggle button group
- **Status Pill**: Status badges (completed, processing, failed)
- **Summary Card**: Cost summary cards
- **Pricing Row**: Editable model pricing form row
- **Rate Row**: Currency rate editor row
