# Worker de Gestión Clientes y Control Laboral

`ivory37-d1-api` autentica a los usuarios y sincroniza ambas aplicaciones. `SYNC_DB` contiene cuentas, sesiones, registros y adjuntos privados. `DB` conserva la base de enlaces públicos de presupuestos, con las fechas de caducidad y las decisiones existentes.

## Despliegue

1. Comprueba en `wrangler.jsonc` las dos bases de la cuenta y aplica las migraciones a `SYNC_DB` con `wrangler d1 migrations apply SYNC_DB --remote`.
2. Configura los secretos `BREVO_API_KEY` y `AUTH_FROM_EMAIL` en `ivory37-d1-api`. Verifica primero el remitente en Brevo y usa el plan gratuito.
3. En una migración de cuentas existentes, registra en `sync_legacy_owners` el correo verificado y el mismo identificador que figura en las filas importadas. Guarda también en `sync_attachments` los archivos remotos referenciados por Gestión Clientes. Verifica los datos sin incluir correos, credenciales ni documentos en el repositorio.
4. Despliega con `wrangler deploy`. Prueba la entrega de correo, la verificación y los dos flujos de sincronización con una cuenta de prueba. Comprueba los enlaces existentes y recupera un adjunto con su cuenta propietaria antes de publicar los instaladores.
5. Comprueba si hubo cambios en el origen desde la exportación y reconcilia cualquier cambio antes de activar las nuevas versiones. Publica ambas versiones después de verificar la transición.

## Pruebas

`npm test` ejecuta la autenticación, las reglas de concurrencia y el aislamiento de datos y adjuntos del Worker contra SQLite local. El envío del correo se simula durante la prueba.
