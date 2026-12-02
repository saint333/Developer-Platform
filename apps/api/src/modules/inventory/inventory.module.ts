import { Module } from "@nestjs/common";
import { AuditModule } from "../audit";
import { ProductsModule } from "../products";
import { WarehousesModule } from "../warehouses";
import { InventoryController } from "./inventory.controller";
import { InventoryService } from "./inventory.service";

@Module({
  imports: [AuditModule, ProductsModule, WarehousesModule],
  controllers: [InventoryController],
  providers: [InventoryService],
  exports: [InventoryService],
})
export class InventoryModule {}
