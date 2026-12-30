package noor.light.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/** Shows a notification for what happened while the app was closed or in the background. */
public class Notices extends FirebaseMessagingService {
  static void channels(Context c) {
    NotificationManager m = c.getSystemService(NotificationManager.class);
    NotificationChannel calls = new NotificationChannel("calls", "المكالمات", NotificationManager.IMPORTANCE_HIGH);
    calls.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
    calls.enableVibration(true); calls.setVibrationPattern(new long[] { 0, 700, 500, 700, 500, 700 });
    m.createNotificationChannel(calls);
    m.createNotificationChannel(new NotificationChannel("messages", "الرسايل", NotificationManager.IMPORTANCE_HIGH));
    m.createNotificationChannel(new NotificationChannel("social", "الأصحاب والتفاعلات", NotificationManager.IMPORTANCE_DEFAULT));
  }

  @Override public void onMessageReceived(RemoteMessage m) { show(this, m.getData()); }

  static void show(Context c, Map<String, String> d) {
    String kind = d.get("kind"), tag = d.get("tag"), name = d.get("name");
    if (kind == null || tag == null) return;
    NotificationManager m = c.getSystemService(NotificationManager.class);
    if (kind.equals("hangup")) { m.cancel(tag, 1); return; }
    if (MainActivity.visible) return; // the open app shows it by itself
    String text, page = null, channel = "social"; boolean call = false;
    switch (kind) {
      case "call": text = "بيتصل بيك"; channel = "calls"; call = true; break;
      case "video": text = "بيتصل بيك فيديو"; channel = "calls"; call = true; break;
      case "message": text = "بعتلك رسالة"; page = "chat"; channel = "messages"; break;
      case "missed": text = "اتصل بيك ومردتش"; page = "chat"; channel = "messages"; break;
      case "like": text = "تفاعل مع منشورك"; page = "post"; break;
      case "comment": text = "علّق على منشورك"; page = "post"; break;
      case "reply": text = "رد على تعليقك"; page = "post"; break;
      case "friendAsk": text = "بعتلك طلب صداقة"; page = "profile"; break;
      case "friendOk": text = "قبل طلب الصداقة"; page = "profile"; break;
      case "joinAsk": text = "عايز ينضم لجروب عندك"; page = "space"; break;
      case "joinOk": text = "قبل انضمامك لجروب"; page = "space"; break;
      case "room": text = "رسالة جديدة في الجروب"; page = "room"; channel = "messages"; break;
      case "roomAdd": text = "ضافك لجروب دردشة"; page = "room"; break;
      case "coming": text = "جاي مناسبتك"; page = "event"; break;
      case "soon": text = "مناسبته قربت"; page = "event"; break;
      case "birthday": text = "عيد ميلاده النهارده"; break;
      case "mention": text = "ذكر اسمك في منشور"; page = "post"; break;
      case "game": text = "عايز يلعب معاك إكس أو"; page = "game"; break;
      case "report": text = "بعت بلاغ جديد"; break;
      default: text = "عندك إشعار جديد";
    }
    long id = 0; try { id = Long.parseLong(String.valueOf(d.get("ref"))); } catch (NumberFormatException e) { page = null; }
    channels(c);
    Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    if (page != null) open.putExtra("page", page).putExtra("id", id);
    PendingIntent tap = PendingIntent.getActivity(c, tag.hashCode(), open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    Notification.Builder b = new Notification.Builder(c, channel).setSmallIcon(R.drawable.lamp).setColor(0xFF0B3B36)
      .setContentTitle(name == null || name.isEmpty() ? "نور لايت" : name).setContentText(call ? text + ". اضغط عشان ترد" : text)
      .setContentIntent(tap).setAutoCancel(true).setCategory(call ? Notification.CATEGORY_CALL : channel.equals("messages") ? Notification.CATEGORY_MESSAGE : Notification.CATEGORY_SOCIAL);
    if (call) b.setTimeoutAfter(45000).setOngoing(true);
    Notification n = b.build();
    if (call) n.flags |= Notification.FLAG_INSISTENT; // keeps ringing until answered, dismissed or timed out
    m.notify(tag, 1, n);
  }
}
