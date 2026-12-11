import { Module } from "@nestjs/common";
import { AuditModule } from "../audit";
import { OrganizationContextService } from "./organization-context.service";
import { OrganizationsController } from "./organizations.controller";
import { OrganizationsService } from "./organizations.service";

@Module({
  imports: [AuditModule],
  controllers: [OrganizationsController],
  providers: [OrganizationContextService, OrganizationsService],
  exports: [OrganizationContextService, OrganizationsService],
})
export class OrganizationsModule {}
