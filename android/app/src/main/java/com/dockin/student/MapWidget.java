package com.dockin.student;

import android.content.Context;
import android.widget.RemoteViews;

import org.json.JSONObject;

/** The campus map with the friends who are on it. In the preview build only. */
public class MapWidget extends Widgets.Base {
    @Override
    RemoteViews campus(Context c, JSONObject d, int w, int h) {
        return CampusWidgets.map(c, d, w, h);
    }

    /** There is no older look of this one. */
    @Override
    RemoteViews draw(Context c, JSONObject d, int heightDp) {
        return CampusWidgets.map(c, d, 250, heightDp);
    }
}
