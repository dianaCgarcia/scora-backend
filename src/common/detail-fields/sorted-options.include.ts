import { Prisma } from '@prisma/client';

/** Opciones de un DetailField en orden alfabético, para usar en `include`. */
export const SORTED_OPTIONS_INCLUDE = {
  options: { orderBy: { value: 'asc' } },
} satisfies Prisma.DetailFieldInclude;
