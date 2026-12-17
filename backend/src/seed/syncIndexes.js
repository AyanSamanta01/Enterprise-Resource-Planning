import 'dotenv/config';
import { pathToFileURL } from 'url';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { AuditLogModel } from '../models/AuditLog.js';
import { EmailVerificationTokenModel } from '../models/EmailVerificationToken.js';
import { InventoryItemModel } from '../models/InventoryItem.js';
import { InventoryMovementModel } from '../models/InventoryMovement.js';
import { MlModelRegistryModel } from '../models/MlModelRegistry.js';
import { NotificationModel } from '../models/Notification.js';
import { PriceAlertModel } from '../models/PriceAlert.js';
import { PriceForecastModel } from '../models/PriceForecast.js';
import { PriceHistoryModel } from '../models/PriceHistory.js';
import { ProductModel } from '../models/Product.js';
import { PurchaseOrderModel } from '../models/PurchaseOrder.js';
import { RefreshTokenModel } from '../models/RefreshToken.js';
import { SupplierModel } from '../models/Supplier.js';
import { UserModel } from '../models/User.js';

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
        PurchaseOrderModel.syncIndexes(),
        NotificationModel.syncIndexes(),
        PriceAlertModel.syncIndexes(),
    ]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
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
