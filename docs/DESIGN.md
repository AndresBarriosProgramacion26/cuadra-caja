# Diseño de Cuadra Caja

**Recorrido:** Entrada → validación → resumen por grupo → filtro de diferencias. Navegación lineal sin cuenta. Carga doble con etiquetas explícitas; un botón principal de conciliación y un secundario de muestra. Mientras se leen los CSV se desactivan ambos. Errores en texto, resultados anunciados, tabla con título y región desplazable en móvil. Ambigüedad y pendientes se identifican en texto y color.

**Lenguaje visual:** papel #f2f1e8, tinta #182f29, verde #224e3e, regla #bdc7ba. Titulares en Georgia, interfaz de sistema, folios monoespaciados, montos tabulares. Separación base de 1 rem y foco visible de tres píxeles. Patrones de [botones de GOV.UK](https://design-system.service.gov.uk/components/button/) y [barra de tabla de Carbon](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines), sin copiar su identidad.

**Arquitectura:** parser y motor puro → controlador DOM. El motor usa enteros BigInt y una clave de igualdad exacta para evitar redondeos o emparejamientos dudosos. Las referencias se renderizan como texto.

## Evolución

1. **Base:** comparación exacta, muestra y filtros. Criterio: detectar los tres estados con archivos ficticios.
2. **Informe reproducible:** exportar diferencias con origen y rango de fechas; reproducir conteos y proteger exportaciones de celdas interpretadas como fórmulas.
3. **Configuración por archivo:** columnas y separadores definidos por el usuario; vista previa con confirmación explícita. Una regla de coincidencias por cercanía debe proponer, nunca confirmar sola.
4. **Rendimiento y uso:** paginación, prueba con el máximo admitido, regresión móvil y revisión de teclado.
