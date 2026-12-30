<script lang="ts">
	import { createEventDispatcher } from 'svelte';

	export let value: string | null = null;
	export let placeholder = 'Medicine name';

	type Suggestion = {
		brand_name: string;
		dosage_form: string | null;
		strength: string | null;
		generic_name: string | null;
		company: string | null;
		display: string;
		score: number;
	};

	const dispatch = createEventDispatcher<{
		select: {
			brand_name: string;
			dosage_form: string | null;
			strength: string | null;
			generic_name: string | null;
			company: string | null;
		};
		input: { value: string };
	}>();

	let inputValue = value ?? '';
	let suggestions: Suggestion[] = [];
	let isOpen = false;
	let isLoading = false;
	let highlightedIndex = -1;
	let debounceTimer: ReturnType<typeof setTimeout>;
	let inputElement: HTMLInputElement;

	// Sync inputValue when value prop changes externally
	$: if (value !== null && value !== inputValue) {
		inputValue = value;
	}

	function handleInput(e: Event) {
		const target = e.target as HTMLInputElement;
		inputValue = target.value;
		dispatch('input', { value: inputValue });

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
			const res = await fetch(`/api/medicines/search?q=${encodeURIComponent(query)}&limit=10`);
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
		dispatch('select', {
			brand_name: suggestion.brand_name,
			dosage_form: suggestion.dosage_form,
			strength: suggestion.strength,
			generic_name: suggestion.generic_name,
			company: suggestion.company
		});
		dispatch('input', { value: inputValue });
		isOpen = false;
		suggestions = [];
	}

	function handleKeydown(e: KeyboardEvent) {
		if (!isOpen || suggestions.length === 0) {
			// Open suggestions on arrow down if we have a query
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
		// Scroll the highlighted item into view
		setTimeout(() => {
			const container = document.querySelector('.suggestions');
			const highlighted = container?.querySelector('.highlighted');
			if (highlighted) {
				highlighted.scrollIntoView({ block: 'nearest' });
			}
		}, 0);
	}

	function handleFocus() {
		// Show existing suggestions on focus if we have them
		if (suggestions.length > 0) {
			isOpen = true;
		} else if (inputValue.length >= 2) {
			// Fetch suggestions if we have enough characters
			fetchSuggestions(inputValue);
		}
	}

	function handleBlur() {
		// Delay to allow click on suggestion to register
		setTimeout(() => {
			isOpen = false;
		}, 200);
	}
</script>

<div class="autocomplete">
	<input
		bind:this={inputElement}
		type="text"
		{placeholder}
		value={inputValue}
		on:input={handleInput}
		on:keydown={handleKeydown}
		on:focus={handleFocus}
		on:blur={handleBlur}
		autocomplete="off"
		role="combobox"
		aria-expanded={isOpen}
		aria-haspopup="listbox"
		aria-autocomplete="list"
		aria-controls="medicine-suggestions"
	/>

	{#if isLoading}
		<div class="loading-indicator" aria-hidden="true"></div>
	{/if}

	{#if isOpen && suggestions.length > 0}
		<ul class="suggestions" role="listbox" id="medicine-suggestions">
			{#each suggestions as suggestion, i}
				<li
					class:highlighted={i === highlightedIndex}
					on:mousedown|preventDefault={() => selectSuggestion(suggestion)}
					on:mouseenter={() => (highlightedIndex = i)}
					role="option"
					aria-selected={i === highlightedIndex}
				>
					<div class="suggestion-main">
						<span class="brand">{suggestion.brand_name}</span>
						{#if suggestion.dosage_form}
							<span class="form">{suggestion.dosage_form}</span>
						{/if}
						{#if suggestion.strength}
							<span class="strength">{suggestion.strength}</span>
						{/if}
					</div>
					{#if suggestion.generic_name || suggestion.company}
						<div class="suggestion-meta">
							{#if suggestion.generic_name}
								<span class="generic">{suggestion.generic_name}</span>
							{/if}
							{#if suggestion.company}
								<span class="company">• {suggestion.company}</span>
							{/if}
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.autocomplete {
		position: relative;
		width: 100%;
	}

	input {
		width: 100%;
		min-height: 36px;
		padding: 8px 10px;
		padding-right: 30px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background: var(--bg-input);
		color: var(--text-primary);
		font-size: 0.88rem;
		font-family: inherit;
		transition: all 0.3s ease;
	}

	input::placeholder {
		color: var(--text-dimmed);
	}

	input:focus {
		outline: none;
		border-color: var(--primary-glow);
		box-shadow: 0 0 10px rgba(74, 222, 128, 0.2);
		background: var(--bg-input-focus);
	}

	.suggestions {
		position: absolute;
		top: 100%;
		left: 0;
		right: 0;
		max-height: 280px;
		overflow-y: auto;
		margin: 4px 0 0;
		padding: 0;
		list-style: none;
		background: rgba(10, 15, 13, 0.95);
		border: 1px solid var(--border-glass);
		border-radius: var(--radius-md);
		box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
		backdrop-filter: blur(12px);
		z-index: 1000;
	}

	.suggestions li {
		padding: 10px 12px;
		cursor: pointer;
		display: flex;
		flex-direction: column;
		gap: 4px;
		border-bottom: 1px solid var(--border-subtle);
		transition: all 0.2s ease;
	}

	.suggestion-main {
		display: flex;
		gap: 8px;
		align-items: center;
		flex-wrap: wrap;
	}

	.suggestion-meta {
		display: flex;
		gap: 6px;
		align-items: center;
		font-size: 0.75em;
	}

	.generic {
		color: var(--text-muted);
		font-style: italic;
	}

	.company {
		color: var(--text-dimmed);
	}

	.suggestions li:last-child {
		border-bottom: none;
	}

	.suggestions li:hover,
	.suggestions li.highlighted {
		background: rgba(74, 222, 128, 0.1);
	}

	.brand {
		font-weight: 600;
		color: var(--text-primary);
	}

	.form {
		color: var(--text-muted);
		font-size: 0.85em;
		background: rgba(255, 255, 255, 0.05);
		padding: 2px 6px;
		border-radius: 4px;
	}

	.strength {
		color: var(--primary-glow);
		font-size: 0.85em;
		font-weight: 500;
	}

	.loading-indicator {
		position: absolute;
		right: 10px;
		top: 50%;
		transform: translateY(-50%);
		width: 14px;
		height: 14px;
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
