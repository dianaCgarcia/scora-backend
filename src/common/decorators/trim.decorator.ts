import { Transform } from 'class-transformer';

/** Quita espacios de los extremos antes de validar, para que "   " no pase un MinLength. */
export const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
