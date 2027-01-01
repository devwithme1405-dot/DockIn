package com.dockin.student;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;

import androidx.core.app.RemoteInput;

/** The two buttons on a chat notification, Reply and Mark as read. DockIn itself does not open. */
public class NoteAction extends BroadcastReceiver {

    /** Where Android puts what was typed. */
    static final String TEXT = "text";
    private static final String TAG = "tag";
    private static final String REPLY = "com.dockin.student.REPLY.";
    private static final String READ = "com.dockin.student.READ.";

    static PendingIntent reply(Context c, String tag) {
        // Android writes the typed words into this one, so it has to be allowed to change it.
        int may = Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
        return to(c, REPLY, tag, may);
    }

    static PendingIntent read(Context c, String tag) {
        return to(c, READ, tag, PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent to(Context c, String what, String tag, int flags) {
        Intent i = new Intent(c, NoteAction.class).setAction(what + tag).putExtra(TAG, tag);
        return PendingIntent.getBroadcast(c, tag.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | flags);
    }

    @Override
    public void onReceive(Context context, Intent i) {
        final Context c = context.getApplicationContext();
        final String tag = i.getStringExtra(TAG);
        if (tag == null || i.getAction() == null) return;
        final String said = i.getAction().startsWith(REPLY) ? typed(i) : null;
        if (said != null && said.isEmpty()) return;
        final PendingResult hold = goAsync();
        new Thread(() -> {
            try {
                if (said != null) Notes.reply(c, tag, said);
                else Notes.markRead(c, tag);
                // Put down first: if Android ends this app, or there is no network, the job sends it.
                NoteJob.schedule(c);
                if (Notes.flushAnswers(c)) NoteJob.done(c);
            } finally {
                hold.finish();
            }
        }, "dockin-answer").start();
    }

    private static String typed(Intent i) {
        Bundle typed = RemoteInput.getResultsFromIntent(i);
        CharSequence said = typed == null ? null : typed.getCharSequence(TEXT);
        String text = said == null ? "" : said.toString().trim();
        return text.length() > 4000 ? text.substring(0, 4000) : text;
    }
}
