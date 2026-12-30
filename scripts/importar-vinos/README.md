# Importar vinos

Carga masiva en Scora a partir de una planilla y una carpeta de fotos. Usa la misma API que la app.

```bash
cd scripts/importar-vinos
npm install

# 1. Revisar la planilla y las fotos, sin conectarse a nada
node importar.mjs validar --planilla vinos.xlsx --fotos "C:\ruta\Vinos"

# 2. Probar con 10 vinos
node importar.mjs cargar --planilla vinos.xlsx --fotos "C:\ruta\Vinos" --api http://localhost:3000 --limite 10

# 3. Cargar el resto: el mismo comando, sin --limite
```

El avance se guarda junto a la planilla, en `avance-<servidor>.json`
(`avance-destilados-<servidor>.json` para destilados). Si la carga se corta, el mismo
comando continúa donde quedó. No borres ese archivo hasta terminar.

## Planilla

Primera fila con los títulos. Son obligatorias `Foto` (ruta dentro de la carpeta, por ejemplo
`Tannat/8-10 Pisano.jpg`), `Nombre`, `Bodega` y `Tipo` (Tinto, Blanco, Rosado, Espumante, Blend o Licores). Son
opcionales `Puntaje` (entero de 1 a 10, a nombre de quien inicia sesión), `Cepa` (varias separadas por
coma), `Cosecha`, `País`, `Región`, `Notas` y `Cargar` (`No` saltea la fila).

## Destilados

El mismo script con `--tipo destilados` carga la colección Destilados. Las columnas obligatorias son `Foto`,
`Nombre`, `Categoría` y `País` (varios separados por coma). Son opcionales `Tipo`, `Cargar` y
`Me gusta` (`Sí`, `No` o vacío para no evaluar). La colección usa evaluación simple.

```bash
node importar.mjs validar --tipo destilados --planilla destilados.xlsx --fotos "C:\ruta\Destilados"
```

Lo que se corrija en la planilla después de cargar un ítem no se actualiza en Scora: hay que editarlo en la app.
