<script lang="ts">
	import '../../app.css';
	import Header from '$lib/Header.svelte';
	import { page } from '$app/stores';

	let { children } = $props();

	const subNavItems = [
		{ href: '/pharmacy', label: 'Dashboard', exact: true },
		{ href: '/pharmacy/products', label: 'Products' },
		{ href: '/pharmacy/inventory', label: 'Inventory' },
		{ href: '/pharmacy/suppliers', label: 'Suppliers' },
		{ href: '/pharmacy/orders', label: 'Orders' },
		{ href: '/pharmacy/sales', label: 'Sales' },
		{ href: '/pharmacy/reports', label: 'Reports' }
	];

	const isSubNavActive = (href: string, exact?: boolean) => {
		if (exact) return $page.url.pathname === href;
		return $page.url.pathname.startsWith(href);
	};
</script>

<main class="shell">
	<div class="bg-glow bg-glow-1"></div>
	<div class="bg-glow bg-glow-2"></div>
	<div class="bg-glow bg-glow-3"></div>

	<div class="content-wrapper">
		<Header />

		<nav class="pharmacy-subnav" aria-label="Pharmacy navigation">
			{#each subNavItems as item}
				<a 
					href={item.href} 
					class:active={isSubNavActive(item.href, item.exact)}
				>
					{item.label}
				</a>
			{/each}
		</nav>

		{@render children()}
	</div>
</main>

<style>
	.shell {
		min-height: 100vh;
		position: relative;
	}

	.content-wrapper {
		position: relative;
		z-index: 1;
		max-width: 1400px;
		margin: 0 auto;
		padding: 2rem;
	}

	.pharmacy-subnav {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 6px;
		margin-top: 1.5rem;
		margin-bottom: 1.5rem;
		background: var(--bg-panel);
		backdrop-filter: blur(12px);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-lg);
		overflow-x: auto;
	}

	.pharmacy-subnav a {
		padding: 10px 18px;
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--text-secondary);
		text-decoration: none;
		border-radius: var(--radius-md);
		white-space: nowrap;
		transition: all 0.3s ease;
	}

	.pharmacy-subnav a:hover {
		color: var(--text-primary);
		background: rgba(255, 255, 255, 0.05);
	}

	.pharmacy-subnav a.active {
		color: var(--bg-page);
		background: var(--primary-glow);
		box-shadow: 0 0 15px rgba(74, 222, 128, 0.3);
	}

	@media (max-width: 768px) {
		.content-wrapper {
			padding: 1rem;
		}

		.pharmacy-subnav {
			margin-top: 1rem;
			margin-bottom: 1rem;
		}

		.pharmacy-subnav a {
			padding: 8px 14px;
			font-size: 0.8rem;
		}
	}
</style>
