package org.json;
import java.util.*;
/** Enough of Android's JSONObject to read a widget summary, with its habit of turning null into "null". */
public class JSONObject {
  public static final Object NULL = new Object() { public String toString() { return "null"; } };
  final LinkedHashMap<String, Object> m = new LinkedHashMap<>();
  public JSONObject() {}
  public JSONObject(String s) throws JSONException { m.putAll(((JSONObject) new Reader(s).value()).m); }
  public JSONObject put(String k, Object v) throws JSONException { m.put(k, v); return this; }
  public JSONObject put(String k, long v) throws JSONException { m.put(k, v); return this; }
  public JSONObject put(String k, int v) throws JSONException { m.put(k, v); return this; }
  public JSONObject put(String k, boolean v) throws JSONException { m.put(k, v); return this; }
  public JSONObject put(String k, double v) throws JSONException { m.put(k, v); return this; }
  public Object opt(String k) { return m.get(k); }
  public boolean has(String k) { return m.containsKey(k); }
  public boolean isNull(String k) { Object v = m.get(k); return v == null || v == NULL; }
  public Object remove(String k) { return m.remove(k); }
  public Iterator<String> keys() { return m.keySet().iterator(); }
  public int length() { return m.size(); }
  public String optString(String k) { return optString(k, ""); }
  public String optString(String k, String d) { Object v = m.get(k); return v == null ? d : v instanceof Double && (Double) v % 1 == 0 ? String.valueOf(((Double) v).longValue()) : String.valueOf(v); }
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
  public JSONObject getJSONObject(String k) throws JSONException { return optJSONObject(k); }
  public JSONArray getJSONArray(String k) throws JSONException { return optJSONArray(k); }
  public String getString(String k) throws JSONException { return optString(k); }
  public String toString() { return m.toString(); }

  static class Reader {
    final String s; int i;
    Reader(String s) { this.s = s; }
    char next() { while (Character.isWhitespace(s.charAt(i))) i++; return s.charAt(i); }
    Object value() throws JSONException {
      char c = next();
      if (c == '{') {
        JSONObject o = new JSONObject(); i++;
        while (next() != '}') { if (next() == ',') { i++; continue; } String k = text(); next(); i++; o.m.put(k, value()); }
        i++; return o;
      }
      if (c == '[') {
        JSONArray a = new JSONArray(); i++;
        while (next() != ']') { if (next() == ',') { i++; continue; } a.put(value()); }
        i++; return a;
      }
      if (c == '"') return text();
      int b = i;
      while (i < s.length() && ",]} \n".indexOf(s.charAt(i)) < 0) i++;
      String w = s.substring(b, i);
      return w.equals("null") ? NULL : w.equals("true") ? (Object) true : w.equals("false") ? (Object) false : (Object) Double.valueOf(w);
    }
    String text() {
      next(); i++;
      StringBuilder o = new StringBuilder();
      while (s.charAt(i) != '"') {
        char c = s.charAt(i++);
        if (c != '\\') { o.append(c); continue; }
        c = s.charAt(i++);
        if (c == 'u') { o.append((char) Integer.parseInt(s.substring(i, i + 4), 16)); i += 4; }
        else o.append(c == 'n' ? '\n' : c == 't' ? '\t' : c == 'r' ? '\r' : c);
      }
      i++; return o.toString();
    }
  }
}
