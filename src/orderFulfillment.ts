export const fulfillmentStatuses = ['todo', 'processing', 'packed', 'shipped', 'delivered', 'cancelled'] as const;
export type FulfillmentStatus = typeof fulfillmentStatuses[number];
export const statusLabels: Record<FulfillmentStatus, string> = {
  todo: 'To do', processing: 'Processing', packed: 'Ready to ship',
  shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled',
};
export const openStatuses: FulfillmentStatus[] = ['todo', 'processing', 'packed'];
export const carriers = ['USPS', 'UPS', 'FedEx', 'DHL', 'Other'] as const;
export type Fulfillment = {
  status: FulfillmentStatus;
  carrier: string;
  trackingNumber: string;
  trackingUrl: string;
  emailedAt?: string;
  version: number;
};
export const initialFulfillment: Fulfillment = { status: 'todo', carrier: '', trackingNumber: '', trackingUrl: '', version: 0 };
export const isFulfillmentStatus = (value: unknown): value is FulfillmentStatus =>
  fulfillmentStatuses.some(status => status === value);

export const isSizeOption = (name: string) => /\bsizes?\b|^small$/i.test(name.trim());

export function trackingMessage(orderNumber: string, name: string, fulfillment: Fulfillment) {
  return {
    subject: 'Tracking for EOMC order #' + orderNumber,
    text: [
      'Hi ' + name + ',',
      'Here are the tracking details for your Eyes Open Mouths Closed order #' + orderNumber + '.',
      'Carrier: ' + fulfillment.carrier + '\nTracking number: ' + fulfillment.trackingNumber,
      fulfillment.trackingUrl ? 'Track your package: ' + fulfillment.trackingUrl : '',
      'Eyes Open Mouths Closed',
    ].filter(Boolean).join('\n\n'),
  };
}
