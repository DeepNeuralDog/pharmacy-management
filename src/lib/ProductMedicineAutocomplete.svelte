<script lang="ts">
	type Suggestion = {
		brand_name: string;
		dosage_form: string | null;
		strength: string | null;
		generic_name: string | null;
		company: string | null;
		display: string;
		score: number;
	};

	type SelectEvent = {
		brandName: string;
		dosageForm: string | null;
		strength: string | null;
		genericName: string | null;
		manufacturer: string | null;
	};

	let {
		value = '',
		placeholder = 'Search medicine...',
		onselect = (_: SelectEvent) => {},
		oninput = (_: string) => {}
	}: {
		value?: string;
		placeholder?: string;
		onselect?: (data: SelectEvent) => void;
		oninput?: (value: string) => void;
	} = $props();

	let inputValue = $state(value);
	let suggestions = $state<Suggestion[]>([]);
	let isOpen = $state(false);
	let isLoading = $state(false);
	let highlightedIndex = $state(-1);
	let debounceTimer: ReturnType<typeof setTimeout>;
	let inputElement: HTMLInputElement;

	// Sync inputValue when value prop changes externally
	$effect(() => {
		if (value !== inputValue) {
			inputValue = value;
		}
	});

	function handleInput(e: Event) {
		const target = e.target as HTMLInputElement;
		inputValue = target.value;
		oninput(inputValue);

		// Debounce search
		clearTimeout(debounceTimer);
		if (inputValue.length >= 2) {
			isLoading = true;
			debounceTimer = setTimeout(() => fetchSuggestions(inputValue), 300);
		} else {
			suggestions = [];
			isOpen = false;
			isLoading = false;
		}
	}

	async function fetchSuggestions(query: string) {
		try {
			const res = await fetch(`/api/medicines/search?q=${encodeURIComponent(query)}&limit=15`);
			if (res.ok) {
				suggestions = await res.json();
				isOpen = suggestions.length > 0;
				highlightedIndex = -1;
			}
		} catch {
			suggestions = [];
		} finally {
			isLoading = false;
		}
	}

	function selectSuggestion(suggestion: Suggestion) {
		inputValue = suggestion.brand_name;
		onselect({
			brandName: suggestion.brand_name,
			dosageForm: suggestion.dosage_form,
			strength: suggestion.strength,
			genericName: suggestion.generic_name,
			manufacturer: suggestion.company
		});
		oninput(inputValue);
		isOpen = false;
		suggestions = [];
	}

	function handleKeydown(e: KeyboardEvent) {
		if (!isOpen || suggestions.length === 0) {
			if (e.key === 'ArrowDown' && inputValue.length >= 2 && suggestions.length === 0) {
				fetchSuggestions(inputValue);
			}
			return;
		}

		switch (e.key) {
			case 'ArrowDown':
				e.preventDefault();
				highlightedIndex = Math.min(highlightedIndex + 1, suggestions.length - 1);
				scrollToHighlighted();
				break;
			case 'ArrowUp':
				e.preventDefault();
				highlightedIndex = Math.max(highlightedIndex - 1, 0);
				scrollToHighlighted();
				break;
			case 'Enter':
				e.preventDefault();
				if (highlightedIndex >= 0 && highlightedIndex < suggestions.length) {
					selectSuggestion(suggestions[highlightedIndex]);
				}
				break;
			case 'Escape':
				e.preventDefault();
				isOpen = false;
				break;
			case 'Tab':
				isOpen = false;
				break;
		}
	}

	function scrollToHighlighted() {
		setTimeout(() => {
			const container = document.querySelector('.product-autocomplete .suggestions');
			const highlighted = container?.querySelector('.highlighted');
			if (highlighted) {
				highlighted.scrollIntoView({ block: 'nearest' });
			}
		}, 0);
	}

	function handleFocus() {
		if (suggestions.length > 0) {
			isOpen = true;
		} else if (inputValue.length >= 2) {
			fetchSuggestions(inputValue);
		}
	}

	function handleBlur() {
		setTimeout(() => {
			isOpen = false;
		}, 200);
	}
</script>

<div class="product-autocomplete">
	<input
		bind:this={inputElement}
		type="text"
		{placeholder}
		value={inputValue}
		oninput={handleInput}
		onkeydown={handleKeydown}
		onfocus={handleFocus}
		onblur={handleBlur}
		autocomplete="off"
		role="combobox"
		aria-expanded={isOpen}
		aria-haspopup="listbox"
		aria-autocomplete="list"
		class="glass-input"
	/>

	{#if isLoading}
		<div class="loading-indicator" aria-hidden="true"></div>
	{/if}

	{#if isOpen && suggestions.length > 0}
		<ul class="suggestions" role="listbox">
			{#each suggestions as suggestion, i}
				<li
					class:highlighted={i === highlightedIndex}
					onmousedown={(e) => { e.preventDefault(); selectSuggestion(suggestion); }}
					onmouseenter={() => (highlightedIndex = i)}
					role="option"
					aria-selected={i === highlightedIndex}
				>
					<div class="suggestion-main">
						<span class="brand">{suggestion.brand_name}</span>
						{#if suggestion.strength}
							<span class="strength">{suggestion.strength}</span>
						{/if}
						{#if suggestion.dosage_form}
							<span class="form">{suggestion.dosage_form}</span>
						{/if}
					</div>
					<div class="suggestion-meta">
						{#if suggestion.generic_name}
							<span class="generic">{suggestion.generic_name}</span>
						{/if}
						{#if suggestion.company}
							<span class="company">{suggestion.company}</span>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.product-autocomplete {
		position: relative;
		width: 100%;
	}

	input {
		width: 100%;
		padding-right: 30px;
	}

	.suggestions {
		position: absolute;
		top: 100%;
		left: 0;
		right: 0;
		max-height: 320px;
		overflow-y: auto;
		margin: 4px 0 0;
		padding: 0;
		list-style: none;
		background: rgba(10, 15, 13, 0.98);
		border: 1px solid var(--border-glass);
		border-radius: var(--radius-md);
		box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
		backdrop-filter: blur(12px);
		z-index: 1000;
	}

	.suggestions li {
		padding: 12px 14px;
		cursor: pointer;
		border-bottom: 1px solid var(--border-subtle);
		transition: all 0.2s ease;
	}

	.suggestions li:last-child {
		border-bottom: none;
	}

	.suggestions li:hover,
	.suggestions li.highlighted {
		background: rgba(74, 222, 128, 0.1);
	}

	.suggestion-main {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
		margin-bottom: 4px;
	}

	.suggestion-meta {
		display: flex;
		align-items: center;
		gap: 12px;
		font-size: 0.8rem;
	}

	.brand {
		font-weight: 700;
		color: var(--text-primary);
		font-size: 0.95rem;
	}

	.strength {
		color: var(--primary-glow);
		font-size: 0.85rem;
		font-weight: 600;
	}

	.form {
		color: var(--text-muted);
		font-size: 0.8rem;
		background: rgba(255, 255, 255, 0.05);
		padding: 2px 8px;
		border-radius: 4px;
	}

	.generic {
		color: var(--text-secondary);
		font-style: italic;
	}

	.company {
		color: var(--text-muted);
	}

	.company::before {
		content: '•';
		margin-right: 6px;
		opacity: 0.5;
	}

	.loading-indicator {
		position: absolute;
		right: 12px;
		top: 50%;
		transform: translateY(-50%);
		width: 16px;
		height: 16px;
		border: 2px solid rgba(74, 222, 128, 0.2);
		border-top-color: var(--primary-glow);
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}

	@keyframes spin {
		to {
			transform: translateY(-50%) rotate(360deg);
		}
	}
</style>
