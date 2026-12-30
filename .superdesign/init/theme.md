# Theme & Design Tokens

## Compact Token Summary

### Colors
**Background**
- Page background: `#f3f1eb` (warm cream/off-white)
- Card/panel background: `#fffdf8` (soft white)
- Input background: `#fff`
- Hover/active states: `#e8f1e8` (light green tint)

**Text**
- Primary text: `#1c2723` (dark green-gray)
- Secondary text: `#718177` (muted gray-green)
- Muted/lede: `#69766d`
- Links/actions: `#607168`
- Label text: `#526259`

**Brand/Primary**
- Primary green: `#295c40` (dark forest green)
- Primary hover: `#1f4b32`
- Accent green: `#39704e` (medium green)
- Success green: `#4d9b67`

**Status**
- Error red: `#a44337`
- Error background: `#f9e8e4`
- Warning yellow: `#fef8e8` background, `#7a6520` text
- Warning border: `#e8d8a8`

**Borders**
- Default border: `#d9ded5`
- Input border: `#c9d1c8`
- Active border: `#76a080`
- Dashed border: `#b6c4b7`

### Typography
**Font Family**
```
font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
```

**Monospace**
```
font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
```

**Type Scale**
- Hero heading: `clamp(2.5rem, 6vw, 5rem)` - weight 650, letter-spacing -0.075em
- Page heading: `clamp(2rem, 5vw, 3.5rem)` - letter-spacing -0.07em
- Section heading: `1.35rem` - weight 700, letter-spacing -0.04em
- Subheading: `1.2rem`
- Body: `1rem`
- Small: `0.85rem`
- Caption/eyebrow: `0.72rem` - weight 750, letter-spacing 0.16em, uppercase

### Spacing
- Shell max-width: `1180px` (main), `960px` (library), `900px` (settings), `1220px` (costs)
- Shell padding: `34px 28px 30px`
- Panel padding: `25px` (main), `22px` (costs)
- Panel gap: `18px`
- Card gap: `10px`
- Component gap: `12px` - `20px`

### Border Radius
- Large panels: `24px` (gate card), `18px` (workspace panels), `14px` (cards)
- Medium components: `10px` - `12px`
- Inputs/buttons: `8px` - `9px`
- Pills: `99px` / `999px`

### Shadows
- Card shadow: `0 18px 60px rgb(48 65 55 / 10%)`
- Toast shadow: `0 10px 40px -10px rgba(0, 0, 0, 0.1), 0 1px 3px rgba(0, 0, 0, 0.05)`
- Navigation status: `0 5px 18px rgb(48 65 55 / 12%)`
- Dropdown shadow: `0 4px 16px rgba(0, 0, 0, 0.12)`

### Component Heights
- Button: `min-height: 42px` (standard), `40px` (nav), `36px` (small), `30px` (mini)
- Input/select: `min-height: 42px`

---

## Raw Source - Global Styles (from +page.svelte)

```css
:global(*) {
	box-sizing: border-box;
}
:global(body) {
	margin: 0;
	background: #f3f1eb;
	color: #1c2723;
	font-family:
		Inter,
		ui-sans-serif,
		system-ui,
		-apple-system,
		BlinkMacSystemFont,
		"Segoe UI",
		sans-serif;
}
:global(button),
:global(input),
:global(select) {
	font: inherit;
}
:global(button) {
	cursor: pointer;
}
```

## Key Component Styles

### Buttons
```css
button {
	min-height: 42px;
	border: 0;
	border-radius: 9px;
	padding: 0 17px;
	background: #295c40;
	color: white;
	font-weight: 700;
}
button:hover {
	background: #1f4b32;
}
button:disabled {
	cursor: wait;
	opacity: 0.65;
}
```

### Secondary/Outline Button
```css
.button.secondary {
	background: transparent;
	border: 1px solid #c9d1c8;
	color: #295c40;
}
```

### Inputs/Selects
```css
select,
input[type="password"] {
	min-height: 42px;
	border: 1px solid #c9d1c8;
	border-radius: 9px;
	background: #fff;
	color: #26342c;
	padding: 0 12px;
}
```

### Panels/Cards
```css
.panel {
	min-height: 430px;
	padding: 25px;
	border: 1px solid #d9ded5;
	border-radius: 18px;
	background: #fffdf8;
}

.card {
	padding: 18px;
	border: 1px solid #d9ded5;
	border-radius: 14px;
	background: #fffdf8;
}
.card:hover {
	border-color: #76a080;
	transform: translateY(-1px);
}
```

### Status Pills
```css
.status {
	padding: 6px 9px;
	border-radius: 99px;
	background: #e8f1e8;
	color: #39704e;
	font-size: .72rem;
	font-weight: 700;
	text-transform: capitalize;
}
.status.failed {
	background: #f9e8e4;
	color: #a44337;
}
```

### Eyebrow Text
```css
.eyebrow {
	margin-bottom: 9px;
	color: #718177;
	font-size: 0.72rem;
	font-weight: 750;
	letter-spacing: 0.16em;
	text-transform: uppercase;
}
```

### Dropzone
```css
.dropzone {
	min-height: 260px;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 10px;
	padding: 28px;
	border: 1.5px dashed #b6c4b7;
	border-radius: 13px;
	color: #65746a;
	text-align: center;
}
.dropzone:hover {
	border-color: #417956;
	background: #f7faf4;
}
```

### Mode Switch (Toggle)
```css
.mode-switch {
	display: flex;
	padding: 3px;
	border-radius: 9px;
	background: #edf0eb;
}
.mode-switch button {
	min-height: 30px;
	padding: 0 10px;
	border-radius: 7px;
	background: transparent;
	color: #748077;
	font-size: 0.75rem;
}
.mode-switch button.active {
	background: #fffdf8;
	color: #295c40;
	box-shadow: 0 1px 4px rgb(30 50 36 / 12%);
}
```

### Toast/Notice
```css
.notice {
	position: fixed;
	top: 20px;
	right: 20px;
	z-index: 1000;
	width: min(420px, calc(100vw - 32px));
	padding: 14px 16px;
	border: 1px solid rgba(255, 255, 255, 0.4);
	border-radius: 12px;
	background: rgba(255, 255, 255, 0.85);
	backdrop-filter: blur(12px);
	box-shadow: 0 10px 40px -10px rgba(0, 0, 0, 0.1), 0 1px 3px rgba(0, 0, 0, 0.05);
}
```
