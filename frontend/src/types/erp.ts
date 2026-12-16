export type Role = 'ADMIN' | 'MANAGER' | 'VIEWER';
export type AvailabilityStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
export type MovementType = 'RESTOCK' | 'SALE_OR_ISSUE' | 'ADJUSTMENT' | 'RETURN';
export type PriceSourceType = 'SUPPLIER_FEED' | 'MARKET_SURVEY' | 'MANUAL_ENTRY';
export type Recommendation = 'BUY_NOW' | 'WAIT' | 'HOLD';

export interface UserAddress {
  street: string;
  area: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  phone?: string;
  dob?: string;
  address?: UserAddress;
  isActive: boolean;
  isEmailVerified?: boolean;
}

export interface Supplier {
  id: string;
  name: string;
  contactEmail: string;
  phone: string;
  region: string;
  reliabilityScore: number;
}

export interface InventoryItem {
  id: string;
  productId: string;
  supplierId: string;
  availableQty: number;
  reservedQty: number;
  unitCost: number;
  availabilityStatus: AvailabilityStatus;
  lastRestockedAt: string | null;
  updatedAt: string;
  supplier: {
    id: string;
    name: string;
    region: string;
    reliabilityScore: number;
  };
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  reorderLevel: number;
  targetSafetyStock: number;
  totalAvailableQty: number;
  totalReservedQty: number;
  availabilityStatus: AvailabilityStatus;
  supplierCount: number;
  latestPrice: number | null;
  priceChangePct: number;
  latestRecommendation: Recommendation | null;
  inventoryItems: InventoryItem[];
  createdAt: string;
  updatedAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface DashboardKpis {
  kpis: {
    totalProducts: number;
    inStockCount: number;
    lowStockCount: number;
    outOfStockCount: number;
    suppliersCount: number;
    pricePointsCount: number;
    totalInventoryValue: number;
    recommendationCounts: Record<Recommendation, number>;
  };
  lowStockProducts: Array<{
    id: string;
    sku: string;
    name: string;
    unit: string;
    availableQty: number;
    reorderLevel: number;
    status: AvailabilityStatus;
  }>;
  topPriceMovers: Array<{
    id: string;
    sku: string;
    name: string;
    latestPrice: number;
    changePct: number;
    recommendation: Recommendation | null;
  }>;
  recentAuditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    metadataJson: Record<string, unknown>;
    createdAt: string;
    user: { id: string; name: string; role: Role } | null;
  }>;
}

export interface PriceHistoryPoint {
  id: string;
  productId: string;
  supplierId: string | null;
  price: number;
  currency: string;
  sourceType: PriceSourceType;
  recordedAt: string;
  supplier?: { id: string; name: string; region: string } | null;
}

export interface VendorQuote {
  supplierId: string;
  supplierName: string;
  region: string;
  contactEmail: string;
  phone: string;
  reliabilityScore: number;
  quotedPrice: number | null;
  currency: string;
  sourceType: string;
  priceRecordedAt: string | null;
  availableQty: number;
  reservedQty: number;
  availabilityStatus: AvailabilityStatus;
}

export interface ForecastPoint {
  id: string;
  productId: string;
  horizonDays: number;
  targetDate: string;
  predictedPrice: number;
  lowerBound: number;
  upperBound: number;
  modelName: string;
  modelVersion: string;
  mape: number;
  recommendation: Recommendation;
  createdAt: string;
}

export interface ForecastResponse {
  product: {
    id: string;
    sku: string;
    name: string;
    category: string;
    unit: string;
  };
  horizonDays: number;
  hasForecast?: boolean;
  usedFallback?: boolean;
  modelName: string | null;
  modelVersion: string | null;
  mape: number | null;
  generatedAt?: string | null;
  metrics?: {
    mae: number;
    rmse: number;
    mape: number;
    directional_accuracy: number;
    baseline_mape?: number;
    sample_count: number;
  };
  currentPrice: number | null;
  predictedEndPrice: number | null;
  predictedMeanPrice: number | null;
  recommendation: Recommendation | null;
  recommendationReason: string | null;
  history?: Array<{
    id: string;
    price: number;
    currency: string;
    recordedAt: string;
    sourceType: PriceSourceType;
  }>;
  forecasts: ForecastPoint[];
}
