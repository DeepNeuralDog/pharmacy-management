import { neon } from '@neondatabase/serverless';
import { DATABASE_URL } from '$lib/server/config';
import type { PageServerLoad } from './$types';

const sql = neon(DATABASE_URL || 'postgresql://placeholder:placeholder@invalid.invalid/database?sslmode=require');

interface InventoryItem {
	productId: number;
	batchId: number;
	brandName: string;
	genericName: string | null;
	strength: string | null;
	batchNumber: string;
	quantity: number;
	expiryDate: Date;
	reorderLevel: number;
	currentStock: number;
	daysToExpiry: number;
}

export const load: PageServerLoad = async ({ url }) => {
	const tab = url.searchParams.get('tab') || 'low-stock';

	// Get low stock items (current stock <= reorder level)
	const lowStockItems = await sql`
		SELECT 
			p.id as product_id,
			p.brand_name,
			p.generic_name,
			p.strength,
			p.base_unit,
			p.primary_pack_name,
			p.units_per_primary_pack,
			p.primary_packs_per_box,
			p.reorder_level,
			COALESCE(SUM(sb.quantity), 0)::INTEGER as current_stock
		FROM products p
		LEFT JOIN stock_batches sb ON sb.product_id = p.id AND sb.quantity > 0
		WHERE p.status = 'active'
		GROUP BY p.id
		HAVING COALESCE(SUM(sb.quantity), 0) <= p.reorder_level
		ORDER BY COALESCE(SUM(sb.quantity), 0) ASC
		LIMIT 100
	` as Record<string, unknown>[];

	// Get expiring soon items (within 90 days, not expired)
	const expiringSoonItems = await sql`
		SELECT 
			p.id as product_id,
			sb.id as batch_id,
			p.brand_name,
			p.generic_name,
			p.strength,
			sb.batch_number,
			sb.quantity,
			sb.expiry_date,
			p.reorder_level,
			(sb.expiry_date::DATE - CURRENT_DATE) as days_to_expiry
		FROM stock_batches sb
		JOIN products p ON sb.product_id = p.id
		WHERE sb.quantity > 0 
		AND sb.expiry_date > CURRENT_DATE 
		AND sb.expiry_date <= CURRENT_DATE + 90
		AND p.status = 'active'
		ORDER BY sb.expiry_date ASC
		LIMIT 100
	` as Record<string, unknown>[];

	// Get expired items
	const expiredItems = await sql`
		SELECT 
			p.id as product_id,
			sb.id as batch_id,
			p.brand_name,
			p.generic_name,
			p.strength,
			sb.batch_number,
			sb.quantity,
			sb.expiry_date,
			p.reorder_level,
			(CURRENT_DATE - sb.expiry_date::DATE) as days_expired
		FROM stock_batches sb
		JOIN products p ON sb.product_id = p.id
		WHERE sb.quantity > 0 
		AND sb.expiry_date < CURRENT_DATE
		AND p.status = 'active'
		ORDER BY sb.expiry_date ASC
		LIMIT 100
	` as Record<string, unknown>[];

	// Summary counts
	const summaryResult = await sql`
		SELECT 
			(SELECT COUNT(*) FROM (
				SELECT p.id
				FROM products p
				LEFT JOIN stock_batches sb ON sb.product_id = p.id AND sb.quantity > 0
				WHERE p.status = 'active'
				GROUP BY p.id, p.reorder_level
				HAVING COALESCE(SUM(sb.quantity), 0) <= p.reorder_level
			) low_stock_subquery) as low_stock_count,
			(SELECT COUNT(*) FROM stock_batches 
			 WHERE quantity > 0 AND expiry_date > CURRENT_DATE AND expiry_date <= CURRENT_DATE + 90) as expiring_count,
			(SELECT COUNT(*) FROM stock_batches 
			 WHERE quantity > 0 AND expiry_date < CURRENT_DATE) as expired_count
	` as Record<string, unknown>[];

	return {
		tab,
		lowStockItems: lowStockItems.map(row => ({
			productId: row.product_id as number,
			brandName: row.brand_name as string,
			genericName: row.generic_name as string | null,
			strength: row.strength as string | null,
			baseUnit: (row.base_unit as string) || 'piece',
			primaryPackName: row.primary_pack_name as string | null,
			unitsPerPrimaryPack: (row.units_per_primary_pack as number) || 1,
			primaryPacksPerBox: (row.primary_packs_per_box as number) || 1,
			reorderLevel: row.reorder_level as number,
			currentStock: row.current_stock as number
		})),
		expiringSoonItems: expiringSoonItems.map(row => ({
			productId: row.product_id as number,
			batchId: row.batch_id as number,
			brandName: row.brand_name as string,
			genericName: row.generic_name as string | null,
			strength: row.strength as string | null,
			batchNumber: row.batch_number as string,
			quantity: row.quantity as number,
			expiryDate: row.expiry_date as Date,
			reorderLevel: row.reorder_level as number,
			daysToExpiry: row.days_to_expiry as number
		})),
		expiredItems: expiredItems.map(row => ({
			productId: row.product_id as number,
			batchId: row.batch_id as number,
			brandName: row.brand_name as string,
			genericName: row.generic_name as string | null,
			strength: row.strength as string | null,
			batchNumber: row.batch_number as string,
			quantity: row.quantity as number,
			expiryDate: row.expiry_date as Date,
			reorderLevel: row.reorder_level as number,
			daysExpired: row.days_expired as number
		})),
		summary: {
			lowStockCount: lowStockItems.length,
			expiringCount: expiringSoonItems.length,
			expiredCount: expiredItems.length
		}
	};
};
