# Cuadra Caja

Mesa de conciliación local para revisar dos archivos CSV en pesos colombianos. Primera versión de portafolio: no reemplaza un control contable, no inicia pagos y no se conecta a bancos.

- Encabezado exacto: `fecha,referencia,monto_cop`; fecha ISO, referencia sensible a mayúsculas y monto entero en pesos, positivo o negativo.
- Por cada clave **fecha + referencia + monto**, una fila de cada lado se clasifica como **Conciliado**; si falta un lado, **Pendiente**; si ambos están presentes pero hay duplicados, **Ambiguo**. No asigna duplicados de forma arbitraria.
- Archivos UTF-8 de hasta 2 MB y 10.000 movimientos cada uno. Los datos no salen del navegador ni se guardan en servidor. Usa la muestra ficticia para explorar.

## Ejecutar y verificar

```sh
python3 -m http.server 8000 --bind 127.0.0.1
# Abre http://127.0.0.1:8000 y selecciona «Probar con datos ficticios».
node --test tests/*.test.mjs
```

La [guía de diseño y evolución](docs/DESIGN.md) describe pantallas, estados y alcance.
