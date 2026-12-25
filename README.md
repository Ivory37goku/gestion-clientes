<img src="presentacion.png" width="100%" alt="工V龱尺ㄚ㇌7 · Gestión Clientes · Clientes · Obras · Facturación">

# Gestión Clientes

Organiza una instalación fotovoltaica desde la primera consulta hasta el último cobro. En la ficha del cliente puedes consultar conversaciones, preparar presupuestos y seguir el avance de cada obra, incluso sin conexión.

[Descargas](#descargas) · [Flujo diario](#flujo-diario-recomendado) · [Copias y sincronización](#sincronización-y-copias) · [Desarrollo](#desarrollo)

[![Versión estable](https://img.shields.io/badge/versi%C3%B3n-v1.0.76-7abf35)](https://github.com/Ivory37goku/gestion-clientes/releases/tag/v1.0.76)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-blue.svg)](LICENSE)

## Descargas

La versión estable actual es **v1.0.76**. Los instaladores se descargan directamente desde GitHub Releases.

| Plataforma | Descarga |
| --- | --- |
| Android | [APK v1.0.76](https://github.com/Ivory37goku/gestion-clientes/releases/download/v1.0.76/gestion-clientes-1.0.76-android.apk) |
| Windows x64 | [Instalador EXE v1.0.76](https://github.com/Ivory37goku/gestion-clientes/releases/download/v1.0.76/gestion-clientes-1.0.76-windows.exe) |
| Ubuntu, Debian y Mint | [Paquete DEB v1.0.76](https://github.com/Ivory37goku/gestion-clientes/releases/download/v1.0.76/gestion-clientes-1.0.76-linux-amd64.deb) |
| Fedora y distribuciones RPM | [Paquete RPM v1.0.76](https://github.com/Ivory37goku/gestion-clientes/releases/download/v1.0.76/gestion-clientes-1.0.76-linux-x86_64.rpm) |
| Linux portátil | [AppImage v1.0.76](https://github.com/Ivory37goku/gestion-clientes/releases/download/v1.0.76/gestion-clientes-1.0.76-linux-x64.AppImage) |
| Navegador / PWA | [Abrir Gestión Clientes](https://ivory37goku.github.io/gestion-clientes/) |

[Ver release y notas de v1.0.76](https://github.com/Ivory37goku/gestion-clientes/releases/tag/v1.0.76) · [Descargas en Creaciones](https://creaciones.widelemon6.chatgpt.site/?app=gestion-clientes)

En Linux, concede permiso de ejecución al AppImage. Si tu sistema no tiene FUSE, puedes probar `--appimage-extract-and-run`. En iPhone o iPad, abre la PWA en Safari y elige **Compartir → Añadir a pantalla de inicio**.

## Para qué sirve

La app organiza el trabajo de una instalación desde el primer contacto hasta el cobro:

- **CRM:** embudo de leads, seguimiento, próximas acciones e historial de contacto.
- **Clientes y obras:** fichas vinculadas, ubicaciones, responsables, tareas, visitas, incidencias, mantenimiento y actas de entrega.
- **Presupuestos solares:** catálogo de partidas, materiales, mano de obra, desplazamientos, costes, margen, IGIC y salida imprimible o PDF.
- **Fotovoltaica:** estudio de producción por obra con PVGIS, lista interna de materiales y exportación CSV.
- **Facturación:** vencimientos, cobros parciales, pagos pendientes y gastos asociados a las obras.
- **Agenda y operaciones:** calendario, tareas, checklists y acciones de contacto desde las fichas.
- **Marca propia:** logo, colores, documentos imprimibles y propuestas compartidas con el cliente.
- **Trabajo local:** los datos se guardan en el dispositivo y la app puede utilizarse sin conexión. Hay copia JSON y exportaciones CSV.

El IGIC general de Canarias se ofrece como valor inicial y puede ajustarse por operación. Los informes son de apoyo y no sustituyen a una contabilidad; consulta el alcance descrito en la aplicación antes de usar sus cifras para declaraciones.

![Panel de resumen de Gestión Clientes](capturas/gestion.jpg)

## Flujo diario recomendado

1. Registra el contacto como **lead** y anota la consulta y el siguiente paso.
2. Al ganar el lead, conviértelo en cliente y crea su primera obra vinculada. Revisa teléfono, municipio y dirección.
3. Prepara el presupuesto desde la obra, revisa las partidas y comparte la propuesta con el cliente.
4. Organiza las tareas y visitas desde la agenda; registra documentos, facturas y cobros en sus secciones.
5. Haz una copia JSON periódica desde **Ajustes → Datos y nube**.

### Importar una conversación de WhatsApp Business

La Bandeja permite preparar un lead desde texto pegado o desde la exportación de un chat:

1. En WhatsApp Business, abre la conversación y elige **⋮ → Más → Exportar chat → Sin archivos multimedia**.
2. Comparte el archivo de texto con Gestión Clientes si aparece en la lista. Si no aparece, guarda el `.txt` en el dispositivo.
3. En Gestión Clientes abre **Bandeja**, selecciona el archivo exportado (o pega el texto) y pulsa **Preparar lead**.
4. Comprueba los datos detectados y elige la ficha existente adecuada cuando quieras añadir la conversación a un lead, cliente u obra ya creados. La app muestra opciones para evitar duplicados cuando no puede asociar el texto con seguridad.
5. Guarda el borrador y completa manualmente los campos que falten.

La aplicación solo puede completar el teléfono si el número aparece en el texto compartido o exportado. Revisa siempre nombre, número y contexto antes de guardar. La importación no equivale a una conexión oficial de WhatsApp Business ni envía mensajes por sí sola.

En Windows y Linux, la Bandeja también ofrece conexión de WhatsApp mediante una sesión vinculada. Desde Android y navegador se puede configurar el conector HTTPS del ordenador. Los mensajes preparados se revisan y confirman antes de enviarse.

## Sincronización y copias

El uso local y las copias JSON no requieren iniciar sesión. Para sincronizar entre Gestión Clientes y Control Laboral, inicia sesión desde **Ajustes → Datos y nube** con tu cuenta verificada. Cada aplicación mantiene sus registros en una tabla propia de Cloudflare D1; la sincronización privada incluye adjuntos. Si hay cambios concurrentes, la app conserva las versiones para que puedas resolverlos.

Las propuestas compartidas usan enlaces con token, caducidad y revocación cuando el servicio de Cloudflare está desplegado. No publiques tokens, claves, archivos de clientes ni secretos en el repositorio.

La guía de despliegue, migraciones y secretos está en [cloudflare/README.md](cloudflare/README.md). Las variables de desarrollo se enumeran en [.env.example](.env.example); sus valores son marcadores ficticios.

## Novedades de v1.0.76

- La sincronización en segundo plano está centralizada para los instaladores y se verificó en los paquetes publicados.
- El APK estable mantiene la firma Android de la línea publicada para permitir actualizar instalaciones existentes.
- La Bandeja puede importar chats de WhatsApp Business desde texto o archivo `.txt`, detectar datos presentes y añadir la conversación a una ficha existente tras elegirla.

Consulta las [notas completas de la release](https://github.com/Ivory37goku/gestion-clientes/releases/tag/v1.0.76) para detalles de publicación.

## Desarrollo

### Requisitos

- Node.js compatible con las dependencias del proyecto (usa `npm ci` para instalar las versiones bloqueadas).
- Java 17 y Android SDK para compilar Android.
- Chromium y `pdftotext` de Poppler para las pruebas de navegador.

### Instalar y ejecutar

```sh
npm ci
npm start
```

Para ejecutar la app de escritorio sin sincronización, usa `npm run start:local`.

### Comprobaciones

```sh
npm test
npm run test:browser
npm run check:cloud-sync
```

La prueba de navegador requiere Chromium y `pdftotext`. Puedes indicar otro Chromium con `TEST_CHROMIUM_PATH`.

### Crear paquetes

```sh
npm run dist:win
npm run dist:linux
```

El paquete de Windows es NSIS x64; el objetivo Linux local configura AppImage. Los flujos de GitHub Actions publican los artefactos de release para Android y las plataformas soportadas. La firma de APK requiere los secretos del repositorio y un keystore privado persistente; no guardes esos datos en Git.

## Estructura

| Ruta | Contenido |
| --- | --- |
| `index.html`, `app.js`, `styles.css` | Aplicación web/PWA y arranque compartido |
| `modules/` | Funcionalidades por área: CRM, presupuestos, agenda, Bandeja, nube y más |
| `core.js`, `delivery.js` | Lógica compartida, validación y documentos de entrega |
| `cliente.html` | Vista pública de propuestas compartidas |
| `android-app/` | Aplicación Android y recursos web empaquetados |
| `desktop/` | Contenedor Electron y conector de WhatsApp |
| `cloudflare/` | Worker, migraciones y servicios de sincronización |
| `.github/workflows/` | Publicación, empaquetado y calidad |
| `browser-tests/`, `test/` | Pruebas automatizadas |
| `capturas/`, `screenshots/` | Imágenes de ejemplo e interfaz |

Los módulos en `modules/` son la fuente funcional compartida por web, escritorio y Android. Si añades un recurso que debe funcionar sin conexión, actualiza el service worker (`sw.js`) y los empaquetados que correspondan.

## Privacidad

Los datos de trabajo se guardan localmente y pueden sincronizarse con el servicio privado configurado. Protege el dispositivo, conserva copias en un lugar seguro y limita el acceso a la cuenta. Las capturas y ejemplos incluidos en el repositorio deben usar datos ficticios.

## Licencia

Distribuido bajo licencia [MIT](LICENSE).
