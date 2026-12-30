package com.dockin.student;

import android.content.Context;
import android.widget.RemoteViews;

import org.json.JSONObject;

/** Snaps: how many are waiting and who from; a tap opens them, or the camera. In the preview build only. */
public class SnapWidget extends Widgets.Base {
    @Override
    RemoteViews campus(Context c, JSONObject d, int w, int h) {
        return CampusWidgets.snap(c, d, w, h);
    }

    /** There is no older look of this one. */
    @Override
    RemoteViews draw(Context c, JSONObject d, int heightDp) {
        return CampusWidgets.snap(c, d, 250, heightDp);
    }
}
