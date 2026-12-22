// How a bill being paid in parts was split, kept while the app is open: { n } equal parts, or
// { n: 0 } for amounts typed one by one. When the app is closed it is forgotten, and the bill goes
// on as typed amounts, with what was paid so far.
export const plans = new Map();

// How many equal parts a bill was split into on this device, or null (Payments: "Split · 1 of 3 paid").
export const splitParts = (orderId) => plans.get(orderId)?.n || null;
