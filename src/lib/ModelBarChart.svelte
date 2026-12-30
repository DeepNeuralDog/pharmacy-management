<script>
	import { onMount, afterUpdate } from 'svelte';
	import { Chart, BarController, BarElement, CategoryScale, LinearScale, Tooltip, Legend } from 'chart.js';

	// Register Chart.js components
	Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

	/** @type {Array<{model: string; loss: number}>} */
	export let data = [];

	/** @type {string} */
	export let title = 'Average Loss by Model';

	/** @type {HTMLCanvasElement} */
	let canvas;

	/** @type {Chart | null} */
	let chart = null;

	/**
	 * Get color based on loss value - using dark theme colors
	 * @param {number} loss
	 */
	function getColor(loss) {
		if (loss < 0.1) return 'rgba(74, 222, 128, 0.9)';   // Primary green glow
		if (loss < 0.3) return 'rgba(134, 239, 172, 0.8)';  // Light green
		if (loss < 0.5) return 'rgba(251, 191, 36, 0.8)';   // Warning yellow
		return 'rgba(248, 113, 113, 0.8)';                   // Error red
	}

	function createChart() {
		if (!canvas) return;

		const ctx = canvas.getContext('2d');
		if (!ctx) return;

		// Destroy existing chart
		if (chart) {
			chart.destroy();
		}

		const sortedData = [...data].sort((a, b) => a.loss - b.loss);
		const labels = sortedData.map(d => d.model.replace('gemini-', ''));
		const values = sortedData.map(d => d.loss * 100); // Convert to percentage
		const colors = sortedData.map(d => getColor(d.loss));

		chart = new Chart(ctx, {
			type: 'bar',
			data: {
				labels,
				datasets: [{
					label: 'Loss %',
					data: values,
					backgroundColor: colors,
					borderRadius: 6,
					borderSkipped: false
				}]
			},
			options: {
				responsive: true,
				maintainAspectRatio: false,
				indexAxis: 'y',
				plugins: {
					legend: {
						display: false
					},
					tooltip: {
						backgroundColor: 'rgba(10, 15, 13, 0.95)',
						titleColor: '#f8faf9',
						bodyColor: '#a1a1aa',
						borderColor: 'rgba(74, 222, 128, 0.3)',
						borderWidth: 1,
						padding: 12,
						cornerRadius: 8,
						callbacks: {
							label: function(context) {
								const value = /** @type {number} */ (context.raw);
								return `Loss: ${value.toFixed(1)}%`;
							}
						}
					}
				},
				scales: {
					x: {
						beginAtZero: true,
						max: 100,
						title: {
							display: true,
							text: 'Loss (%)',
							color: '#a1a1aa'
						},
						ticks: {
							color: '#71717a'
						},
						grid: {
							color: 'rgba(255, 255, 255, 0.05)'
						}
					},
					y: {
						ticks: {
							color: '#f8faf9'
						},
						grid: {
							display: false
						}
					}
				}
			}
		});
	}

	onMount(() => {
		createChart();
	});

	afterUpdate(() => {
		createChart();
	});
</script>

<div class="chart-container">
	{#if title}
		<h3 class="chart-title">{title}</h3>
	{/if}
	<div class="chart-wrapper">
		<canvas bind:this={canvas}></canvas>
	</div>
</div>

<style>
	.chart-container {
		background: transparent;
		padding: 0;
	}

	.chart-title {
		margin: 0 0 1rem;
		font-size: 1rem;
		font-weight: 600;
		color: var(--text-primary);
	}

	.chart-wrapper {
		height: 300px;
		position: relative;
		background: rgba(0, 0, 0, 0.2);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		padding: 1rem;
	}
</style>
