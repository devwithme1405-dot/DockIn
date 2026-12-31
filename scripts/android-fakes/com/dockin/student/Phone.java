package com.dockin.student;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/** A phone whose settings are kept in memory. */
class Phone extends Context {
    private final Map<String, Prefs> all = new ConcurrentHashMap<>();
    @Override public SharedPreferences getSharedPreferences(String n, int mode) { return all.computeIfAbsent(n, k -> new Prefs()); }

    @SuppressWarnings("unchecked")
    static final class Prefs implements SharedPreferences, SharedPreferences.Editor {
        private final Map<String, Object> m = new ConcurrentHashMap<>();
        private <T> T of(String k, T d) { Object v = m.get(k); return v == null ? d : (T) v; }
        public String getString(String k, String d) { return of(k, d); }
        public long getLong(String k, long d) { return of(k, d); }
        public int getInt(String k, int d) { return of(k, d); }
        public boolean getBoolean(String k, boolean d) { return of(k, d); }
        public Set<String> getStringSet(String k, Set<String> d) { return of(k, d); }
        public boolean contains(String k) { return m.containsKey(k); }
        public Editor edit() { return this; }
        private Editor set(String k, Object v) { if (v == null) m.remove(k); else m.put(k, v); return this; }
        public Editor putString(String k, String v) { return set(k, v); }
        public Editor putLong(String k, long v) { return set(k, v); }
        public Editor putInt(String k, int v) { return set(k, v); }
        public Editor putBoolean(String k, boolean v) { return set(k, v); }
        public Editor putStringSet(String k, Set<String> v) { return set(k, v); }
        public Editor remove(String k) { m.remove(k); return this; }
        public Editor clear() { m.clear(); return this; }
        public void apply() {}
        public boolean commit() { return true; }
    }
}
