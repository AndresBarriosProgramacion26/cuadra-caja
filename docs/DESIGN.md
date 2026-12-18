# Diseño de Cuadra Caja

**Recorrido:** Entrada → validación → resumen por grupo → filtro de diferencias y descarga del informe. Navegación lineal sin cuenta. Carga doble con etiquetas explícitas; un botón principal de conciliación y un secundario de muestra. Mientras se leen los CSV se desactivan ambos. Errores en texto, resultados anunciados, tabla con título y región desplazable en móvil. Ambigüedad y pendientes se identifican en texto y color.

**Lenguaje visual:** papel #f2f1e8, tinta #182f29, verde #224e3e, regla #bdc7ba. Titulares en Georgia, interfaz de sistema, folios monoespaciados, montos tabulares. Separación base de 1 rem y foco visible de tres píxeles. Patrones de [botones de GOV.UK](https://design-system.service.gov.uk/components/button/) y [barra de tabla de Carbon](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines), sin copiar su identidad.

**Arquitectura:** parser y motor puro → controlador DOM. El motor usa enteros BigInt y una clave de igualdad exacta para evitar redondeos o emparejamientos dudosos. Las referencias se renderizan como texto.

## Evolución

1. **Base:** comparación exacta, muestra y filtros. Criterio: detectar los tres estados con archivos ficticios.
2. **Informe reproducible (implementado):** descarga secundaria, independiente del filtro. Incluye fechas, cantidades e índices lógicos por archivo, preserva el monto exacto y protege referencias que parecen fórmulas. No hay descarga si todo coincide. El período opcional permite uno o ambos límites, inclusivos; valida rango y archivos antes de conciliar, excluye sin renumerar y anuncia alcance y total excluido junto al resultado. Los CSV de diferencias y resumen reflejan el período aplicado, sin cambiar sus columnas.
3. **Configuración por archivo:** columnas y separadores definidos por el usuario; vista previa con confirmación explícita. Una regla de coincidencias por cercanía debe proponer, nunca confirmar sola.
4. **Rendimiento y uso:** la tabla renderiza hasta 50 grupos por página después de buscar y filtrar. El control anuncia página y rango, vuelve al inicio con filtros nuevos, y conserva o ajusta la página si cambia una revisión manual. Al llegar a un extremo, el otro botón recibe el foco si el usado quedó deshabilitado. CSV, resumen y revisión no se limitan a la página.

**03 / Revisión manual:** grupo ambiguo → registro de Caja → registro de Banco → vincular. Solo se ofrecen registros todavía libres del mismo grupo exacto. El resumen se actualiza sin tocar archivos y el foco vuelve al selector del grupo o al encabezado de revisión si ya no quedan opciones. Los vínculos activos registran los números de origen; deshacer restaura la opción y el foco. El exportador usa los residuos, sin emparejar automáticamente una pareja residual.

**Resumen general:** plegable de detalle → métricas con unidad explícita → CSV local con las mismas métricas. Es independiente del filtro, permanece disponible con cero diferencias y se actualiza al vincular/deshacer o al reemplazar archivos. No copia valores, referencias ni nombres. Se distinguen las parejas y los grupos de los recuentos de registros. No es un respaldo de decisiones.

### Búsqueda por referencia

La búsqueda complementa el filtro de estado, no cambia los datos ni el ámbito de exportación. Comunica cuántos grupos se muestran; presenta un mensaje específico cuando no hay coincidencias y devuelve el foco al campo al limpiar. Una nueva conciliación restablece la búsqueda.

### Registro de vínculos revisados

Revisión manual → lista activa → CSV de dos columnas (registros de datos originales de Caja y Banco). Se activa solo si hay al menos una decisión vigente y se actualiza tras vincular, deshacer o cargar otra comparación. Independiente de búsqueda, página y filtro. El botón conserva el foco al descargar, anuncia la cantidad y no incluye valores de los archivos.

**Pendientes por fuente:** el filtro de la tabla ofrece una vista por lado según el estado y los registros restantes después de aplicar los vínculos manuales. Nunca reclasifica ni confirma coincidencias. Las descargas, las métricas y las opciones de revisión no dependen de la vista.

**Orden por monto:** después de aplicar los filtros, la vista puede ordenar por valor absoluto con enteros exactos y empates estables, antes de paginar. Cambiar el orden vuelve a la primera página sin mover el foco; iniciar otra comparación lo restablece. No es un orden de saldos ni modifica los datos de origen, la revisión manual o la descarga.

**Rango de monto:** tabla → límites opcionales → Aplicar rango o Quitar rango. Enter aplica; quitar devuelve el foco al mínimo. Validación en texto, rango activo siempre visible y límites inclusivos con BigInt. El filtro se combina antes de paginar y solo cambia la tabla.

**Signo del monto:** selector nativo en diagnóstico. Compara los pesos enteros con cero antes de ordenar y paginar. Se combina con estado, referencia y rango absoluto; distingue cero de positivo y negativo. El foco permanece en el selector y la lista vuelve a página 1. No cambia métricas, conciliación, vínculos ni CSV.

**Orden por fecha:** el selector de Orden de resultados permite empezar por los movimientos recientes o los antiguos. Compara fechas civiles ISO, conserva el orden de origen en empates y no cambia el período aplicado, las descargas ni el panel manual. El foco permanece en el selector al restablecer la página.
