<script>
	import { createEventDispatcher } from 'svelte';

	/** @type {string} */
	export let label;

	/** @type {number} */
	export let value = 0.5;

	/** @type {number} */
	export let min = 0;

	/** @type {number} */
	export let max = 1;

	/** @type {number} */
	export let step = 0.05;

	/** @type {boolean} */
	export let disabled = false;

	const dispatch = createEventDispatcher();

	function handleChange() {
		dispatch('change', { value });
	}

	/**
	 * Format value as percentage
	 * @param {number} val
	 */
	function formatPercent(val) {
		return (val * 100).toFixed(0) + '%';
	}
</script>

<div class="weight-slider" class:disabled>
	<div class="slider-header">
		<span class="label-text">{label}</span>
		<span class="value">{formatPercent(value)}</span>
	</div>
	<label>
		<span class="visually-hidden">{label}</span>
		<input
			type="range"
			{min}
			{max}
			{step}
			bind:value
			on:input={handleChange}
			{disabled}
		/>
	</label>
</div>

<style>
	.weight-slider {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.weight-slider.disabled {
		opacity: 0.4;
	}

	.slider-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.label-text {
		font-size: 0.85rem;
		font-weight: 500;
		color: var(--text-secondary);
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	label {
		display: block;
	}

	.value {
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--primary-glow);
		min-width: 40px;
		text-align: right;
	}

	input[type='range'] {
		width: 100%;
		height: 6px;
		-webkit-appearance: none;
		appearance: none;
		background: rgba(255, 255, 255, 0.1);
		border-radius: 3px;
		outline: none;
		cursor: pointer;
	}

	input[type='range']:disabled {
		cursor: not-allowed;
	}

	input[type='range']::-webkit-slider-thumb {
		-webkit-appearance: none;
		appearance: none;
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: var(--primary-glow);
		cursor: pointer;
		border: 2px solid var(--bg-page);
		box-shadow: 0 0 10px rgba(74, 222, 128, 0.3);
		transition: all 0.2s ease;
	}

	input[type='range']::-webkit-slider-thumb:hover {
		transform: scale(1.1);
		box-shadow: 0 0 15px rgba(74, 222, 128, 0.5);
	}

	input[type='range']::-moz-range-thumb {
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: var(--primary-glow);
		cursor: pointer;
		border: 2px solid var(--bg-page);
		box-shadow: 0 0 10px rgba(74, 222, 128, 0.3);
	}

	input[type='range']::-moz-range-track {
		background: rgba(255, 255, 255, 0.1);
		height: 6px;
		border-radius: 3px;
	}
</style>
