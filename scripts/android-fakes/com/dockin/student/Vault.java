package com.dockin.student;

import android.content.Context;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** The real one needs the phone's keystore; here secrets just sit in memory. */
final class Vault {
    static final Map<String, String> in = new ConcurrentHashMap<>();
    static void put(Context c, String name, String value) { if (value == null) in.remove(name); else in.put(name, value); }
    static String get(Context c, String name) { return in.get(name); }
    static void remove(Context c, String... names) { for (String n : names) in.remove(n); }
}
