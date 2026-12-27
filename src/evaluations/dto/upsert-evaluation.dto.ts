import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

// Payload único para el upsert de evaluación (POST /evaluations).
// La UI nunca manda simpleRating: null (ver docs/08_FASE1_BACKEND_DECISIONS.md, punto 6):
// el botón "Guardar" exige una opción seleccionada antes de habilitarse.
export class UpsertEvaluationDto {
  @IsUUID()
  itemId!: string;

  @IsOptional()
  @IsBoolean()
  simpleRating?: boolean;

  @IsOptional()
  @IsNumber()
  numericRating?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
