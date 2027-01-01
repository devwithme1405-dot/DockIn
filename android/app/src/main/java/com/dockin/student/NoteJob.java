package com.dockin.student;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

/** Sends what was answered from a notification while there was no network, as soon as there is one. */
public class NoteJob extends JobService {

    private static final int JOB_ID = 4203;

    static void schedule(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        try {
            js.schedule(new JobInfo.Builder(JOB_ID, new ComponentName(c, NoteJob.class))
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    // Not in the way of the first try, which is made right away.
                    .setMinimumLatency(15_000)
                    .setPersisted(true)
                    .build());
        } catch (RuntimeException ignored) {
            // A phone that refuses background jobs sends it when DockIn opens.
        }
    }

    static void done(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js != null) js.cancel(JOB_ID);
    }

    @Override
    public boolean onStartJob(final JobParameters params) {
        final Context c = getApplicationContext();
        // Not sent this time either: Android comes back with longer and longer gaps.
        new Thread(() -> jobFinished(params, !Notes.flushAnswers(c)), "dockin-answers").start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }
}
