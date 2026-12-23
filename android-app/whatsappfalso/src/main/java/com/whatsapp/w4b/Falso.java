package com.whatsapp.w4b;
import android.app.*;
import android.content.*;
import android.os.Bundle;
public class Falso extends Activity {
  static final long T = System.currentTimeMillis() - 60000;
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("m", "Mensajes", 3));
    String paso = getIntent().getStringExtra("paso");
    if ("quitar".equals(paso)) getSystemService(NotificationManager.class).cancelAll();
    else {
      poner(this, 1, "Ana López", false, true, null);
      poner(this, 2, "\u200e+34 611 22 23 33", false, true, null);
      poner(this, 3, "Grupo de obra", true, true, null);
      poner(this, 4, "Llamada entrante", false, false, null);
    }
    finish();
  }
  static void poner(Context c, int id, String quien, boolean grupo, boolean responde, String mia) {
    Notification.MessagingStyle s = new Notification.MessagingStyle(new Person.Builder().setName("Yo").build());
    Person p = new Person.Builder().setName(quien).build();
    s.addMessage("Primero de " + id, T, p).addMessage("Segundo de " + id, T + 1000, p);
    if (mia != null) s.addMessage(mia, T + 50000, (Person) null);
    if (grupo) s.setGroupConversation(true).setConversationTitle(quien);
    Notification.Builder n = new Notification.Builder(c, "m").setSmallIcon(android.R.drawable.ic_dialog_email)
      .setContentTitle(quien).setStyle(s).setOnlyAlertOnce(true);
    if (responde) n.addAction(new Notification.Action.Builder(null, "Responder", PendingIntent.getBroadcast(c, id,
      new Intent(c, Respuesta.class).putExtra("id", id).putExtra("quien", quien), 33554432 | PendingIntent.FLAG_UPDATE_CURRENT))
      .addRemoteInput(new RemoteInput.Builder("texto").setLabel("Responder").build()).build());
    c.getSystemService(NotificationManager.class).notify(id, n.build());
  }
}
