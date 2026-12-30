# Prescription Reader Design System

## Product Context

**Product**: Prescription Reader - An AI-powered tool that extracts structured data from prescription images and PDFs for healthcare workflows.

**Target Users**: Healthcare professionals, pharmacists, medical administrators who need to digitize and review prescription documents.

**Key Pages**:
1. **Upload/Home**: Two-panel workspace - file upload + extracted data preview
2. **Prescriptions Library**: Card-based list of all uploaded prescriptions
3. **Costs**: AI usage cost tracking and model pricing management
4. **Settings**: Currency, default model, exchange rate configuration
5. **Benchmark**: Model performance comparison
6. **Finetune**: Model fine-tuning interface

**JTBD**:
- Upload prescription images quickly from camera or file
- Review AI-extracted data in human-readable and JSON formats
- Edit/correct extracted prescription data
- Track AI processing costs across different models
- Compare model performance via benchmarks

## Branding & Visual Identity

### Color Palette

**Primary Brand Colors**
- Primary Green: `#295c40` (buttons, links, active states)
- Primary Hover: `#1f4b32`
- Accent Green: `#39704e` (icons, highlights)
- Success: `#4d9b67`

**Backgrounds**
- Page: `#f3f1eb` (warm cream)
- Cards/Panels: `#fffdf8` (soft white)
- Inputs: `#fff`
- Hover: `#e8f1e8` (light green tint)
- Alt Section: `#fafbf9`

**Text**
- Primary: `#1c2723`
- Secondary: `#718177`
- Muted: `#69766d`
- Links: `#607168`

**Status**
- Error: `#a44337` text, `#f9e8e4` background
- Warning: `#7a6520` text, `#fef8e8` background
- Success: `#39704e` text, `#e8f1e8` background

**Borders**
- Default: `#d9ded5`
- Input: `#c9d1c8`
- Hover: `#76a080`
- Dashed: `#b6c4b7`

### Typography

**Font Stack**
```
Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif
```

**Monospace (code/JSON)**
```
ui-monospace, SFMono-Regular, Menlo, monospace
```

**Scale**
- Hero: `clamp(2.5rem, 6vw, 5rem)` / weight 650 / tracking -0.075em
- H1: `clamp(2rem, 5vw, 3.5rem)` / tracking -0.07em
- H2: `1.35rem` / weight 700 / tracking -0.04em
- H3: `1.2rem`
- Body: `1rem`
- Small: `0.85rem`
- Eyebrow: `0.72rem` / weight 750 / tracking 0.16em / uppercase

### Spacing

- Container max-widths: 1180px (main), 960px (library), 900px (settings), 1220px (costs)
- Shell padding: 34px 28px 30px (desktop), 24px 16px (mobile)
- Panel padding: 22-25px
- Grid gap: 18px (workspace), 10px (cards)
- Component gap: 12-20px

### Border Radius

- Large (gate card): 24px
- Panels: 14-18px
- Cards: 10-14px
- Inputs/buttons: 8-9px
- Pills/badges: 99px

### Shadows

- Card: `0 18px 60px rgb(48 65 55 / 10%)`
- Toast: `0 10px 40px -10px rgba(0, 0, 0, 0.1), 0 1px 3px rgba(0, 0, 0, 0.05)`
- Dropdown: `0 4px 16px rgba(0, 0, 0, 0.12)`
- Mode switch active: `0 1px 4px rgb(30 50 36 / 12%)`

## Component Patterns

### Buttons

**Primary**
- Height: 42px
- Padding: 0 17px
- Border-radius: 9px
- Background: #295c40 → #1f4b32 hover
- Text: white, font-weight 700

**Secondary/Outline**
- Same dimensions
- Background: transparent
- Border: 1px solid #c9d1c8
- Text: #295c40

**Small**
- Height: 30-36px
- Font-size: 0.72-0.78rem

### Inputs & Selects
- Height: 42px
- Padding: 0 12px
- Border: 1px solid #c9d1c8
- Border-radius: 9px
- Focus: border #39704e, shadow rgba(57, 112, 78, 0.15)

### Cards/Panels
- Background: #fffdf8
- Border: 1px solid #d9ded5
- Border-radius: 14-18px
- Padding: 18-25px
- Hover: border-color #76a080, transform translateY(-1px)

### Status Badges
- Padding: 6px 9px
- Border-radius: 99px
- Font-size: 0.72rem, weight 700
- Success: #e8f1e8 bg, #39704e text
- Error: #f9e8e4 bg, #a44337 text

### Eyebrow Labels
- Font-size: 0.72rem
- Font-weight: 750
- Letter-spacing: 0.16em
- Text-transform: uppercase
- Color: #718177

### File Dropzone
- Dashed border: 1.5px dashed #b6c4b7
- Border-radius: 13px
- Center-aligned content
- Hover: border #417956, background #f7faf4

### Toast Notifications
- Fixed position top-right
- Max-width: 420px
- Glass effect: rgba(255, 255, 255, 0.85), backdrop-filter blur(12px)
- Progress bar at bottom
- Auto-dismiss: 6 seconds

## Layout Structure

### Authenticated Pages
```
[Navigation Progress Bar - fixed top]
<main class="shell" style="max-width: 1180px; margin: 0 auto; padding: 34px 28px 30px">
  <Header /> <!-- Brand + Nav + Currency + Signout -->
  <ProcessingNotice />
  
  <section class="intro">
    <Eyebrow /> + <Headline /> + <Lede />
    <StatusPill />
  </section>
  
  <div class="workspace-grid"> <!-- 2-column on desktop -->
    <section class="panel upload-panel">...</section>
    <section class="panel results-panel">...</section>
  </div>
  
  <footer>Disclaimer text</footer>
</main>
```

### Login Gate (Unauthenticated)
```
<main class="gate-shell" style="min-height: 100vh; place-items: center">
  <section class="gate-card" style="max-width: 520px; padding: 52px">
    <Eyebrow />
    <h1>Product Name</h1>
    <Lede />
    <AccessKeyForm />
  </section>
</main>
```

## Motion & Animation

- Navigation progress: Bouncing translate animation, 1.15s
- Spinner: 360° rotation, 0.7-0.8s linear infinite
- Toast enter: fly y=-20, 400ms
- Toast exit: fade 300ms
- Card hover: translateY(-1px)
- Reduced motion: respect prefers-reduced-motion

## Responsive Breakpoints

- 760px: Single column layout, stacked panels
- 620px: Header stacks vertically, nav wraps
- 600px: Settings/costs grid adjustments
- 520px: Toast repositioning
