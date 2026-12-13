import { Global, Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service";
import { TenantUnitOfWork } from "./tenant-unit-of-work";

export { PrismaService };

@Global()
@Module({
  providers: [PrismaService, TenantUnitOfWork],
  exports: [PrismaService, TenantUnitOfWork],
})
export class PrismaModule {}
