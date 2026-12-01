package com.ivory37.gestionclientes;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

public final class ReminderReceiver extends BroadcastReceiver {
    static final String OPEN_MY_DAY = "open_my_day";
    static final String CHANNEL = "gestion_clientes_reminders";
    private static final String ALARM_ACTION = "com.ivory37.gestionclientes.REMINDERS_DUE";
    private static final long RETENTION_MS = 36L * 24L * 60L * 60L * 1000L;
    private static final long HORIZON_MS = 37L * 24L * 60L * 60L * 1000L;
    private static final int MAX_REMINDERS = 512;

    private static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences("scheduled_reminders", Context.MODE_PRIVATE);
    }

    static synchronized boolean replacePlan(Context context, String input) {
        if (input == null || input.length() > 400_000) return false;
        try {
            JSONArray plan = new JSONArray(input);
            if (plan.length() > MAX_REMINDERS) return false;
            if (!preferences(context).edit().putString("plan", input).commit()) return false;
            refresh(context, false);
            return true;
        } catch (JSONException error) {
            return false;
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (ALARM_ACTION.equals(action) || Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
                || Intent.ACTION_TIME_CHANGED.equals(action)) {
            refresh(context, true);
        }
    }

    private static synchronized void refresh(Context context, boolean deliver) {
        SharedPreferences prefs = preferences(context);
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (alarms == null) return;
        Intent intent = new Intent(context, ReminderReceiver.class).setAction(ALARM_ACTION);
        PendingIntent alarm = PendingIntent.getBroadcast(context, 0, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        long now = System.currentTimeMillis();
        long next = Long.MAX_VALUE;
        List<JSONObject> ready = new ArrayList<>();
        try {
            JSONArray plan = new JSONArray(prefs.getString("plan", "[]"));
            JSONObject shown = new JSONObject(prefs.getString("shown", "{}"));
            boolean trimmed = false;
            Iterator<String> keys = shown.keys();
            while (keys.hasNext()) {
                String key = keys.next();
                if (now - shown.optLong(key) > RETENTION_MS) {
                    keys.remove();
                    trimmed = true;
                }
            }
            for (int i = 0; i < plan.length(); i++) {
                JSONObject item = plan.optJSONObject(i);
                if (item == null) continue;
                String key = item.optString("key");
                long at = item.optLong("at");
                long until = item.optLong("until");
                if (key.isEmpty() || key.length() > 200 || shown.has(key) || at <= 0
                        || until <= now || at > until || at > now + HORIZON_MS) continue;
                if (deliver && at <= now) ready.add(item);
                else next = Math.min(next, Math.max(at, now + 500));
            }
            if (!ready.isEmpty() && notify(context, ready)) {
                for (JSONObject item : ready) shown.put(item.optString("key"), now);
                trimmed = true;
            }
            if (trimmed) prefs.edit().putString("shown", shown.toString()).commit();
        } catch (JSONException error) {
            android.util.Log.w("GestionClientes", "No se pudo leer el plan de avisos", error);
        }
        if (next == Long.MAX_VALUE) alarms.cancel(alarm);
        else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, alarm);
    }

    private static String limit(String text, int length) {
        return text.length() <= length ? text : text.substring(0, length);
    }

    private static boolean notify(Context context, List<JSONObject> items) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null || !manager.areNotificationsEnabled()) return false;
        String title = items.size() == 1 ? items.get(0).optString("title") : "Gestión Clientes · " + items.size() + " avisos";
        StringBuilder text = new StringBuilder();
        for (JSONObject item : items) {
            if (text.length() > 0) text.append(" · ");
            if (items.size() > 1) text.append(limit(item.optString("title"), 80)).append(": ");
            text.append(limit(item.optString("body"), 360));
            if (text.length() > 480) break;
        }
        String body = limit(text.toString(), 480);
        Intent open = new Intent(context, MainActivity.class).putExtra(OPEN_MY_DAY, true)
                .setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent launch = PendingIntent.getActivity(context, 1, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(context, CHANNEL) : new Notification.Builder(context);
        Notification notification = builder.setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(limit(title, 120)).setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setContentIntent(launch).setAutoCancel(true).build();
        try {
            manager.notify(items.get(0).optString("key").hashCode(), notification);
            return true;
        } catch (SecurityException denied) {
            return false;
        }
    }
}
