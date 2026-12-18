# Cuadra Caja

Mesa de conciliación local para revisar dos archivos CSV en pesos colombianos. Primera versión de portafolio: no reemplaza un control contable, no inicia pagos y no se conecta a bancos.

- Encabezado exacto: `fecha,referencia,monto_cop`; fecha ISO, referencia sensible a mayúsculas y monto entero en pesos, positivo o negativo.
- Por cada clave **fecha + referencia + monto**, una fila de cada lado se clasifica como **Conciliado**; si falta un lado, **Pendiente**; si ambos están presentes pero hay duplicados, **Ambiguo**. No asigna duplicados de forma arbitraria.
- El período opcional aplica las mismas fechas a ambos archivos, incluye los límites y deja visible cuántos movimientos quedaron fuera. Valida el archivo completo antes de filtrar; conserva el número original de cada registro.
- Archivos UTF-8 de hasta 2 MB y 10.000 movimientos cada uno. Los datos no salen del navegador ni se guardan en servidor. Usa la muestra ficticia para explorar.

- **Descargar diferencias (CSV):** exporta todos los pendientes y ambiguos aunque la tabla tenga un filtro activo. Incluye cantidades e índices de los registros de datos de ambos archivos (primer dato = 1). No contiene coincidencias; si no hay diferencias, el botón se desactiva. Las referencias que pueden confundirse con fórmulas reciben un apóstrofo inicial en la copia. Los montos siguen siendo enteros. La descarga se genera localmente.

## Ejecutar y verificar

```sh
python3 -m http.server 8000 --bind 127.0.0.1
# Abre http://127.0.0.1:8000 y selecciona «Probar con datos ficticios».
node --test tests/*.test.mjs
```

La [guía de diseño y evolución](docs/DESIGN.md) describe pantallas, estados y alcance.

Para la prueba en Chromium a 390 px: instala Playwright y su navegador, luego corre `python3 tests/smoke.py`. Si ya tienes un binario de Chromium compatible, puedes indicar su ruta con `CHROMIUM_PATH`.

### Revisión manual de duplicados
En **Revisión manual**, selecciona un grupo ambiguo y un registro de cada fuente. **Vincular registros** marca esa pareja como revisada sin modificar los CSV. La lista **Vínculos manuales activos** muestra los números de los registros y permite deshacer cada vínculo. Si tras vincular aún quedan registros de ambos lados, el grupo sigue ambiguo incluso cuando solo queda una pareja posible. Si quedan de un solo lado, pasan a pendientes. La descarga de diferencias incluye solo los registros pendientes o ambiguos restantes. Los números son posiciones de datos, sin encabezado. Cargar otra comparación borra los vínculos y no se usa almacenamiento persistente.

**Descargar vínculos manuales (CSV):** guarda las parejas activas en el orden en que las vinculaste, con el número original en cada archivo. No incluye nombres de archivos, referencias, montos, fechas, coincidencias automáticas ni vínculos que se hayan deshecho. La descarga es local e independiente del filtro y queda desactivada cuando no hay vínculos. Es un registro para consultar junto con los CSV originales, no una copia que permita restaurarlos.

### Resumen general
Abre **Resumen general de la conciliación** para revisar y descargar los conteos de la comparación del período aplicado. Separa parejas automáticas y manuales activas, grupos pendientes y ambiguos, y registros por revisar de Caja y Banco. Vincular, deshacer o cargar otra comparación recalcula el resumen. No contiene referencias, montos, fechas ni nombres de archivos, y se puede descargar aunque todo coincida. Para saber cuáles son los registros, usa **Diferencias**.

**Buscar por referencia:** escribe parte de una referencia en la tabla de resultados. No distingue mayúsculas de minúsculas, conserva guiones y se combina con el estado. El contador indica cuántos grupos ves. Limpiar la búsqueda mantiene el estado elegido. Los archivos descargados, el resumen general y la revisión manual siguen incluyendo los mismos datos del período aplicado.

**Navegar resultados largos:** si hay más de 50 grupos tras buscar o filtrar, la tabla se divide en páginas. Los botones indican el rango visible; los CSV y el resumen siguen incluyendo todo el período aplicado. Cambiar la búsqueda o el estado vuelve a la primera página.

**Filtrar pendientes por fuente:** usa **Pendientes solo en Caja** o **Pendientes solo en Banco** para ver los grupos con registros sin pareja únicamente en esa fuente. Los grupos ambiguos siguen aparte. Si una revisión manual deja registros sin pareja de un solo lado, aparecen en la fuente correspondiente. La búsqueda funciona junto con este filtro; las descargas y el resumen siguen cubriendo todo el período aplicado.

**Priorizar montos grandes:** en **Orden de resultados**, elige **Mayor monto sin importar el signo** para revisar primero los movimientos de más valor, incluidas las salidas. Los empates mantienen su orden original. El orden se combina con búsqueda y filtros, se aplica a todas las páginas y no altera la conciliación, la revisión manual ni los CSV. Una nueva conciliación recupera el orden original.

**Rango de monto (COP):** aplica un mínimo, un máximo o ambos; se incluye cada límite y se ignora el signo. Un rango inválido no cambia la tabla. El rango solo afecta la vista junto con el estado, la referencia y el orden; no modifica los CSV. Una nueva conciliación lo limpia.

**Filtrar por signo:** en **Signo del monto**, elige positivos, negativos o solo cero. Lee el signo tal como aparece en el CSV; no interpreta el movimiento como ingreso o egreso. Puedes combinarlo con el rango de valor absoluto. Cambia solo la vista y se restablece al conciliar otra vez.

**Ordenar por fecha:** elige **Fecha más reciente** o **Fecha más antigua**. La fecha se toma directamente del CSV, sin conversión de zona horaria. Los empates mantienen el orden original. Cambiar el orden vuelve a la primera página, conserva los filtros y no cambia las descargas ni la revisión manual.
