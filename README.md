# Gestión Clientes · 1.0.76

<!-- inicio estable -->
**[Última versión estable · v1.0.74](https://github.com/Ivory37goku/gestion-clientes/releases/latest)**

[APK](https://github.com/Ivory37goku/gestion-clientes/releases/download/v1.0.74/gestion-clientes-1.0.74-android.apk) · [EXE](https://github.com/Ivory37goku/gestion-clientes/releases/download/v1.0.74/gestion-clientes-1.0.74-windows.exe) · [DEB](https://github.com/Ivory37goku/gestion-clientes/releases/download/v1.0.74/gestion-clientes-1.0.74-linux-amd64.deb) · [RPM](https://github.com/Ivory37goku/gestion-clientes/releases/download/v1.0.74/gestion-clientes-1.0.74-linux-x86_64.rpm) · [AppImage](https://github.com/Ivory37goku/gestion-clientes/releases/download/v1.0.74/gestion-clientes-1.0.74-linux-x64.AppImage)
<!-- fin estable -->


[Abrir la aplicación](https://ivory37goku.github.io/gestion-clientes/) · [Descargas en Creaciones](https://creaciones.widelemon6.chatgpt.site/?app=gestion-clientes) · [Historial de versiones](https://github.com/Ivory37goku/gestion-clientes/releases)

Desde el primer contacto hasta la factura, el equipo puede seguir cada instalación en una misma ficha. El panel reúne los clientes, las tareas y los cobros pendientes. Para instalaciones solares incluye presupuestos fotovoltaicos y opciones fiscales de Canarias.

![Panel de resumen en escritorio con una empresa ficticia](capturas/gestion.jpg)

## Primer recorrido

1. En **Ajustes**, configura la identidad de la empresa y la información fiscal.
2. Registra el cliente y prepara un presupuesto con sus partidas. Revisa la vista de cliente antes de compartir el PDF.
3. Consulta las obras, el equipo y los pagos desde el panel. En el móvil, abre el menú superior para cambiar de sección.

<img src="capturas/gestion-movil.jpg" width="300" alt="Resumen de la empresa de ejemplo en el móvil">

Gestión Clientes y Control Laboral comparten el acceso. Cada aplicación sincroniza sus registros en su propia tabla privada en Cloudflare D1.

## Novedades de la versión 1.0.76

- La Bandeja es ahora un chat: conversaciones con aviso «Por responder», respuestas rápidas con el nombre del cliente y mensajes que se recuerdan como enviados.
- En Clientes hay botones para llamar y escribir sin abrir la ficha.
- En el móvil hay una barra inferior, letra y botones más grandes, y Leads, Obras y Tareas se abren en lista.
- Los botones de la Agenda ya no se salen de la pantalla.

## Descarga e instalación

| Plataforma | Cómo instalar |
| --- | --- |
| Web / PWA | [Abrir Gestión Clientes](https://ivory37goku.github.io/gestion-clientes/) e instalarla desde el navegador. |
| Android | [Descargar APK](https://github.com/Ivory37goku/gestion-clientes/releases/download/v1.0.74/gestion-clientes-1.0.74-android.apk) |
| Windows x64 | [Descargar instalador](https://github.com/Ivory37goku/gestion-clientes/releases/download/v1.0.74/gestion-clientes-1.0.74-windows.exe) |
| Linux x86-64 | [DEB · Ubuntu, Debian y Mint](https://github.com/Ivory37goku/gestion-clientes/releases/download/v1.0.74/gestion-clientes-1.0.74-linux-amd64.deb) · [RPM · Fedora](https://github.com/Ivory37goku/gestion-clientes/releases/download/v1.0.74/gestion-clientes-1.0.74-linux-x86_64.rpm) · [AppImage · portátil](https://github.com/Ivory37goku/gestion-clientes/releases/download/v1.0.74/gestion-clientes-1.0.74-linux-x64.AppImage) |
| iPhone / iPad | [Abrir Gestión Clientes](https://ivory37goku.github.io/gestion-clientes/) en Safari y pulsar **Compartir → Añadir a pantalla de inicio**. |

Para ejecutar el AppImage, dale permiso de ejecución. Si tu distribución no tiene FUSE, puedes usar `--appimage-extract-and-run`.

Consulta las [notas de publicación](https://github.com/Ivory37goku/gestion-clientes/releases) para ver el historial de versiones.

## WhatsApp desde la Bandeja

En Windows y Linux, abre **Bandeja → Importar un chat y conexión de WhatsApp → Conectar WhatsApp**. La primera vez, escanea el QR desde **WhatsApp → Dispositivos vinculados → Vincular un dispositivo**. Si ya vinculaste el EXE, pulsa **Conectar WhatsApp** para recuperar la sesión guardada cuando arranques la app.

1. En **Bandeja**, pulsa **Nueva conversación** y elige un lead o cliente con teléfono. También puedes pulsar **Escribir** en la lista de clientes.
2. Escribe el mensaje o usa una respuesta rápida.
3. Con el ordenador conectado, pulsa **Enviar** y confirma el destinatario. Sin conexión, **Enviar por WhatsApp** abre WhatsApp con el texto preparado; al volver, pulsa **Sí, enviado** para guardarlo como enviado.
4. Los mensajes del cliente no llegan solos: guárdalos con **Anotar como recibido**.

![Estado de WhatsApp conectado en la Bandeja de escritorio](screenshots/whatsapp-escritorio.png)

### Android, iPhone y web

Estas versiones usan la sesión de Baileys del ordenador. Mantén Gestión Clientes abierto en ese equipo y configura un proxy HTTPS que reenvíe las peticiones a `127.0.0.1:47125`. Arranca Gestión Clientes con la variable `GC_WHATSAPP_RELAY_TOKEN` definida con una clave aleatoria de 32 a 128 caracteres, formada por letras, números, guiones y guiones bajos. Puedes generar una con `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`.

En el móvil o navegador, abre **Bandeja → Conector del ordenador**, introduce la dirección HTTPS y la misma clave y pulsa **Guardar conector**. La dirección debe ser la raíz del host HTTPS, por ejemplo `https://whatsapp.example.com`. Pulsa **Conectar WhatsApp** si la sesión está detenida. El navegador conserva la configuración durante la sesión de esa pestaña. La app del ordenador guarda localmente las credenciales de WhatsApp.

Si todavía no has vinculado el ordenador y tienes WhatsApp en el mismo teléfono, usa **Vincular con número → Obtener código** en la Bandeja. Introduce tu número con el prefijo del país. Cambia a WhatsApp, abre **Dispositivos vinculados → Vincular un dispositivo → Vincular con número de teléfono** e introduce el código de ocho caracteres. Si el EXE ya muestra **WhatsApp conectado**, el móvil puede usar esa sesión mediante el conector.

![Vinculación por número en la Bandeja móvil](screenshots/whatsapp-movil.png)

Las capturas de WhatsApp usan una conexión simulada.

En Android y web, **Obtener código** aparece tras guardar el conector del ordenador, que genera el código mediante la sesión de escritorio. Para abrir un borrador directamente en WhatsApp, usa **Abrir en WhatsApp** desde la conversación.

## Vista general

### Identidad de empresa

Personaliza el nombre visible, la línea descriptiva, los colores, las iniciales y la forma del icono. Puedes subir el logo de tu empresa, revisar una vista previa y descargar un icono PNG de 512 × 512 px. La identidad se guarda en el dispositivo, se incluye en la copia JSON y se sincroniza con tu cuenta privada.

![Ajustes de marca, paletas e icono personalizado](screenshots/brand-settings.jpg)

### Presupuestos para tus clientes

Los nuevos enlaces de propuesta llevan un token aleatorio, caducan a los 90 días y se pueden revocar desde la ficha del presupuesto. La página abre sin cuenta y solo muestra las condiciones para el cliente; las notas internas y los costes quedan fuera. Para habilitar los enlaces hace falta aplicar el SQL y desplegar la Edge Function `quote-share` de la sección de sincronización.

Los enlaces antiguos con `#p=` llevan los datos dentro de la URL y no se pueden revocar. Si ya compartiste uno, deja de distribuirlo y crea un enlace nuevo cuando la función esté desplegada.

![Propuesta fotovoltaica de ejemplo con la identidad de empresa](screenshots/brand-proposal.jpg)

Las capturas usan datos ficticios para enseñar la interfaz.

## Funcionalidades

### CRM y clientes

- Embudo de leads con seguimiento, responsables, valor estimado e historial de llamadas, visitas, correos, WhatsApp y notas.
- Conversión guiada de lead a cliente y, si procede, creación de su primera obra vinculada.
- Fichas relacionadas de clientes, obras, presupuestos, facturas, documentos y tareas. Los cambios de contacto se propagan entre lead y cliente; las ubicaciones heredadas actualizan las obras y citas vinculadas, y los nombres generados se ajustan sin pisar títulos personalizados ni presupuestos aceptados.
- Al asociar una tarea, cita, documento o presupuesto a una obra, la app mantiene también el cliente correcto. Los cambios se guardan en el dispositivo y entran en la sincronización privada existente.
- Búsqueda global, filtros por isla y vistas de lista y tablero Kanban con movimiento de tarjetas.

### Obras y equipo

- Obras con estado, fechas, avance, responsable, presupuesto y ubicación.
- Dirección, isla y coordenadas heredadas entre el lead, el cliente y la obra para reducir la entrada repetida de datos. Si cambia la dirección o la isla, se descartan coordenadas antiguas no sustituidas para que el mapa y PVGIS localicen el sitio actualizado.
- Tareas, visitas, agenda, incidencias, mantenimiento y checklists conectados al trabajo.
- Acceso a la dirección y acciones rápidas para contactar al cliente.

### Instalaciones fotovoltaicas

- Estudio de producción solar por obra mediante PVGIS 5.3, con producción mensual y anual y rendimiento específico.
- Resultado solar incluido en el presupuesto y en la propuesta compartida cuando la obra tiene un estudio guardado.
- Catálogo de partidas fotovoltaicas con material, inversores, baterías, estructura, mano de obra, desplazamientos y legalización. Las cantidades y precios se pueden ajustar o guardar como tarifa propia.
- Lista interna de materiales por presupuesto y obra, agrupada por artículo, con cantidades, referencias y costes de compra disponibles; se descarga en CSV para preparar el material o hacer el pedido y no se muestra al cliente.
- Desglose de presupuesto con horas, trayectos, materiales, base imponible, IGIC y total. Se puede imprimir o guardar como PDF.
- Importación de la tarifa o factura de compra de Coelca en **Ajustes → Costes Coelca**. Los costes se guardan sin IGIC (la app puede descontarlo al importar), se reutilizan en partidas de presupuestos y permanecen separados del precio de venta.
- Cálculo visible por partida de venta, coste directo y beneficio bruto, además del resumen de margen del presupuesto. En Ajustes → Empresa puedes definir el coste horario real del oficial y ayudante; mientras esté vacío se usa la referencia CYPE indicada en pantalla. Los importes aceptan decimales; la app avisa si falta un coste y nunca incluye los costes internos en propuestas ni PDF para clientes.
- La tarifa profesional de Coelca depende de cada cuenta y no se inventa: importa el CSV de compra o usa la plantilla para cargarla una sola vez. Los precios públicos o referencias de mercado no sustituyen tu coste real negociado.

### Administración y marca

- Facturas, vencimientos, pagos parciales, cobros pendientes y gastos asociados a las obras.
- Informes separan base facturada, IGIC y total cobrado. La diferencia entre facturas y gastos se marca como orientativa, ya que el IGIC de gastos no se separa automáticamente.
- Exportación CSV secuencial para móvil, copias de seguridad JSON, restauración con validación y copia previa, y uso local sin conexión.
- Si dos dispositivos cambian el mismo registro, conserva las dos versiones y permite elegir cuál sincronizar.
- Modos oscuro y claro y personalización de la marca para la app, los documentos imprimibles y las propuestas de cliente.
- IGIC general de Canarias como tipo inicial; el porcentaje se puede modificar para cada operación.

## Sincronización privada

En **Ajustes → Datos y nube**, solicita un código de verificación, abre el correo y escribe el código junto con una contraseña nueva. Después podrás iniciar sesión con la misma cuenta en Gestión Clientes y Control Laboral. El almacenamiento local y las copias JSON también funcionan sin iniciar sesión.

El Worker comprueba la sesión y guarda los registros de Gestión Clientes en `gestion_clientes`. Los adjuntos privados se guardan en la misma base D1. Los enlaces de presupuesto se consultan con su token y el propietario puede revocarlos.

El despliegue y la comprobación de la migración están documentados en [Cloudflare](cloudflare/README.md).

### Alcance de cifras y ubicación

Los informes no sustituyen a una contabilidad: los gastos no guardan por separado su IGIC. Los precios de compra y la tarifa Coelca deben venir del CSV/factura de la empresa. PVGIS usa la dirección mediante los geocodificadores disponibles; si la búsqueda no devuelve un punto, la app ya no inventa el centro de la isla. Las coincidencias aproximadas quedan marcadas en el presupuesto y deben revisarse en GRAFCAN. El servicio PVGIS responde con JSON, pero no permite lectura directa desde el navegador por CORS; por eso la importación del resultado sigue siendo manual hasta contar con un intermediario desplegado.

## Compilar desde el código

### PWA

Abre `index.html` con un servidor estático para desarrollo. El workflow de GitHub Pages publica la aplicación en [ivory37goku.github.io/gestion-clientes](https://ivory37goku.github.io/gestion-clientes/).

### APK Android

Con Java 17 y Android SDK disponibles, ejecuta desde `android-app`:

```powershell
.\gradlew.bat assembleDebug
```

Antes de compilar, Gradle sincroniza la versión web actual con los recursos de Android. El APK se genera en `android-app/app/build/outputs/apk/debug/app-debug.apk`.

### Windows

Con Node.js instalado, ejecuta desde la raíz:

```powershell
npm ci
npm run dist:win
```

El instalador NSIS se crea en `desktop-dist`. El workflow de Windows publica el instalador como artefacto de cada compilación de `main`.

Las pruebas de regresión locales se ejecutan con `npm test`. `npm audit` comprueba también las dependencias de compilación; la dependencia vulnerable de `minimatch` se fija en una versión corregida mediante overrides limitados a Electron Builder.

## Estructura del proyecto

| Ruta | Contenido |
| --- | --- |
| `index.html`, `app.js`, `styles.css` | Aplicación web y PWA |
| `core.js` | Validación de copias, fechas, importación fiscal y sincronización |
| `cliente.html` | Página pública de las propuestas compartidas |
| `cloud-config.js` | URLs públicas del Worker de Cloudflare |
| `android-app/` | Contenedor Android y proceso de sincronización de recursos web |
| `desktop/` | Aplicación Windows con Electron |
| `cloudflare/` | Worker de acceso, sincronización, adjuntos y enlaces de presupuestos |
| `downloads/` | APK Android de descarga directa |
| `screenshots/` | Capturas reales de la interfaz incluidas en este README |
| `.github/workflows/` | Publicación de Pages y compilaciones Android y Windows |

## Tecnologías

PWA con HTML, CSS y JavaScript, almacenamiento local, service worker y sincronización opcional mediante Cloudflare D1. Android se empaqueta con WebView y la aplicación de escritorio con Electron.

### Dónde editar cada parte

Los archivos de `modules/` son la fuente que usan la web, Windows, Linux y Android. Android los copia a sus recursos al compilar. Cambia el archivo original en `modules/` y Gradle se encarga de la copia.

| Archivo | Responsabilidad |
| --- | --- |
| `modules/presupuestos.js` | Editor, catálogo, materiales, márgenes y enlaces de propuestas. |
| `modules/facturas.js` | Facturas, cobros, gastos e informes financieros. |
| `modules/documentos-cliente.js` | Vista, impresión y PDF para clientes. |
| `modules/agenda.js` | Mi día, tareas, visitas, calendario y recordatorios. |
| `modules/clientes-obras.js` | Fichas relacionadas, conversión, edición compartida e historial. |
| `modules/contactos.js` | Bandeja, cola de llamadas y mensajes. |
| `modules/ubicaciones.js` | GPS, direcciones, mapas y estudio solar PVGIS. |
| `modules/entregas.js` | Entrega de obra y actas de conformidad. |
| `modules/documentos.js` | Fotos y PDF adjuntos, descarga y archivos de la copia. |
| `modules/nube.js` | Autenticación, sincronización y conflictos. |
| `modules/apariencia.js` | Identidad, logotipo y colores. |
| `modules/asistente.js` | Asistente local y conexión con el equipo. |

`app.js` reúne el arranque, la navegación, el estado compartido y los formularios comunes. Los módulos registran sus funciones y acciones al arrancar. Si se añade un módulo, regístralo en `index.html` y `sw.js` para incluirlo en el modo sin conexión. Los instaladores ya incluyen `modules/*.js`.

Abre ramas cortas `fix/...`, `feat/...` o `refactor/...` desde `main`. Ejecuta `npm test` y `npm run test:browser` antes de integrar. Las pruebas de navegador requieren Chromium y `pdftotext` de Poppler. Puedes indicar un Chromium del sistema con `TEST_CHROMIUM_PATH`. Una etiqueta `vX.Y.Z` desde `main` publica los instaladores y actualiza las descargas de Creaciones.
