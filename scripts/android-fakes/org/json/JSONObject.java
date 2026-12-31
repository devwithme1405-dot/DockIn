package org.json;

import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;

/** Android's JSONObject, as far as DockIn uses it, really reading and writing JSON (the stubs only compile). */
public class JSONObject {
  public static final Object NULL = new Object() { public String toString() { return "null"; } };
  final Map<String, Object> m = new LinkedHashMap<>();
  public JSONObject() {}
  public JSONObject(String s) throws JSONException {
    Object v = new Reader(s).all();
    if (!(v instanceof JSONObject)) throw new JSONException("not an object");
    m.putAll(((JSONObject) v).m);
  }
  public JSONObject put(String k, Object v) throws JSONException { if (v == null) m.remove(k); else m.put(k, v); return this; }
  public JSONObject put(String k, long v) throws JSONException { m.put(k, v); return this; }
  public JSONObject put(String k, int v) throws JSONException { m.put(k, v); return this; }
  public JSONObject put(String k, boolean v) throws JSONException { m.put(k, v); return this; }
  public JSONObject put(String k, double v) throws JSONException { m.put(k, v); return this; }
  public Object opt(String k) { return m.get(k); }
  public boolean has(String k) { return m.containsKey(k); }
  public boolean isNull(String k) { return m.get(k) == null || m.get(k) == NULL; }
  public Object remove(String k) { return m.remove(k); }
  public Iterator<String> keys() { return new java.util.ArrayList<>(m.keySet()).iterator(); }
  public int length() { return m.size(); }
  public String optString(String k) { return optString(k, ""); }
  public String optString(String k, String d) { Object v = m.get(k); return v == null ? d : String.valueOf(v); }
  public boolean optBoolean(String k) { return optBoolean(k, false); }
  public boolean optBoolean(String k, boolean d) { Object v = m.get(k); return v instanceof Boolean ? (Boolean) v : d; }
  public int optInt(String k) { return optInt(k, 0); }
  public int optInt(String k, int d) { Object v = m.get(k); return v instanceof Number ? ((Number) v).intValue() : d; }
  public long optLong(String k) { return optLong(k, 0); }
  public long optLong(String k, long d) { Object v = m.get(k); return v instanceof Number ? ((Number) v).longValue() : d; }
  public double optDouble(String k) { return optDouble(k, Double.NaN); }
  public double optDouble(String k, double d) { Object v = m.get(k); return v instanceof Number ? ((Number) v).doubleValue() : d; }
  public JSONArray optJSONArray(String k) { Object v = m.get(k); return v instanceof JSONArray ? (JSONArray) v : null; }
  public JSONObject optJSONObject(String k) { Object v = m.get(k); return v instanceof JSONObject ? (JSONObject) v : null; }
  private Object need(Object v, String k) throws JSONException { if (v == null) throw new JSONException("no " + k); return v; }
  public JSONObject getJSONObject(String k) throws JSONException { return (JSONObject) need(optJSONObject(k), k); }
  public JSONArray getJSONArray(String k) throws JSONException { return (JSONArray) need(optJSONArray(k), k); }
  public String getString(String k) throws JSONException { return String.valueOf(need(m.get(k), k)); }
  public String toString() {
    StringBuilder b = new StringBuilder("{");
    for (Map.Entry<String, Object> e : m.entrySet()) b.append(b.length() > 1 ? "," : "").append(text(e.getKey())).append(':').append(text(e.getValue()));
    return b.append('}').toString();
  }
  static String text(Object v) {
    if (!(v instanceof String)) return String.valueOf(v);
    StringBuilder b = new StringBuilder("\"");
    for (char c : ((String) v).toCharArray()) {
      if (c == '"' || c == '\\') b.append('\\').append(c);
      else if (c < 32) b.append(String.format("\\u%04x", (int) c));
      else b.append(c);
    }
    return b.append('"').toString();
  }

  static final class Reader {
    private final String s;
    private int i = 0;
    Reader(String s) { this.s = s; }
    Object all() throws JSONException { Object v = value(); space(); if (i < s.length()) throw new JSONException("more at " + i); return v; }
    private void space() { while (i < s.length() && Character.isWhitespace(s.charAt(i))) i++; }
    private char next() throws JSONException { space(); if (i >= s.length()) throw new JSONException("cut short"); return s.charAt(i); }
    private Object value() throws JSONException {
      char c = next();
      if (c == '{') {
        i++;
        JSONObject o = new JSONObject();
        if (next() == '}') { i++; return o; }
        while (true) {
          if (next() != '"') throw new JSONException("no name at " + i);
          String k = string();
          if (next() != ':') throw new JSONException("no : at " + i);
          i++;
          o.m.put(k, value());
          c = next();
          i++;
          if (c == '}') return o;
          if (c != ',') throw new JSONException("no , at " + i);
        }
      }
      if (c == '[') {
        i++;
        JSONArray a = new JSONArray();
        if (next() == ']') { i++; return a; }
        while (true) {
          a.l.add(value());
          c = next();
          i++;
          if (c == ']') return a;
          if (c != ',') throw new JSONException("no , at " + i);
        }
      }
      if (c == '"') return string();
      int from = i;
      while (i < s.length() && ",]}".indexOf(s.charAt(i)) < 0 && !Character.isWhitespace(s.charAt(i))) i++;
      String w = s.substring(from, i);
      if (w.equals("null")) return NULL;
      if (w.equals("true") || w.equals("false")) return Boolean.valueOf(w);
      try {
        if (w.matches("-?\\d+")) return Long.valueOf(w);
        return Double.valueOf(w);
      } catch (NumberFormatException e) {
        throw new JSONException("what is " + w);
      }
    }
    private String string() throws JSONException {
      StringBuilder b = new StringBuilder();
      for (i++; ; i++) {
        if (i >= s.length()) throw new JSONException("cut short");
        char c = s.charAt(i);
        if (c == '"') { i++; return b.toString(); }
        if (c != '\\') { b.append(c); continue; }
        c = s.charAt(++i);
        if (c == 'u') { b.append((char) Integer.parseInt(s.substring(i + 1, i + 5), 16)); i += 4; }
        else b.append(c == 'n' ? '\n' : c == 't' ? '\t' : c == 'r' ? '\r' : c);
      }
    }
  }
}
