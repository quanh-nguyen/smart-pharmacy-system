import { apiEnabled, apiRequest } from './api-client.js';
import { currentOrders, createOrder, confirmOrder, watchOrders } from './care-client.js';
import * as demo from './messaging-demo/workflow.js';

export const saveFeedback = apiEnabled
  ? (_role, _email, body) => apiRequest('/api/care/feedback', { method: 'POST', body: { body } })
  : demo.saveFeedback;
export const listDemoOrders = apiEnabled ? currentOrders : demo.listDemoOrders;
export const sendDemoOrder = apiEnabled ? createOrder : demo.sendDemoOrder;
export const advanceDemoOrder = apiEnabled ? confirmOrder : demo.advanceDemoOrder;
export const watchDemoOrders = apiEnabled ? watchOrders : demo.watchDemoOrders;
export function invoiceData(order) {
  const data = demo.invoiceData(order);
  return apiEnabled ? { ...data, isDemo: false, status: 'Đã xác nhận' } : data;
}
