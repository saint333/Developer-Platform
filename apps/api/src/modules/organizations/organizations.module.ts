import { Module } from "@nestjs/common";
import { OrganizationContextService } from "./organization-context.service";
import { OrganizationsController } from "./organizations.controller";

@Module({
  controllers: [OrganizationsController],
  providers: [OrganizationContextService],
  exports: [OrganizationContextService],
})
export class OrganizationsModule {}
