import { neon } from '@neondatabase/serverless';
import { error, fail, redirect } from '@sveltejs/kit';
import { DATABASE_URL } from '$lib/server/config';
import { 
	getPurchaseOrderById, 
	updatePurchaseOrderStatus, 
	receivePurchaseOrder, 
	deletePurchaseOrderItem,
	getProductById,
	type ReceiveItemData
} from '$lib/server/pharmacy';
import { getAppSettings } from '$lib/server/db';
import type { PageServerLoad, Actions } from './$types';

const sql = neon(DATABASE_URL || 'postgresql://placeholder:placeholder@invalid.invalid/database?sslmode=require');

export const load: PageServerLoad = async ({ params }) => {
	const id = parseInt(params.id, 10);
	if (isNaN(id)) {
		error(400, 'Invalid order ID');
	}

	const [order, settings] = await Promise.all([
		getPurchaseOrderById(sql, id),
		getAppSettings()
	]);

	if (!order) {
		error(404, 'Order not found');
	}

	// For orders that can be received, get product details for each item
	type ItemWithProduct = {
		item: NonNullable<typeof order.items>[number];
		product: Awaited<ReturnType<typeof getProductById>> | null;
	};
	let itemsWithProducts: ItemWithProduct[] = [];

	if (order.items && order.items.length > 0 && (order.status === 'ordered' || order.status === 'partial')) {
		itemsWithProducts = await Promise.all(
			order.items.map(async (item): Promise<ItemWithProduct> => ({
				item,
				product: await getProductById(sql, item.productId)
			}))
		);
	}

	return {
		order,
		settings,
		itemsWithProducts
	};
};

export const actions: Actions = {
	updateStatus: async ({ params, request }) => {
		const id = parseInt(params.id, 10);
		const formData = await request.formData();
		const status = formData.get('status') as string;

		if (!status) {
			return fail(400, { error: 'Status is required' });
		}

		try {
			await updatePurchaseOrderStatus(sql, id, status);
			return { success: true, message: `Order status updated to ${status}` };
		} catch (err) {
			console.error('Error updating status:', err);
			return fail(500, { error: 'Failed to update order status' });
		}
	},

	receive: async ({ params, request }) => {
		const id = parseInt(params.id, 10);
		const formData = await request.formData();
		const itemsJson = formData.get('items') as string;

		if (!itemsJson) {
			return fail(400, { error: 'No items data provided' });
		}

		let items: ReceiveItemData[];
		try {
			items = JSON.parse(itemsJson);
		} catch {
			return fail(400, { error: 'Invalid items data' });
		}

		if (items.length === 0) {
			return fail(400, { error: 'No items to receive' });
		}

		try {
			// Using a placeholder user ID (1) for now
			await receivePurchaseOrder(sql, id, items, 1);
			return { success: true, message: 'Items received successfully. Stock has been updated.' };
		} catch (err) {
			console.error('Error receiving order:', err);
			const errorMessage = err instanceof Error ? err.message : 'Failed to receive order';
			return fail(500, { error: errorMessage });
		}
	},

	deleteItem: async ({ request }) => {
		const formData = await request.formData();
		const itemId = parseInt(formData.get('itemId') as string, 10);

		if (!itemId) {
			return fail(400, { error: 'Item ID is required' });
		}

		try {
			await deletePurchaseOrderItem(sql, itemId);
			return { success: true, message: 'Item removed from order' };
		} catch (err) {
			console.error('Error deleting item:', err);
			return fail(500, { error: 'Failed to delete item' });
		}
	},

	cancel: async ({ params }) => {
		const id = parseInt(params.id, 10);

		try {
			await updatePurchaseOrderStatus(sql, id, 'cancelled');
			redirect(303, '/pharmacy/orders');
		} catch (err) {
			console.error('Error cancelling order:', err);
			return fail(500, { error: 'Failed to cancel order' });
		}
	}
};
