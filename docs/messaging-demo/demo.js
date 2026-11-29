import { mountMessaging } from '../messaging.js';

import { demoRequest } from './demo-data.js';

mountMessaging(document.querySelector('#customer'), { role: 'customer', request: demoRequest('customer') });
mountMessaging(document.querySelector('#owner'), { role: 'pharmacy', request: demoRequest('pharmacy') });
