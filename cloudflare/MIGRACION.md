# Migración de Gestión Clientes y Control Laboral

El modo D1 se activa con `d1Url` en la configuración de cada aplicación. Usa el UUID original para conservar la separación entre cuentas y las copias locales. El Worker guarda las secciones de cada aplicación por separado y responde con la revisión actual sin reenviar datos si coincide con la del dispositivo. Los adjuntos van en una tabla privada aparte, en bloques de 512 KiB. No se necesita R2.

## Importación

1. Comprueba en Cloudflare que el Worker y D1 estén en el plan gratuito y confirma la base de destino. El archivo `wrangler.jsonc` apunta a la base existente de pruebas. Conserva una exportación de esa base y de Supabase antes de cambiar nada.
2. Guarda en una carpeta privada fuera del repositorio un JSON con la lista de filas `{ app, user_id, payload }`. Usa `clientes` para `public.gestion_clientes` y `laboral` para `public.ivory37_sync`. Conserva también las copias locales que contengan cambios sin sincronizar.
3. Descarga los objetos privados referenciados por `documents[].attachment.path`. Guarda un inventario JSON con entradas `{ path, file }`. `file` es la ruta al archivo descargado y `path` es el identificador original de Storage.
4. Genera el SQL y los códigos fuera del repositorio con `node cloudflare/prepare-import.mjs origen.json datos.sql dispositivos.json adjuntos.json`. El comando comprueba los hashes de los adjuntos y se detiene si falta alguno. Guarda los códigos en un gestor de contraseñas y usa el campo de código de acceso de cada app. Los códigos tienen una caducidad de 90 días. Revocar un código consiste en retirar su fila de `sync_devices`; el UUID y los datos permanecen.
5. Con el acceso de Cloudflare autorizado, revisa las migraciones ya aplicadas, crea las tablas de sincronización en el destino y prueba la importación en una base de ensayo. Compara los recuentos por aplicación, descarga los adjuntos y verifica el aislamiento y una sincronización de ida y vuelta antes de habilitar `d1Url` en las compilaciones de producción.
6. Comprueba que se abren y se pueden revocar los enlaces de presupuesto existentes en D1. Mantén Supabase disponible como copia de recuperación hasta que se compruebe el cambio en todos los dispositivos.

Las rutas de sincronización y de adjuntos usan el código D1. El Worker sigue aceptando las sesiones de Supabase en la ruta antigua de gestión de enlaces durante la transición. Retira esa compatibilidad tras activar D1 en todos los dispositivos.
