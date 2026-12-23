# Conectar WhatsApp oficial

El código está preparado, pero apagado: hasta terminar estos pasos la app funciona como siempre.

## Antes de empezar

- **Prueba primero con el número de prueba que da Meta.** Así no tocas el WhatsApp del negocio.
- **No des de alta el número del negocio a mano.** Para usarlo a la vez en WhatsApp Business y en la app hace falta la «coexistencia», que se activa escaneando un QR. Lo habitual es hacerlo con un proveedor autorizado por Meta. Ese proveedor debe permitir usar la API de Meta directamente; si obliga a usar la suya, hay que adaptar el código.
- Solo se puede contestar con texto libre durante las 24 horas siguientes al último mensaje del cliente. Después la app ofrece abrir WhatsApp.
- Meta puede cobrar a partir de cierto número de mensajes. Revisa la tarifa vigente antes de activarlo.
- Las fotos y los audios aparecen como aviso; se abren en WhatsApp.

## 1. En Meta (lo hace el dueño)

1. Entra en `developers.facebook.com`, crea una app de empresa y añade WhatsApp.
2. Apunta el **identificador del número de teléfono** (no es el número).
3. En la configuración básica de la app, copia la **clave secreta de la app**.
4. En la configuración del negocio, crea un **usuario del sistema**, asígnale la app y la cuenta de WhatsApp, y genera una clave con los permisos `whatsapp_business_messaging` y `whatsapp_business_management`. La clave temporal de la página de inicio caduca enseguida.

No envíes estas claves por chat ni las guardes en el repositorio.

## 2. En Cloudflare

Primero la tabla, después las claves y por último el despliegue:

```sh
npx wrangler d1 migrations apply SYNC_DB --remote
npx wrangler secret put WHATSAPP_PHONE_NUMBER_ID
npx wrangler secret put WHATSAPP_ACCESS_TOKEN
npx wrangler secret put WHATSAPP_APP_SECRET
npx wrangler secret put WHATSAPP_VERIFY_TOKEN
npx wrangler secret put WHATSAPP_OWNER_EMAIL
npx wrangler deploy
```

- `WHATSAPP_VERIFY_TOKEN`: una frase larga inventada; se repite en el paso 3.
- `WHATSAPP_OWNER_EMAIL`: el correo con el que el dueño entra en Gestión Clientes. Solo esa cuenta ve y envía mensajes.
- `WHATSAPP_API_VERSION` es opcional; por defecto se usa `v27.0`.

Si falta una sola clave obligatoria, la conexión queda apagada.

## 3. Unir Meta con la app

1. En WhatsApp → Configuración → Webhook, pon la dirección `https://ivory37-d1-api.ivory4648.workers.dev/api/whatsapp/webhook` y la misma frase de `WHATSAPP_VERIFY_TOKEN`.
2. Suscribe el campo `messages`. Con coexistencia, suscribe también `smb_message_echoes` para ver lo contestado desde el móvil.
3. Escribe al número desde otro teléfono. El mensaje debe aparecer en la Bandeja en menos de un minuto.
4. Contesta desde la app y comprueba que llega.

## Para apagarlo

Borra una de las claves, por ejemplo con `npx wrangler secret delete WHATSAPP_ACCESS_TOKEN`. La app vuelve a abrir WhatsApp como antes.

## Datos guardados

Número, nombre de perfil, texto, fecha e identificador. Cada hora se borran los mensajes de 90 días o más, y los recibidos más antiguos si pasan de 5.000.
