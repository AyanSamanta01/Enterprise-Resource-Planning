export const Role = Object.freeze({
  ADMIN: 'ADMIN',
  MANAGER: 'MANAGER',
  VIEWER: 'VIEWER',
});

export const ApprovalStatus = Object.freeze({
  APPROVED: 'APPROVED',
  PENDING: 'PENDING',
  REJECTED: 'REJECTED',
});

export const AvailabilityStatus = Object.freeze({
  IN_STOCK: 'IN_STOCK',
  LOW_STOCK: 'LOW_STOCK',
  OUT_OF_STOCK: 'OUT_OF_STOCK',
});

export const MovementType = Object.freeze({
  RESTOCK: 'RESTOCK',
  SALE_OR_ISSUE: 'SALE_OR_ISSUE',
  ADJUSTMENT: 'ADJUSTMENT',
  RETURN: 'RETURN',
});

export const PriceSourceType = Object.freeze({
  SUPPLIER_FEED: 'SUPPLIER_FEED',
  MARKET_SURVEY: 'MARKET_SURVEY',
  MANUAL_ENTRY: 'MANUAL_ENTRY',
});

export const Recommendation = Object.freeze({
  BUY_NOW: 'BUY_NOW',
  WAIT: 'WAIT',
  HOLD: 'HOLD',
});

export const PurchaseOrderStatus = Object.freeze({
  DRAFT: 'DRAFT',
  APPROVED: 'APPROVED',
  RECEIVED: 'RECEIVED',
  CANCELLED: 'CANCELLED',
});

export const PriceAlertType = Object.freeze({
  TARGET_PRICE: 'TARGET_PRICE',
  LOWEST_RATE: 'LOWEST_RATE',
});

export const PriceAlertDirection = Object.freeze({
  BELOW: 'BELOW',
  ABOVE: 'ABOVE',
});

export const NotificationType = Object.freeze({
  PRICE_TARGET_REACHED: 'PRICE_TARGET_REACHED',
  LOWEST_PRICE_REACHED: 'LOWEST_PRICE_REACHED',
  ADMIN_ROLE_APPLICATION: 'ADMIN_ROLE_APPLICATION',
  LOW_STOCK_ALERT: 'LOW_STOCK_ALERT',
  PO_STATUS_UPDATE: 'PO_STATUS_UPDATE',
  SYSTEM: 'SYSTEM',
});
