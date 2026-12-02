import { Module } from "@nestjs/common";
import { AuditModule } from "../audit";
import { CustomersModule } from "../customers";
import { InventoryModule } from "../inventory";
import { ProductsModule } from "../products";
import { WarehousesModule } from "../warehouses";
import { SalesController } from "./sales.controller";
import { SalesService } from "./sales.service";

@Module({
  imports: [AuditModule, CustomersModule, InventoryModule, ProductsModule, WarehousesModule],
  controllers: [SalesController],
  providers: [SalesService],
  exports: [SalesService],
})
export class SalesModule {}
