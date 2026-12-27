import { BadRequestException, Injectable } from '@nestjs/common';
import { DetailField, DetailFieldType, DetailOption, Prisma } from '@prisma/client';
import {
  normalizeCatalogArray,
  normalizeCatalogText,
} from '../utils/normalize-text.util';

export interface DetailValueInput {
  fieldId: string;
  valueString?: string;
  valueStringArray?: string[];
  valueNumber?: number;
}

export type DetailFieldWithOptions = DetailField & { options: DetailOption[] };

/** Un DetailValue listo para persistir (sin itemId todavía: se agrega al crear). */
export interface BuiltDetailValue {
  fieldId: string;
  valueString: string | null;
  valueStringArray: string[];
  valueNumber: number | null;
}

const MIN_YEAR = 1900;
const MAX_FUTURE_YEARS = 10;

/**
 * Valida y normaliza los detailValues de un Item contra la definición de
 * DetailFields de su Collection. Reglas: docs/08_FASE1_BACKEND_DECISIONS.md, punto 4.
 *
 * Debe ejecutarse SIEMPRE dentro de la transacción de Prisma que crea/actualiza
 * el Item, porque puede insertar nuevas DetailOption (MULTI_STRING).
 */
@Injectable()
export class DetailFieldValidationService {
  /**
   * @param fields Todos los DetailFields de la colección (con sus options).
   * @param inputs Los detailValues que mandó el cliente.
   * @param mode 'create': todos los `required` deben tener valor.
   *             'update': solo se validan/reemplazan los fields presentes en `inputs`;
   *                       si un field requerido viene presente pero vacío, igual falla.
   */
  async buildValues(
    tx: Prisma.TransactionClient,
    fields: DetailFieldWithOptions[],
    inputs: DetailValueInput[],
    mode: 'create' | 'update',
  ): Promise<BuiltDetailValue[]> {
    const inputsByFieldId = new Map(inputs.map((i) => [i.fieldId, i]));
    const knownFieldIds = new Set(fields.map((f) => f.id));

    for (const input of inputs) {
      if (!knownFieldIds.has(input.fieldId)) {
        throw new BadRequestException(
          `El campo con id "${input.fieldId}" no pertenece a esta colección`,
        );
      }
    }

    const results: BuiltDetailValue[] = [];

    for (const field of fields) {
      const input = inputsByFieldId.get(field.id);

      if (mode === 'update' && !input) {
        // No vino en el payload: no se toca (se mantiene el valor existente).
        continue;
      }

      const isEmpty = this.isInputEmpty(field.type, input);

      if (field.required && isEmpty) {
        throw new BadRequestException(
          `El campo "${field.name}" es obligatorio`,
        );
      }

      if (isEmpty) {
        // Opcional y vacío: no se crea DetailValue para este field.
        continue;
      }

      results.push(await this.buildSingleValue(tx, field, input!));
    }

    return results;
  }

  private isInputEmpty(
    type: DetailFieldType,
    input?: DetailValueInput,
  ): boolean {
    if (!input) return true;

    switch (type) {
      case 'STRING':
        return !input.valueString || input.valueString.trim().length === 0;
      case 'MULTI_STRING':
        return (
          !input.valueStringArray ||
          normalizeCatalogArray(input.valueStringArray).length === 0
        );
      case 'NUMBER':
      case 'YEAR':
        return input.valueNumber === undefined || input.valueNumber === null;
      default:
        return true;
    }
  }

  private async buildSingleValue(
    tx: Prisma.TransactionClient,
    field: DetailFieldWithOptions,
    input: DetailValueInput,
  ): Promise<BuiltDetailValue> {
    switch (field.type) {
      case 'STRING': {
        const value = normalizeCatalogText(input.valueString!);
        return {
          fieldId: field.id,
          valueString: value,
          valueStringArray: [],
          valueNumber: null,
        };
      }

      case 'NUMBER': {
        const value = input.valueNumber!;
        if (typeof value !== 'number' || Number.isNaN(value)) {
          throw new BadRequestException(
            `El campo "${field.name}" debe ser un número válido`,
          );
        }
        return {
          fieldId: field.id,
          valueString: null,
          valueStringArray: [],
          valueNumber: value,
        };
      }

      case 'YEAR': {
        const value = input.valueNumber!;
        const currentYear = new Date().getFullYear();
        const maxYear = currentYear + MAX_FUTURE_YEARS;

        if (
          typeof value !== 'number' ||
          !Number.isInteger(value) ||
          value < MIN_YEAR ||
          value > maxYear
        ) {
          throw new BadRequestException(
            `El campo "${field.name}" debe ser un año entre ${MIN_YEAR} y ${maxYear}`,
          );
        }

        return {
          fieldId: field.id,
          valueString: null,
          valueStringArray: [],
          valueNumber: value,
        };
      }

      case 'MULTI_STRING': {
        const normalized = normalizeCatalogArray(input.valueStringArray!);
        await this.ensureOptionsExist(tx, field, normalized);

        return {
          fieldId: field.id,
          valueString: null,
          valueStringArray: normalized,
          valueNumber: null,
        };
      }

      default:
        throw new BadRequestException(
          `Tipo de campo no soportado: ${field.type}`,
        );
    }
  }

  /**
   * Si el usuario ingresó un valor que no está en field.options (ya normalizado),
   * lo agrega permanentemente al catálogo de esa colección (punto 4 de la entrevista).
   */
  private async ensureOptionsExist(
    tx: Prisma.TransactionClient,
    field: DetailFieldWithOptions,
    normalizedValues: string[],
  ) {
    const existing = new Set(field.options.map((o) => o.value));
    const toCreate = normalizedValues.filter((v) => !existing.has(v));

    if (toCreate.length === 0) return;

    await tx.detailOption.createMany({
      data: toCreate.map((value) => ({ fieldId: field.id, value })),
      skipDuplicates: true,
    });

    // Mantenemos el objeto en memoria sincronizado por si se reusa en el mismo request.
    for (const value of toCreate) {
      field.options.push({ id: '', fieldId: field.id, value });
    }
  }
}
