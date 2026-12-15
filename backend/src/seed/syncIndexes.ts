import 'dotenv/config';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { AuditLogModel } from '../models/AuditLog';
import { EmailVerificationTokenModel } from '../models/EmailVerificationToken';
import { InventoryItemModel } from '../models/InventoryItem';
import { InventoryMovementModel } from '../models/InventoryMovement';
import { MlModelRegistryModel } from '../models/MlModelRegistry';
import { PriceForecastModel } from '../models/PriceForecast';
import { PriceHistoryModel } from '../models/PriceHistory';
import { ProductModel } from '../models/Product';
import { RefreshTokenModel } from '../models/RefreshToken';
import { SupplierModel } from '../models/Supplier';
import { UserModel } from '../models/User';

export async function syncAllIndexes() {
  await Promise.all([
    UserModel.syncIndexes(),
    RefreshTokenModel.syncIndexes(),
    EmailVerificationTokenModel.syncIndexes(),
    SupplierModel.syncIndexes(),
    ProductModel.syncIndexes(),
    InventoryItemModel.syncIndexes(),
    InventoryMovementModel.syncIndexes(),
    PriceHistoryModel.syncIndexes(),
    PriceForecastModel.syncIndexes(),
    AuditLogModel.syncIndexes(),
    MlModelRegistryModel.syncIndexes(),
  ]);
}

if (require.main === module) {
  connectDatabase()
    .then(syncAllIndexes)
    .then(() => {
      console.log('All MongoDB Mongoose indexes synchronized successfully.');
    })
    .catch((err) => {
      console.error('Failed to sync indexes:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await disconnectDatabase();
    });
}
