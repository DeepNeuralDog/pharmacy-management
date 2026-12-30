export type CurrencySettings = {
	currencyCode: string;
	usdToCurrencyRate: number;
};

export const formatCurrency = (value: number | null, settings: CurrencySettings) =>
	value === null
		? 'Unavailable'
		: new Intl.NumberFormat(undefined, {
				style: 'currency',
				currency: settings.currencyCode,
				maximumFractionDigits: 2
			}).format(value);

// Use this when converting from USD to local currency
export const formatCurrencyFromUsd = (valueInUsd: number | null, settings: CurrencySettings) =>
	valueInUsd === null
		? 'Unavailable'
		: new Intl.NumberFormat(undefined, {
				style: 'currency',
				currency: settings.currencyCode,
				maximumFractionDigits: 2
			}).format(valueInUsd * settings.usdToCurrencyRate);

export const formatUsd = (value: number | null) =>
	value === null ? 'Unavailable' : `$${value.toFixed(6)}`;
