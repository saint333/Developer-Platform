import { Module } from "@nestjs/common";
import { AuditModule } from "../audit";
import { ProductsModule } from "../products";
import { VariantsController } from "./variants.controller";
import { VariantsService } from "./variants.service";

@Module({
  imports: [AuditModule, ProductsModule],
  controllers: [VariantsController],
  providers: [VariantsService],
  exports: [VariantsService],
})
export class VariantsModule {}
