import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import { defer, from, lastValueFrom, type Observable } from "rxjs";
import { TenantUnitOfWork } from "../../infrastructure/prisma/tenant-unit-of-work";
import type { TenantContext } from "../../infrastructure/prisma/tenant-context";

interface RequestUser {
  id?: string;
  organizationId?: string;
}

/**
 * Ejecuta el handler dentro de una unidad de trabajo con el contexto ya validado por los guards
 * (organización de la membresía y usuario de la sesión). Todo acceso a datos de negocio de la
 * petición ocurre dentro de esa transacción, con el contexto fijado en PostgreSQL (ADR 046).
 */
@Injectable()
export class TenantContextInterceptor implements NestInterceptor {
  constructor(private readonly unitOfWork: TenantUnitOfWork) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<{ user?: RequestUser }>();
    const user = request.user;
    if (!user?.id) {
      // Rutas públicas (login, refresh, health): cada caso abre su propio contexto acotado.
      return next.handle();
    }
    const tenant: TenantContext = {
      userId: user.id,
      organizationId: user.organizationId ?? null,
    };
    return defer(() => from(this.unitOfWork.run(tenant, () => lastValueFrom(next.handle()))));
  }
}
