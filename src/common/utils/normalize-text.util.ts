/**
 * Normalización de texto para campos de "catalogación" (identificadores que se
 * muestran como chips/badges y se comparan entre sí): Item.name, Collection.name,
 * DetailValue.valueString, cada elemento de valueStringArray y DetailOption.value.
 *
 * Regla (definida en docs/08_FASE1_BACKEND_DECISIONS.md, punto 4):
 *   - Mayúsculas.
 *   - Trim solo en los extremos (no se tocan espacios internos).
 *
 * NO se aplica a: Evaluation.notes, Collection.description, User.email, User.username.
 */
export function normalizeCatalogText(value: string): string {
  return value.trim().toUpperCase();
}

export function normalizeCatalogArray(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of values) {
    const normalized = normalizeCatalogText(raw);
    if (normalized.length === 0 || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
  }

  return result;
}
