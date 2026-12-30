<script lang="ts">
	import { createEventDispatcher } from 'svelte';

	export let value: string | null = null;
	export let brandName: string | null = null;
	export let placeholder = 'Strength';

	const dispatch = createEventDispatcher<{
		select: { strength: string };
		input: { value: string };
	}>();

	let inputValue = value ?? '';
	let suggestions: string[] = [];
	let isOpen = false;
	let isLoading = false;
	let highlightedIndex = -1;
	let inputElement: HTMLInputElement;

	// Sync inputValue when value prop changes externally
	$: if (value !== null && value !== inputValue) {
		inputValue = value;
	}

	// Fetch strengths when brandName changes
	$: if (brandName) {
		fetchStrengths(brandName);
	} else {
		suggestions = [];
	}

	function handleInput(e: Event) {
		const target = e.target as HTMLInputElement;
		inputValue = target.value;
		dispatch('input', { value: inputValue });

		// Filter suggestions based on input
		filterSuggestions();
	}

	async function fetchStrengths(brand: string) {
		if (!brand) {
			suggestions = [];
			return;
		}

		isLoading = true;
		try {
			const res = await fetch(`/api/medicines/strengths?brand=${encodeURIComponent(brand)}`);
			if (res.ok) {
				suggestions = await res.json();
			}
		} catch {
			suggestions = [];
		} finally {
			isLoading = false;
		}
	}

	function filterSuggestions(): string[] {
		if (!inputValue) return suggestions;
		const lower = inputValue.toLowerCase();
		return suggestions.filter((s) => s.toLowerCase().includes(lower));
	}

	$: filteredSuggestions = filterSuggestions();

	function selectSuggestion(strength: string) {
		inputValue = strength;
		dispatch('select', { strength });
		dispatch('input', { value: inputValue });
		isOpen = false;
	}

	function handleKeydown(e: KeyboardEvent) {
		if (!isOpen || filteredSuggestions.length === 0) {
			if (e.key === 'ArrowDown' && suggestions.length > 0) {
				isOpen = true;
				highlightedIndex = 0;
				e.preventDefault();
			}
			return;
		}

		switch (e.key) {
			case 'ArrowDown':
				e.preventDefault();
				highlightedIndex = Math.min(highlightedIndex + 1, filteredSuggestions.length - 1);
				break;
			case 'ArrowUp':
				e.preventDefault();
				highlightedIndex = Math.max(highlightedIndex - 1, 0);
				break;
			case 'Enter':
				e.preventDefault();
				if (highlightedIndex >= 0 && highlightedIndex < filteredSuggestions.length) {
					selectSuggestion(filteredSuggestions[highlightedIndex]);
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

	function handleFocus() {
		if (suggestions.length > 0) {
			isOpen = true;
			highlightedIndex = -1;
		}
	}

	function handleBlur() {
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
		aria-controls="strength-suggestions"
	/>

	{#if isLoading}
		<div class="loading-indicator" aria-hidden="true"></div>
	{/if}

	{#if isOpen && filteredSuggestions.length > 0}
		<ul class="suggestions" role="listbox" id="strength-suggestions">
			{#each filteredSuggestions as strength, i}
				<li
					class:highlighted={i === highlightedIndex}
					on:mousedown|preventDefault={() => selectSuggestion(strength)}
					on:mouseenter={() => (highlightedIndex = i)}
					role="option"
					aria-selected={i === highlightedIndex}
				>
					{strength}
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
		max-height: 200px;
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
		padding: 8px 12px;
		cursor: pointer;
		color: var(--primary-glow);
		font-weight: 500;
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
