package com.whatsapp.w4b;
import android.app.RemoteInput;
import android.content.*;
public class Respuesta extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    CharSequence t = RemoteInput.getResultsFromIntent(i).getCharSequence("texto");
    android.util.Log.i("FALSO", "RESPUESTA " + i.getIntExtra("id", 0) + " " + t);
    Falso.poner(c, i.getIntExtra("id", 0), i.getStringExtra("quien"), false, true, t.toString());
  }
}
