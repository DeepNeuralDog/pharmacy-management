import { neon } from '@neondatabase/serverless';
import { DATABASE_URL } from '$lib/server/config';
import { getAppSettings } from '$lib/server/db';
import type { PageServerLoad } from './$types';

const sql = neon(DATABASE_URL || 'postgresql://placeholder:placeholder@invalid.invalid/database?sslmode=require');

export const load: PageServerLoad = async ({ url }) => {
	const period = url.searchParams.get('period') || '7d';
	
	// Calculate date range
	const endDate = new Date();
	let startDate = new Date();
	switch (period) {
		case '7d': startDate.setDate(startDate.getDate() - 7); break;
		case '30d': startDate.setDate(startDate.getDate() - 30); break;
		case '90d': startDate.setDate(startDate.getDate() - 90); break;
		case '1y': startDate.setFullYear(startDate.getFullYear() - 1); break;
	}

	// Get sales summary
	const salesSummary = await sql`
		SELECT 
			COUNT(*)::INTEGER as total_sales,
			COALESCE(SUM(total), 0)::NUMERIC as total_revenue,
			COALESCE(AVG(total), 0)::NUMERIC as avg_sale,
			COALESCE(SUM(CASE WHEN status = 'refunded' THEN total ELSE 0 END), 0)::NUMERIC as refunds
		FROM sales
		WHERE created_at >= ${startDate} AND created_at <= ${endDate}
	` as Record<string, unknown>[];

	// Get daily sales for chart
	const dailySales = await sql`
		SELECT 
			DATE(created_at) as date,
			COUNT(*)::INTEGER as count,
			COALESCE(SUM(total), 0)::NUMERIC as total
		FROM sales
		WHERE created_at >= ${startDate} AND created_at <= ${endDate} AND status = 'completed'
		GROUP BY DATE(created_at)
		ORDER BY date ASC
	` as Record<string, unknown>[];

	// Get top selling products
	const topProducts = await sql`
		SELECT 
			p.id,
			p.brand_name,
			p.strength,
			SUM(si.quantity)::INTEGER as quantity_sold,
			COALESCE(SUM(si.total), 0)::NUMERIC as revenue
		FROM sale_items si
		JOIN products p ON si.product_id = p.id
		JOIN sales s ON si.sale_id = s.id
		WHERE s.created_at >= ${startDate} AND s.created_at <= ${endDate} AND s.status = 'completed'
		GROUP BY p.id, p.brand_name, p.strength
		ORDER BY quantity_sold DESC
		LIMIT 10
	` as Record<string, unknown>[];

	// Get sales by payment method
	const paymentMethods = await sql`
		SELECT 
			payment_method,
			COUNT(*)::INTEGER as count,
			COALESCE(SUM(total), 0)::NUMERIC as total
		FROM sales
		WHERE created_at >= ${startDate} AND created_at <= ${endDate} AND status = 'completed'
		GROUP BY payment_method
	` as Record<string, unknown>[];

	// Get inventory value
	const inventoryValue = await sql`
		SELECT 
			COALESCE(SUM(sb.quantity * p.purchase_price), 0)::NUMERIC as cost_value,
			COALESCE(SUM(sb.quantity * p.selling_price), 0)::NUMERIC as retail_value
		FROM stock_batches sb
		JOIN products p ON sb.product_id = p.id
		WHERE sb.quantity > 0
	` as Record<string, unknown>[];

	// Get low stock products count
	const lowStockCount = await sql`
		SELECT COUNT(DISTINCT p.id)::INTEGER as count
		FROM products p
		LEFT JOIN stock_batches sb ON sb.product_id = p.id AND sb.quantity > 0
		WHERE p.status = 'active'
		GROUP BY p.id, p.reorder_level
		HAVING COALESCE(SUM(sb.quantity), 0) <= p.reorder_level
	` as Record<string, unknown>[];

	// Get expiring products count
	const expiringCount = await sql`
		SELECT COUNT(DISTINCT product_id)::INTEGER as count
		FROM stock_batches
		WHERE quantity > 0 AND expiry_date BETWEEN CURRENT_DATE AND CURRENT_DATE + 30
	` as Record<string, unknown>[];

	const settings = await getAppSettings();

	return {
		period,
		salesSummary: {
			totalSales: Number(salesSummary[0]?.total_sales) || 0,
			totalRevenue: Number(salesSummary[0]?.total_revenue) || 0,
			avgSale: Number(salesSummary[0]?.avg_sale) || 0,
			refunds: Number(salesSummary[0]?.refunds) || 0
		},
		dailySales: dailySales.map(row => ({
			date: row.date as string,
			count: row.count as number,
			total: Number(row.total)
		})),
		topProducts: topProducts.map(row => ({
			id: row.id as number,
			brandName: row.brand_name as string,
			strength: row.strength as string | null,
			quantitySold: row.quantity_sold as number,
			revenue: Number(row.revenue)
		})),
		paymentMethods: paymentMethods.map(row => ({
			method: row.payment_method as string || 'Unknown',
			count: row.count as number,
			total: Number(row.total)
		})),
		inventoryValue: {
			costValue: Number(inventoryValue[0]?.cost_value) || 0,
			retailValue: Number(inventoryValue[0]?.retail_value) || 0
		},
		lowStockCount: lowStockCount.length || 0,
		expiringCount: Number(expiringCount[0]?.count) || 0,
		settings
	};
};
