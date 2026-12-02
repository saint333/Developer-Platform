import { Module } from "@nestjs/common";
import { AuditModule } from "../audit";
import { InventoryModule } from "../inventory";
import { ProductsModule } from "../products";
import { SuppliersModule } from "../suppliers";
import { WarehousesModule } from "../warehouses";
import { PurchasesController } from "./purchases.controller";
import { PurchasesService } from "./purchases.service";

@Module({
  imports: [AuditModule, InventoryModule, ProductsModule, SuppliersModule, WarehousesModule],
  controllers: [PurchasesController],
  providers: [PurchasesService],
  exports: [PurchasesService],
})
export class PurchasesModule {}
