package com.tryplc.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import java.util.Calendar;
import java.util.Locale;

/**
 * The daily reminder, only when the user turned it on in the app.
 * Everything happens on the phone: an alarm once a day at the chosen time, and a notification when the user has
 * not done a step yet that day. Nothing goes over the network. The texts come from the page, in the user's language.
 * The alarm is inexact (no special permission): Android may move it a few minutes to save battery.
 * After a restart of the phone, an app update or a change of time zone, the alarm is set again.
 */
public class Reminder extends BroadcastReceiver {
    static final String ACTION = "com.tryplc.app.REMIND";
    private static final String PREFS = "remind", CHANNEL = "daily";
    private static final int ID = 1;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    static String day(Calendar d) {
        return String.format(Locale.ROOT, "%04d-%02d-%02d", d.get(Calendar.YEAR), d.get(Calendar.MONTH) + 1, d.get(Calendar.DAY_OF_MONTH));
    }

    private static PendingIntent alarmIntent(Context c) {
        Intent i = new Intent(c, Reminder.class).setAction(ACTION);
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** Set the alarm for the next time of day the user chose, or take it away when the reminder is off. */
    static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        SharedPreferences p = prefs(c);
        if (!p.getBoolean("on", false)) { am.cancel(alarmIntent(c)); return; }
        Calendar at = Calendar.getInstance();
        at.set(Calendar.HOUR_OF_DAY, p.getInt("h", 19));
        at.set(Calendar.MINUTE, p.getInt("m", 0));
        at.set(Calendar.SECOND, 0);
        at.set(Calendar.MILLISECOND, 0);
        if (at.getTimeInMillis() <= System.currentTimeMillis() + 30000) at.add(Calendar.DAY_OF_MONTH, 1);
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at.getTimeInMillis(), alarmIntent(c));
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        String a = intent == null ? null : intent.getAction();
        if (ACTION.equals(a)) { show(c, false); schedule(c); }
        else schedule(c);   // phone restarted, app updated, time or time zone changed
    }

    /** The notification of today, unless the user already did a step today. test: show it now, whatever the day. */
    static void show(Context c, boolean test) {
        SharedPreferences p = prefs(c);
        if (!test && !p.getBoolean("on", false)) return;
        Calendar now = Calendar.getInstance(), y = Calendar.getInstance();
        y.add(Calendar.DAY_OF_MONTH, -1);
        String last = p.getString("last", "");
        if (!test && day(now).equals(last)) return;   // today counts already: nothing to remind
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || !nm.areNotificationsEnabled()) return;
        int n = p.getInt("n", 0);
        String text = day(y).equals(last) && n > 0 ? p.getString("tStreak", "").replace("{0}", String.valueOf(n)) : p.getString("tPlain", "");
        if (text.isEmpty()) text = "A few minutes of PLC today? Your next step is ready.";
        NotificationChannel ch = new NotificationChannel(CHANNEL, p.getString("chan", "Daily reminder"), NotificationManager.IMPORTANCE_DEFAULT);
        nm.createNotificationChannel(ch);
        Intent open = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification note = new Notification.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_ps)
            .setColor(0xFF088339)
            .setContentTitle(p.getString("title", "PLC Start"))
            .setContentText(text)
            .setStyle(new Notification.BigTextStyle().bigText(text))
            .setContentIntent(pi)
            .setAutoCancel(true)
            .build();
        try { nm.notify(ID, note); } catch (SecurityException e) { /* the permission was taken away */ }
    }

    /** The user opened the app or did a step: today's notification is not needed any more. */
    static void clear(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(ID);
    }
}
