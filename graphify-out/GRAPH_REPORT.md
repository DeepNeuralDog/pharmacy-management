# Graph Report - /Users/hasibulhasan/github/deshicode/prescription-reader  (2026-08-19)

## Corpus Check
- 51 files · ~274,419 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 696 nodes · 1220 edges · 48 communities (36 shown, 12 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 41 edges (avg confidence: 0.78)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Database & Data Models
- Benchmark Execution Engine
- Package Dependencies
- Authentication & Session
- UI Components Library
- AI Extraction Pipeline
- Pharmacy CRUD Operations
- Schema & Settings
- Page State Management
- R2 Storage & Migration
- Forms & Navigation
- Orders & Suppliers
- Currency & Formatting
- TypeScript Config
- Prescription Editors
- Module Group 15
- Module Group 16
- Module Group 17
- Module Group 18
- Module Group 19
- Module Group 20
- Module Group 21
- Module Group 22
- Module Group 23
- Module Group 24
- Module Group 25
- Module Group 26
- Module Group 27
- Module Group 28
- Module Group 29
- Module Group 30
- Module Group 31
- Module Group 32
- Module Group 33
- Module Group 34
- Module Group 35
- Module Group 36
- Module Group 37
- Module Group 38
- Module Group 39
- Module Group 40
- Module Group 42
- Module Group 43
- Module Group 44
- Module Group 45

## God Nodes (most connected - your core abstractions)
1. `sql` - 27 edges
2. `sql` - 20 edges
3. `getAppSettings()` - 17 edges
4. `compilerOptions` - 10 edges
5. `sql` - 10 edges
6. `getProducts()` - 10 edges
7. `getSuppliers()` - 10 edges
8. `getPrescriptionUpload()` - 9 edges
9. `getPrescriptionSource()` - 9 edges
10. `migrateBenchmarks()` - 8 edges

## Surprising Connections (you probably didn't know these)
- `Prescription Extraction Schema` --semantically_similar_to--> `PrescriptionData Interface`  [INFERRED] [semantically similar]
  AGENTS.md → README.md
- `Fine-tuning Export Feature` --conceptually_related_to--> `Finetune Page`  [INFERRED]
  README.md → .superdesign/init/pages.md
- `Pharmacy Management System` --conceptually_related_to--> `Pharmacy Management Domain`  [INFERRED]
  USER_MANUAL.md → AGENTS.md
- `main()` --calls--> `getPrescriptionSource()`  [EXTRACTED]
  check_db.ts → src/lib/server/db.ts
- `Inter Font Family` --implements--> `Typography`  [INFERRED]
  src/app.html → .superdesign/design-system.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Technology Stack Components** — agents_md_sveltekit, agents_md_cloudflare_pages, agents_md_neon_postgresql, agents_md_google_gemini_api, agents_md_cloudflare_r2 [EXTRACTED 1.00]
- **Design System Elements** — _superdesign_design_system_prescription_reader_design_system, _superdesign_design_system_color_palette, _superdesign_design_system_typography, _superdesign_design_system_component_patterns, _superdesign_init_theme_design_tokens [EXTRACTED 1.00]
- **Prescription Editor Component Tree** — _superdesign_init_components_prescriptioneditor, _superdesign_init_components_medicineautocomplete, _superdesign_init_components_strengthautocomplete [EXTRACTED 1.00]
- **Benchmark Visualization Components** — _superdesign_init_components_modelbarchart, _superdesign_init_components_lossheatmap, _superdesign_init_components_weightslider, _superdesign_init_components_benchmarkeditor [EXTRACTED 1.00]
- **Pharmacy Management Features** — user_manual_dashboard, user_manual_products_management, user_manual_inventory_management, user_manual_suppliers_management, user_manual_purchase_orders, user_manual_sales_pos, user_manual_reports_analytics [EXTRACTED 1.00]
- **Prescription Reader Core Features** — readme_md_prescription_extraction, readme_md_multi_model_benchmarking, readme_md_ground_truth_editing, readme_md_cost_tracking, readme_md_finetuning_export [EXTRACTED 1.00]
- **Application Domains** — agents_md_prescription_ai_domain, agents_md_pharmacy_management_domain [EXTRACTED 1.00]
- **CI/CD Deployment Pipeline** — _github_workflows_cloudflare-pages_cicd_workflow, _github_workflows_cloudflare-pages_validate_job, _github_workflows_cloudflare-pages_deploy_job [EXTRACTED 1.00]
- **MVP Improvement Areas** — docs_mvp-critique_queue_reliability, docs_mvp-critique_database_storage, docs_mvp-critique_ai_provider_integration, docs_mvp-critique_synchronous_fallback [EXTRACTED 1.00]
- **Benchmark Evaluation Workflow** — benchmark_benchmark_ui, benchmark_prescription_image_panel, benchmark_ground_truth_editor, benchmark_gemini_model_output [EXTRACTED 1.00]
- **Bangladeshi Prescription Example Dataset** — examples_1_03200a8ed6_prescription, examples_67803228_prescription, examples_67820364_prescription, examples_prescription_structure [INFERRED 0.85]

## Communities (48 total, 12 thin omitted)

### Community 0 - "Database & Data Models"
Cohesion: 0.06
Nodes (70): main(), Model, MODELS, acknowledgeCompletionNotification(), addCurrencyRate(), AppSettings, CompletionNotification, CostRecord (+62 more)

### Community 1 - "Benchmark Execution Engine"
Cohesion: 0.06
Nodes (59): extractWithGemini(), BenchmarkExecutionResult, BenchmarkQueue, executeBenchmark(), executeWithRetry(), generateRunId(), ModelResult, QueuedBenchmark (+51 more)

### Community 2 - "Package Dependencies"
Cohesion: 0.04
Nodes (48): bcryptjs, chart.js, dotenv, fuse.js, @google/genai, munkres-js, @neondatabase/serverless, dependencies (+40 more)

### Community 3 - "Authentication & Session"
Cohesion: 0.06
Nodes (30): handle(), sql, authenticateUser(), createUser(), generateSessionToken(), hashPassword(), Session, SqlFunction (+22 more)

### Community 4 - "UI Components Library"
Cohesion: 0.06
Nodes (36): BenchmarkEditor Component, LossHeatmap Component, MedicineAutocomplete Component, ModelBarChart Component, PrescriptionEditor Component, ProcessingNotice Component, StrengthAutocomplete Component, WeightSlider Component (+28 more)

### Community 5 - "AI Extraction Pipeline"
Cohesion: 0.14
Nodes (29): AiProviderEnv, ExtractionResult, extractPrescription(), extractWithGeminiInternal(), GEMINI_OUTPUT_SCHEMA, parseGeminiError(), toBase64(), errorReason() (+21 more)

### Community 6 - "Pharmacy CRUD Operations"
Cohesion: 0.11
Nodes (25): addSaleItem(), BASE_UNITS, createProduct(), DashboardMetrics, deleteProduct(), getDefaultUnitsPerPrimaryPack(), getProductByBarcode(), getSuggestedBaseUnit() (+17 more)

### Community 7 - "Schema & Settings"
Cohesion: 0.16
Nodes (25): alert_settings, app_settings, benchmark_results, benchmark_weight_presets, benchmarks, currency_rates, dashboard_cache, ensure_single_active_preset() (+17 more)

### Community 8 - "Page State Management"
Cohesion: 0.11
Nodes (17): activeResult, fields, formResult, isDeleting, isEditing, isPending(), isRegenerating, isSavingEdit (+9 more)

### Community 9 - "R2 Storage & Migration"
Cohesion: 0.22
Nodes (21): base64ToUint8Array(), BenchmarkRow, clearBenchmarkBase64(), clearFinetuningImageData(), clearPrescriptionOriginalData(), estimateBase64Size(), FinetuningRow, getBenchmarksToMigrate() (+13 more)

### Community 11 - "Orders & Suppliers"
Cohesion: 0.17
Nodes (13): createPurchaseOrder(), deleteSupplier(), getPurchaseOrders(), getSuppliers(), rowToPurchaseOrder(), actions, load(), sql (+5 more)

### Community 12 - "Currency & Formatting"
Cohesion: 0.14
Nodes (4): CurrencySettings, allAttemptsUnavailable, latestUnavailable, ./$types

### Community 13 - "TypeScript Config"
Cohesion: 0.15
Nodes (12): compilerOptions, allowJs, checkJs, esModuleInterop, forceConsistentCasingInFileNames, moduleResolution, resolveJsonModule, skipLibCheck (+4 more)

### Community 15 - "Module Group 15"
Cohesion: 0.26
Nodes (11): BenchmarkLossResult, calculateBenchmarkLoss(), levenshteinDistance(), medicationItemLoss(), MedicationLossResult, medicationsLoss(), MedicationSubWeights, patientLoss() (+3 more)

### Community 16 - "Module Group 16"
Cohesion: 0.19
Nodes (11): calculateBaseUnits(), createStockBatch(), getProducts(), rowToStockBatch(), actions, load(), sql, load() (+3 more)

### Community 17 - "Module Group 17"
Cohesion: 0.17
Nodes (12): Dual Authentication System, Pharmacy Management Domain, RBAC Roles (owner/pharmacist/staff), Dashboard Home Screen, Inventory Management, Packaging Structure Concept, Pharmacy Management System, Products Management (+4 more)

### Community 18 - "Module Group 18"
Cohesion: 0.18
Nodes (5): dragover, uploading, ./$types, active, ./$types

### Community 19 - "Module Group 19"
Cohesion: 0.17
Nodes (6): colors, labels, values, ./$types, label(), value()

### Community 20 - "Module Group 20"
Cohesion: 0.23
Nodes (10): DOSAGE_FORMS, getProductById(), getStockBatches(), PRODUCT_CATEGORIES, actions, load(), sql, actions (+2 more)

### Community 21 - "Module Group 21"
Cohesion: 0.27
Nodes (9): createThumbnail(), DEFAULT_SETTINGS, extractBase64(), getImageDimensions(), ImageSettings, loadImage(), ProcessedImage, processImageForBenchmark() (+1 more)

### Community 22 - "Module Group 22"
Cohesion: 0.22
Nodes (10): addPurchaseOrderItem(), deletePurchaseOrderItem(), getPurchaseOrderById(), receivePurchaseOrder(), rowToPurchaseOrderItem(), updatePurchaseOrderStatus(), updatePurchaseOrderTotals(), actions (+2 more)

### Community 23 - "Module Group 23"
Cohesion: 0.27
Nodes (6): clearTimers(), dismiss(), isHovered, tick(), timeRemaining, ./$types

### Community 24 - "Module Group 24"
Cohesion: 0.22
Nodes (9): AI Module Reference, AI Provider Integration Issues, Database Storage Constraints, Dispatch Module Reference, POC to MVP Critique, Prescription Processor Worker Reference, Processor Database Module Reference, Queue Reliability Issue (+1 more)

### Community 25 - "Module Group 25"
Cohesion: 0.25
Nodes (5): getDashboardMetrics(), TODO: Replace with role-based auth once user system is fully implemented, load(), sql, ./$types

### Community 26 - "Module Group 26"
Cohesion: 0.25
Nodes (8): Dr. Md. Golam Maula Talukder, Upazila Health Complex Kishoreganj Nilphamari, Syrup Azomac 30mg, Syrup Fexofast, Syrup XPA, Patient Symptoms: Fever, Cold, Handwritten Medical Prescription, Sample Prescription Image for AI Extraction

### Community 27 - "Module Group 27"
Cohesion: 0.29
Nodes (7): completeSale(), createSale(), getSales(), rowToSale(), updateStockBatchQuantity(), load(), sql

### Community 28 - "Module Group 28"
Cohesion: 0.32
Nodes (7): createSupplier(), getSupplierById(), rowToSupplier(), updateSupplier(), actions, load(), sql

### Community 29 - "Module Group 29"
Cohesion: 0.33
Nodes (7): Color Palette, Component Patterns, Prescription Reader Design System, Typography, Theme & Design Tokens, Inter Font Family, Root HTML Template (app.html)

### Community 30 - "Module Group 30"
Cohesion: 0.48
Nodes (7): Amlodipine Medication (10g daily), Captopril Medication (2mg daily), Cardiovascular Treatment Regimen, Carvedilol Medication (2 tabs BD), Lisinopril Medication (5mg daily), Patient Information Header, Handwritten Medical Prescription

### Community 31 - "Module Group 31"
Cohesion: 0.29
Nodes (5): App, Locals, Platform, PrescriptionQueueMessage, PrescriptionQueueProducer

### Community 32 - "Module Group 32"
Cohesion: 0.33
Nodes (6): Handwritten Bangla Prescription, Benchmark UI Interface, Gemini 3.6 Flash Model Output, Ground Truth Editor Panel, Medication Entry Form, Prescription Image Panel

### Community 33 - "Module Group 33"
Cohesion: 0.50
Nodes (5): Prof. Dr. Enamul Karim Prescription, Dr. Abdus Samad Prescription, Dr. Aminul Alam Prescription, Handwritten Prescription OCR Challenge, Bangladeshi Prescription Format

### Community 34 - "Module Group 34"
Cohesion: 1.00
Nodes (3): CI/CD - Cloudflare Pages Workflow, Deploy Job, Validate Job

## Knowledge Gaps
- **199 isolated node(s):** `extends`, `./.svelte-kit/tsconfig.json`, `allowJs`, `checkJs`, `esModuleInterop` (+194 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `getAppSettings()` connect `Database & Data Models` to `Orders & Suppliers`, `Module Group 16`, `Module Group 22`, `Module Group 25`, `Module Group 27`?**
  _High betweenness centrality (0.010) - this node is a cross-community bridge._
- **Why does `Model` connect `Database & Data Models` to `Benchmark Execution Engine`, `AI Extraction Pipeline`?**
  _High betweenness centrality (0.006) - this node is a cross-community bridge._
- **What connects `extends`, `./.svelte-kit/tsconfig.json`, `allowJs` to the rest of the system?**
  _199 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Database & Data Models` be split into smaller, more focused modules?**
  _Cohesion score 0.05643513789581205 - nodes in this community are weakly interconnected._
- **Should `Benchmark Execution Engine` be split into smaller, more focused modules?**
  _Cohesion score 0.06126126126126126 - nodes in this community are weakly interconnected._
- **Should `Package Dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.04081632653061224 - nodes in this community are weakly interconnected._
- **Should `Authentication & Session` be split into smaller, more focused modules?**
  _Cohesion score 0.06183574879227053 - nodes in this community are weakly interconnected._