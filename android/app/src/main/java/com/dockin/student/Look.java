package com.dockin.student;

/** The app's colour in the parts Android draws: teal in the preview build's new look, the leather brown in everyone else's. */
final class Look {
    private Look() {}

    static final boolean NEW = "preview".equals(BuildConfig.DOCKIN_CHANNEL);

    /** Bars and full panels. */
    static int brand() {
        return NEW ? 0xFF0F5F57 : 0xFF864220;
    }

    /** The small icon on a notification. */
    static int note(int everyday) {
        return NEW ? 0xFF0F5F57 : everyday;
    }
}
