-- Restaura el borrado en cascada de variantes al eliminar su producto (heredado de la Fase 1).
ALTER TABLE "product_variants" DROP CONSTRAINT "product_variants_organization_id_product_id_fkey";
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_organization_id_product_id_fkey" FOREIGN KEY ("organization_id", "product_id") REFERENCES "products"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
