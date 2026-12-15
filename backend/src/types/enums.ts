export enum Role {
  ADMIN = 'ADMIN',
  MANAGER = 'MANAGER',
  VIEWER = 'VIEWER',
}

export enum AvailabilityStatus {
  IN_STOCK = 'IN_STOCK',
  LOW_STOCK = 'LOW_STOCK',
  OUT_OF_STOCK = 'OUT_OF_STOCK',
}

export enum MovementType {
  RESTOCK = 'RESTOCK',
  SALE_OR_ISSUE = 'SALE_OR_ISSUE',
  ADJUSTMENT = 'ADJUSTMENT',
  RETURN = 'RETURN',
}

export enum PriceSourceType {
  SUPPLIER_FEED = 'SUPPLIER_FEED',
  MARKET_SURVEY = 'MARKET_SURVEY',
  MANUAL_ENTRY = 'MANUAL_ENTRY',
}

export enum Recommendation {
  BUY_NOW = 'BUY_NOW',
  WAIT = 'WAIT',
  HOLD = 'HOLD',
}
