declare global {
	type PrescriptionQueueMessage = {
		prescriptionId: number;
		versionId: number;
	};

	type PrescriptionQueueProducer = {
		send(message: PrescriptionQueueMessage): Promise<void>;
	};

	namespace App {
		interface Platform {
			env: {
				PRESCRIPTION_QUEUE?: PrescriptionQueueProducer;
				DB?: any; // D1Database
			};
			context?: {
				waitUntil(promise: Promise<any>): void;
			};
		}

		interface Locals {
			authenticated: boolean;
			user: import('$lib/server/auth').User | null;
		}
	}
}

export {};
