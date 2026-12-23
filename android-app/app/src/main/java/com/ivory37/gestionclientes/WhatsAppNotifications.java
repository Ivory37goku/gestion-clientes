package com.ivory37.gestionclientes;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Person;
import android.app.RemoteInput;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.os.Parcelable;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Lee los mensajes individuales que WhatsApp Business muestra como notificación y contesta con su
 * propio botón «Responder», igual que un reloj. Nunca contesta por su cuenta: solo cuando lo pide la pantalla.
 */
public final class WhatsAppNotifications extends NotificationListenerService {
    static final String WHATSAPP_BUSINESS = "com.whatsapp.w4b";
    private static final String PREFS = "whatsapp_notifications";
    private static final int MAX_WAITING = 300;
    private static final int MAX_SEEN = 800;
    private static final Map<String, Reply> REPLIES = new HashMap<>();
    private static Runnable screen;
    private static boolean connected;

    private static final class Reply {
        final String notification;
        final Notification.Action action;

        Reply(String notification, Notification.Action action) {
            this.notification = notification;
            this.action = action;
        }
    }

    @Override
    public void onListenerConnected() {
        synchronized (REPLIES) { connected = true; }
        try {
            StatusBarNotification[] active = getActiveNotifications();
            if (active != null) for (StatusBarNotification item : active) read(item);
        } catch (RuntimeException error) {
            android.util.Log.w("GestionClientes", "No se pudieron leer las notificaciones pendientes.");
        }
        refreshScreen();
    }

    @Override
    public void onListenerDisconnected() {
        synchronized (REPLIES) {
            connected = false;
            REPLIES.clear();
        }
        refreshScreen();
    }

    @Override
    public void onNotificationPosted(StatusBarNotification item) {
        if (item == null || !WHATSAPP_BUSINESS.equals(item.getPackageName())) return;
        read(item);
        refreshScreen();
    }

    @Override
    public void onNotificationRemoved(StatusBarNotification item) {
        if (item == null || !WHATSAPP_BUSINESS.equals(item.getPackageName())) return;
        synchronized (REPLIES) {
            REPLIES.values().removeIf(reply -> reply.notification.equals(item.getKey()));
        }
        refreshScreen();
    }

    private void read(StatusBarNotification item) {
        if (!WHATSAPP_BUSINESS.equals(item.getPackageName())) return;
        Notification notification = item.getNotification();
        if (notification == null || (notification.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        Bundle extras = notification.extras;
        String chat = Build.VERSION.SDK_INT >= 26 && notification.getShortcutId() != null ? notification.getShortcutId() : "";
        boolean group = Build.VERSION.SDK_INT >= 28
                ? extras.getBoolean(Notification.EXTRA_IS_GROUP_CONVERSATION, false)
                : extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE) != null;
        if (group || chat.endsWith("@g.us") || chat.endsWith("@broadcast") || chat.endsWith("@newsletter")) return;
        // Las llamadas y los avisos internos de WhatsApp no llevan respuesta escrita.
        Notification.Action action = replyAction(notification);
        String name = clean(extras.getCharSequence(Notification.EXTRA_TITLE))
                .replaceFirst("\\s*\\(\\d+ [^)]*\\)$", "");
        if (action == null || name.isEmpty()) return;

        String phone = name.matches("\\+?[\\d\\s().-]{8,24}") ? name : "";
        if (phone.isEmpty() && chat.matches("\\d{8,15}@s\\.whatsapp\\.net")) phone = "+" + chat.substring(0, chat.indexOf('@'));
        String conversation = hash(chat.isEmpty() ? name : chat);
        synchronized (REPLIES) { REPLIES.put(conversation, new Reply(item.getKey(), action)); }

        List<JSONObject> found = new ArrayList<>();
        try {
            Parcelable[] messages = extras.getParcelableArray(Notification.EXTRA_MESSAGES);
            if (messages != null) {
                for (Parcelable value : messages) {
                    if (!(value instanceof Bundle)) continue;
                    Bundle message = (Bundle) value;
                    // Sin remitente es un mensaje propio.
                    String sender = clean(message.getCharSequence("sender"));
                    if (Build.VERSION.SDK_INT >= 28) {
                        Person person = message.getParcelable("sender_person");
                        if (person != null && sender.isEmpty()) sender = clean(person.getName());
                        if (person != null && phone.isEmpty() && person.getUri() != null && person.getUri().startsWith("tel:")) {
                            phone = person.getUri().substring(4);
                        }
                    }
                    if (!sender.isEmpty()) add(found, conversation, message.getCharSequence("text"), message.getLong("time"));
                }
            } else {
                add(found, conversation, extras.getCharSequence(Notification.EXTRA_TEXT), notification.when);
            }
            for (JSONObject message : found) message.put("name", phone.equals(name) ? "" : name).put("phone", phone);
            save(this, found);
        } catch (JSONException error) {
            android.util.Log.w("GestionClientes", "No se pudo guardar un mensaje de WhatsApp.");
        }
    }

    private static void add(List<JSONObject> found, String conversation, CharSequence value, long time) throws JSONException {
        String text = value == null ? "" : value.toString().trim();
        if (text.isEmpty() || time <= 0) return;
        if (text.length() > 4000) text = text.substring(0, 4000);
        found.add(new JSONObject().put("id", "wa-" + hash(conversation + "\n" + time + "\n" + text))
                .put("chat", conversation).put("text", text).put("time", time));
    }

    private static Notification.Action replyAction(Notification notification) {
        if (notification.actions == null) return null;
        for (Notification.Action action : notification.actions) {
            if (action.actionIntent == null || action.getRemoteInputs() == null) continue;
            for (RemoteInput input : action.getRemoteInputs()) if (input.getAllowFreeFormInput()) return action;
        }
        return null;
    }

    private static String clean(CharSequence value) {
        // WhatsApp añade marcas invisibles de dirección alrededor de los teléfonos.
        return value == null ? "" : value.toString().replaceAll("[\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069]", "")
                .replace('\u00a0', ' ').trim();
    }

    private static String hash(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            StringBuilder result = new StringBuilder();
            for (int i = 0; i < 16; i++) result.append(String.format(java.util.Locale.ROOT, "%02x", digest[i]));
            return result.toString();
        } catch (NoSuchAlgorithmException error) {
            throw new IllegalStateException(error);
        }
    }

    private static JSONArray list(SharedPreferences prefs, String key) {
        try { return new JSONArray(prefs.getString(key, "[]")); } catch (JSONException error) { return new JSONArray(); }
    }

    private static JSONArray last(JSONArray values, int limit) {
        JSONArray result = new JSONArray();
        for (int i = Math.max(0, values.length() - limit); i < values.length(); i++) result.put(values.opt(i));
        return result;
    }

    // Una misma notificación repite los mensajes anteriores: se recuerda cuáles ya se guardaron.
    private static synchronized void save(Context context, List<JSONObject> messages) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, MODE_PRIVATE);
        JSONArray waiting = list(prefs, "waiting");
        JSONArray seen = list(prefs, "seen");
        Set<String> known = new HashSet<>();
        for (int i = 0; i < seen.length(); i++) known.add(seen.optString(i));
        boolean changed = false;
        for (JSONObject message : messages) {
            if (!known.add(message.optString("id"))) continue;
            waiting.put(message);
            seen.put(message.optString("id"));
            changed = true;
        }
        if (changed) prefs.edit().putString("waiting", last(waiting, MAX_WAITING).toString())
                .putString("seen", last(seen, MAX_SEEN).toString()).commit();
    }

    static synchronized String waiting(Context context) {
        return list(context.getSharedPreferences(PREFS, MODE_PRIVATE), "waiting").toString();
    }

    static synchronized boolean remove(Context context, String ids) {
        try {
            JSONArray input = new JSONArray(ids);
            Set<String> done = new HashSet<>();
            for (int i = 0; i < input.length(); i++) done.add(input.optString(i));
            SharedPreferences prefs = context.getSharedPreferences(PREFS, MODE_PRIVATE);
            JSONArray current = list(prefs, "waiting");
            JSONArray rest = new JSONArray();
            for (int i = 0; i < current.length(); i++) {
                JSONObject message = current.optJSONObject(i);
                if (message != null && !done.contains(message.optString("id"))) rest.put(message);
            }
            return prefs.edit().putString("waiting", rest.toString()).commit();
        } catch (JSONException error) {
            return false;
        }
    }

    static boolean allowed(Context context) {
        String listeners = Settings.Secure.getString(context.getContentResolver(), "enabled_notification_listeners");
        if (listeners == null) return false;
        ComponentName service = new ComponentName(context, WhatsAppNotifications.class);
        for (String value : listeners.split(":")) if (service.equals(ComponentName.unflattenFromString(value))) return true;
        return false;
    }

    static String state(Context context) {
        JSONArray chats = new JSONArray();
        synchronized (REPLIES) { for (String chat : REPLIES.keySet()) chats.put(chat); }
        try { return new JSONObject().put("allowed", allowed(context)).put("canReply", chats).toString(); }
        catch (JSONException error) { return "{}"; }
    }

    static boolean reply(Context context, String conversation, String text) {
        Reply reply;
        synchronized (REPLIES) { reply = REPLIES.get(conversation); }
        if (reply == null || text == null || text.trim().isEmpty() || text.length() > 4000) return false;
        RemoteInput[] inputs = reply.action.getRemoteInputs();
        Bundle results = new Bundle();
        for (RemoteInput input : inputs) if (input.getAllowFreeFormInput()) results.putCharSequence(input.getResultKey(), text);
        Intent answer = new Intent().addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
        RemoteInput.addResultsToIntent(inputs, answer, results);
        try {
            reply.action.actionIntent.send(context, 0, answer);
            return true;
        } catch (PendingIntent.CanceledException error) {
            synchronized (REPLIES) { REPLIES.remove(conversation, reply); }
            return false;
        }
    }

    // Tras actualizar la app, Android a veces tarda en volver a conectar el servicio.
    static void reconnect(Context context) {
        boolean waiting;
        synchronized (REPLIES) { waiting = !connected; }
        if (waiting && allowed(context)) requestRebind(new ComponentName(context, WhatsAppNotifications.class));
    }

    static void watch(Runnable next) {
        synchronized (REPLIES) { screen = next; }
    }

    private static void refreshScreen() {
        Runnable current;
        synchronized (REPLIES) { current = screen; }
        if (current != null) current.run();
    }
}
