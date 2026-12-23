# Worker de Gestión Clientes y Control Laboral

`ivory37-d1-api` autentica a los usuarios y sincroniza ambas aplicaciones. `SYNC_DB` contiene cuentas, sesiones, registros y adjuntos privados. `DB` conserva la base de enlaces públicos de presupuestos, con las fechas de caducidad y las decisiones existentes.

## Despliegue

1. Comprueba en `wrangler.jsonc` las dos bases de la cuenta y aplica las migraciones a `SYNC_DB` y `DB` con `wrangler d1 migrations apply SYNC_DB --remote` y `wrangler d1 migrations apply DB --remote`. Confirma ambas con `wrangler d1 migrations list <binding> --remote`. La migración de `DB` es idempotente para instalaciones anteriores cuyo esquema ya existía sin registro de migración.
2. Configura los secretos `BREVO_API_KEY` y `AUTH_FROM_EMAIL` en `ivory37-d1-api` con `wrangler secret put`; nunca los pongas en `wrangler.jsonc`, el repositorio ni logs. `.env.example` solo documenta nombres y valores ficticios para desarrollo. En GitHub Actions, añade `ANDROID_KEYSTORE_BASE64` y `ANDROID_KEYSTORE_PASSWORD` como Actions secrets para firmar Android. No existe una clave de firma de ejemplo: cada keystore debe permanecer privado y las actualizaciones deben conservar su certificado.
3. En una migración de cuentas existentes, registra en `sync_legacy_owners` el correo verificado y el mismo identificador que figura en las filas importadas. Guarda también en `sync_attachments` los archivos remotos referenciados por Gestión Clientes. Verifica los datos sin incluir correos, credenciales ni documentos en el repositorio.
4. Despliega con `wrangler deploy`. Prueba la entrega de correo, la verificación y los dos flujos de sincronización con una cuenta de prueba. Comprueba los enlaces existentes y recupera un adjunto con su cuenta propietaria antes de publicar los instaladores.
5. Comprueba si hubo cambios en el origen desde la exportación y reconcilia cualquier cambio antes de activar las nuevas versiones. Publica ambas versiones después de verificar la transición.

## WhatsApp oficial

Es opcional y permanece apagado sin sus secretos. Los pasos están en [`docs/whatsapp-oficial.md`](../docs/whatsapp-oficial.md). La migración `0003_whatsapp.sql` debe aplicarse antes de desplegar, porque la limpieza de cada hora usa su tabla.

## Pruebas

`npm test` ejecuta la autenticación, las reglas de concurrencia y el aislamiento de datos y adjuntos del Worker contra SQLite local. El envío del correo se simula durante la prueba. Para inspeccionar cobertura: `node --experimental-test-coverage --test`; el objetivo es llegar al 80% antes de declarar cobertura completa. La suite no contacta un D1 remoto ni envía correo real.
