import { Module } from "@nestjs/common";
import { InventoryModule } from "../inventory";
import { PurchasesModule } from "../purchases";
import { SalesModule } from "../sales";
import { ReportsController } from "./reports.controller";
import { ReportsService } from "./reports.service";

@Module({
  imports: [InventoryModule, PurchasesModule, SalesModule],
  controllers: [ReportsController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
