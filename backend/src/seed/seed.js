import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { AuditLogModel } from '../models/AuditLog.js';
import { EmailVerificationTokenModel } from '../models/EmailVerificationToken.js';
import { InventoryItemModel } from '../models/InventoryItem.js';
import { InventoryMovementModel } from '../models/InventoryMovement.js';
import { MlModelRegistryModel } from '../models/MlModelRegistry.js';
import { PriceForecastModel } from '../models/PriceForecast.js';
import { PriceHistoryModel } from '../models/PriceHistory.js';
import { ProductModel } from '../models/Product.js';
import { RefreshTokenModel } from '../models/RefreshToken.js';
import { SupplierModel } from '../models/Supplier.js';
import { UserModel } from '../models/User.js';
import { MovementType, PriceSourceType, Recommendation, Role, } from '../constants/enums.js';
import { computeAvailabilityStatus } from '../utils/availability.js';
import { syncAllIndexes } from './syncIndexes.js';

function seededRandom(seed) {
    let state = seed % 2147483647;
    if (state <= 0)
        state += 2147483646;
    return () => {
        state = (state * 16807) % 2147483647;
        return (state - 1) / 2147483646;
    };
}

async function main() {
    console.log('Connecting to MongoDB Atlas for seeding...');
    await connectDatabase();
    await syncAllIndexes();

    await Promise.all([
        AuditLogModel.deleteMany({}),
        MlModelRegistryModel.deleteMany({}),
        PriceForecastModel.deleteMany({}),
        PriceHistoryModel.deleteMany({}),
        InventoryMovementModel.deleteMany({}),
        InventoryItemModel.deleteMany({}),
        ProductModel.deleteMany({}),
        SupplierModel.deleteMany({}),
        RefreshTokenModel.deleteMany({}),
        EmailVerificationTokenModel.deleteMany({}),
        UserModel.deleteMany({}),
    ]);

    const passwordRounds = 10;
    const [adminHash, managerHash, viewerHash] = await Promise.all([
        bcrypt.hash('Admin@123', passwordRounds),
        bcrypt.hash('Manager@123', passwordRounds),
        bcrypt.hash('Viewer@123', passwordRounds),
    ]);

    const verifiedAt = new Date();
    const [admin, manager] = await UserModel.insertMany([
        {
            name: 'Ronit Rajak (Admin)',
            email: 'admin@erp.local',
            passwordHash: adminHash,
            role: Role.ADMIN,
            isActive: true,
            isEmailVerified: true,
            emailVerifiedAt: verifiedAt,
        },
        {
            name: 'Akash Paul (Procurement Manager)',
            email: 'manager@erp.local',
            passwordHash: managerHash,
            role: Role.MANAGER,
            isActive: true,
            isEmailVerified: true,
            emailVerifiedAt: verifiedAt,
        },
        {
            name: 'Roshni Shaw (Analyst Viewer)',
            email: 'viewer@erp.local',
            passwordHash: viewerHash,
            role: Role.VIEWER,
            isActive: true,
            isEmailVerified: true,
            emailVerifiedAt: verifiedAt,
        },
    ]);

    const suppliers = await SupplierModel.insertMany([
        {
            name: 'Bharat Industrial Metals Ltd',
            contactEmail: 'quotes@bharatmetals.in',
            phone: '+91-98201-11223',
            region: 'Mumbai, MH',
            reliabilityScore: 0.95,
        },
        {
            name: 'Deccan Agro & Commodities',
            contactEmail: 'supply@deccanagro.in',
            phone: '+91-98450-44556',
            region: 'Pune, MH',
            reliabilityScore: 0.91,
        },
        {
            name: 'Gujarat PetroPolymers Co',
            contactEmail: 'desk@gujpolymers.in',
            phone: '+91-98980-77889',
            region: 'Ahmedabad, GJ',
            reliabilityScore: 0.88,
        },
        {
            name: 'Southern Core Logistics & Supply',
            contactEmail: 'orders@southerncore.in',
            phone: '+91-99001-33445',
            region: 'Bengaluru, KA',
            reliabilityScore: 0.93,
        },
    ]);

    const productConfigs = [
        {
            sku: 'STL-REB-500',
            name: 'TMT Steel Rebar Fe-500D',
            category: 'Metals',
            unit: 'ton',
            reorderLevel: 40,
            targetSafetyStock: 100,
            basePrice: 56500,
            dailyTrend: 42,
            volatility: 480,
            stockSplits: [48, 36],
        },
        {
            sku: 'COP-CAT-99',
            name: 'Refined Copper Cathode Grade-A',
            category: 'Metals',
            unit: 'kg',
            reorderLevel: 300,
            targetSafetyStock: 750,
            basePrice: 845,
            dailyTrend: 1.15,
            volatility: 11,
            stockSplits: [140, 90],
        },
        {
            sku: 'HDPE-GRN-01',
            name: 'HDPE Blow-Molding Granules',
            category: 'Polymers',
            unit: 'kg',
            reorderLevel: 500,
            targetSafetyStock: 1200,
            basePrice: 118,
            dailyTrend: -0.14,
            volatility: 2.2,
            stockSplits: [420, 380],
        },
        {
            sku: 'CEM-OPC-53',
            name: 'Portland Cement OPC 53 Grade',
            category: 'Construction',
            unit: 'bag',
            reorderLevel: 250,
            targetSafetyStock: 600,
            basePrice: 395,
            dailyTrend: 0.45,
            volatility: 5.5,
            stockSplits: [0, 0],
        },
        {
            sku: 'ALU-SHT-6061',
            name: 'Industrial Aluminum Sheet 6061',
            category: 'Metals',
            unit: 'kg',
            reorderLevel: 200,
            targetSafetyStock: 500,
            basePrice: 278,
            dailyTrend: 0.35,
            volatility: 4.5,
            stockSplits: [210, 140],
        },
        {
            sku: 'AGR-BAS-01',
            name: 'Basmati Rice Export Grade-A',
            category: 'Agro',
            unit: 'quintal',
            reorderLevel: 60,
            targetSafetyStock: 150,
            basePrice: 8250,
            dailyTrend: -11.5,
            volatility: 125,
            stockSplits: [30, 20],
        },
        {
            sku: 'OIL-PLM-RBD',
            name: 'Refined RBD Palmolein Oil',
            category: 'Agro',
            unit: 'litre',
            reorderLevel: 800,
            targetSafetyStock: 2000,
            basePrice: 108,
            dailyTrend: 0.19,
            volatility: 1.9,
            stockSplits: [650, 520],
        },
        {
            sku: 'TEX-COT-40S',
            name: 'Combed Cotton Yarn 40s Count',
            category: 'Textiles',
            unit: 'kg',
            reorderLevel: 350,
            targetSafetyStock: 900,
            basePrice: 295,
            dailyTrend: -0.22,
            volatility: 4.0,
            stockSplits: [180, 120],
        },
    ];

    const today = new Date();
    today.setUTCHours(10, 0, 0, 0);

    for (let idx = 0; idx < productConfigs.length; idx += 1) {
        const cfg = productConfigs[idx];
        const rand = seededRandom(1001 + idx * 97);

        const product = await ProductModel.create({
            sku: cfg.sku,
            name: cfg.name,
            category: cfg.category,
            unit: cfg.unit,
            reorderLevel: cfg.reorderLevel,
            targetSafetyStock: cfg.targetSafetyStock,
        });

        const chosenSuppliers = [
            suppliers[idx % suppliers.length],
            suppliers[(idx + 1) % suppliers.length],
        ];

        const priceRows = [];
        let lastDayPrice = cfg.basePrice;

        for (let d = 119; d >= 0; d -= 1) {
            const date = new Date(today);
            date.setUTCDate(today.getUTCDate() - d);

            const dayIndex = 119 - d;
            const weeklyCycle = Math.sin((2 * Math.PI * dayIndex) / 7) * cfg.volatility * 0.45;
            const monthlyCycle = Math.cos((2 * Math.PI * dayIndex) / 30) * cfg.volatility * 0.6;
            const shock = (rand() - 0.48) * cfg.volatility;

            const marketPrice = Math.max(cfg.basePrice * 0.65, cfg.basePrice + cfg.dailyTrend * dayIndex + weeklyCycle + monthlyCycle + shock);
            lastDayPrice = Number(marketPrice.toFixed(2));

            priceRows.push({
                productId: product._id,
                supplierId: null,
                price: lastDayPrice,
                currency: 'INR',
                sourceType: PriceSourceType.MARKET_SURVEY,
                recordedAt: date,
            });

            if (d % 5 === 0 || d === 0) {
                priceRows.push({
                    productId: product._id,
                    supplierId: chosenSuppliers[0]._id,
                    price: Number((lastDayPrice * (0.975 + rand() * 0.03)).toFixed(2)),
                    currency: 'INR',
                    sourceType: PriceSourceType.SUPPLIER_FEED,
                    recordedAt: date,
                }, {
                    productId: product._id,
                    supplierId: chosenSuppliers[1]._id,
                    price: Number((lastDayPrice * (0.995 + rand() * 0.045)).toFixed(2)),
                    currency: 'INR',
                    sourceType: PriceSourceType.SUPPLIER_FEED,
                    recordedAt: date,
                });
            }
        }

        await PriceHistoryModel.insertMany(priceRows);

        for (let sIdx = 0; sIdx < chosenSuppliers.length; sIdx += 1) {
            const supplier = chosenSuppliers[sIdx];
            const qty = cfg.stockSplits[sIdx];
            const status = computeAvailabilityStatus(qty, cfg.reorderLevel);
            const unitCost = Number((lastDayPrice * (sIdx === 0 ? 0.98 : 1.01)).toFixed(2));

            await InventoryItemModel.create({
                productId: product._id,
                supplierId: supplier._id,
                availableQty: qty,
                reservedQty: qty > 20 ? Math.round(qty * 0.1) : 0,
                unitCost,
                availabilityStatus: status,
                lastRestockedAt: qty > 0 ? new Date(today.getTime() - 3 * 86400000) : null,
            });

            if (qty > 0) {
                await InventoryMovementModel.create({
                    productId: product._id,
                    supplierId: supplier._id,
                    changeQty: qty,
                    movementType: MovementType.RESTOCK,
                    reason: 'Initial opening stock balance',
                    performedBy: manager._id,
                });
            }
        }

        if (idx < 3) {
            const rec = cfg.dailyTrend > 0.3
                ? Recommendation.BUY_NOW
                : cfg.dailyTrend < -0.1
                    ? Recommendation.WAIT
                    : Recommendation.HOLD;

            const mape = Number((1.8 + idx * 0.6).toFixed(2));
            const forecastRows = [];
            for (let h = 1; h <= 14; h += 1) {
                const target = new Date(today);
                target.setUTCDate(today.getUTCDate() + h);
                const predicted = Number((lastDayPrice + cfg.dailyTrend * h * 1.4).toFixed(2));
                const margin = Number((cfg.volatility * 0.7 * Math.sqrt(h)).toFixed(2));
                forecastRows.push({
                    productId: product._id,
                    horizonDays: 14,
                    targetDate: target,
                    predictedPrice: predicted,
                    lowerBound: Number(Math.max(1, predicted - margin).toFixed(2)),
                    upperBound: Number((predicted + margin).toFixed(2)),
                    modelName: 'HistGradientBoostingRegressor',
                    modelVersion: 'seed-v1',
                    mape,
                    recommendation: rec,
                });
            }
            await PriceForecastModel.insertMany(forecastRows);

            await MlModelRegistryModel.create({
                productId: product._id,
                productName: product.name,
                status: 'TRAINED',
                modelName: 'HistGradientBoostingRegressor',
                modelVersion: 'seed-v1',
                artifactPath: `ml-service/artifacts/${String(product._id)}.joblib`,
                metrics: {
                    mae: Number((cfg.volatility * 0.35).toFixed(2)),
                    rmse: Number((cfg.volatility * 0.45).toFixed(2)),
                    mape,
                    directionalAccuracy: 62.5,
                    baselineMape: Number((mape + 0.45).toFixed(2)),
                    sampleCount: 120,
                },
                trainedAt: new Date(),
            });
        }
    }

    await AuditLogModel.create({
        userId: admin._id,
        action: 'DATABASE_SEEDED',
        entityType: 'System',
        entityId: 'SEED_SCRIPT',
        metadataJson: {
            database: 'MongoDB Atlas',
            productsCount: productConfigs.length,
            suppliersCount: suppliers.length,
        },
    });

    console.log('MongoDB seed completed successfully!');
    console.log('Demo Accounts:');
    console.log('  ADMIN:   admin@erp.local   / Admin@123');
    console.log('  MANAGER: manager@erp.local / Manager@123');
    console.log('  VIEWER:  viewer@erp.local  / Viewer@123');
}

main()
    .catch((err) => {
    console.error('MongoDB seed failed:', err);
    process.exitCode = 1;
})
    .finally(async () => {
    await disconnectDatabase();
});
