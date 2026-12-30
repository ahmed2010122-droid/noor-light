package noor.light.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import com.google.firebase.messaging.FirebaseMessaging;
import java.util.HashMap;
import java.util.Map;

/** Only in test builds: lets the build machine show a notification and check that Firebase answers. */
public class Check extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    if (i.hasExtra("kind")) { Map<String, String> d = new HashMap<>(); for (String k : new String[] { "kind", "name", "ref", "tag" }) d.put(k, i.getStringExtra(k)); Notices.show(c, d); }
    else FirebaseMessaging.getInstance().getToken().addOnCompleteListener(t -> Log.i("NoorCheck", t.isSuccessful() ? "token ok, length " + t.getResult().length() : "token failed: " + t.getException()));
  }
}
