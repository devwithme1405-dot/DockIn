package org.json;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

public class JSONArray {
  final List<Object> l = new ArrayList<>();
  public JSONArray() {}
  public JSONArray(Collection<?> c) { l.addAll(c); }
  public JSONArray(String s) throws JSONException {
    Object v = new JSONObject.Reader(s).all();
    if (!(v instanceof JSONArray)) throw new JSONException("not a list");
    l.addAll(((JSONArray) v).l);
  }
  public JSONArray put(Object v) { l.add(v); return this; }
  public JSONArray put(long v) { l.add(v); return this; }
  public JSONArray put(int v) { l.add(v); return this; }
  public JSONArray put(boolean v) { l.add(v); return this; }
  public JSONArray put(int i, Object v) throws JSONException { while (l.size() <= i) l.add(JSONObject.NULL); l.set(i, v); return this; }
  public int length() { return l.size(); }
  public Object opt(int i) { return i >= 0 && i < l.size() ? l.get(i) : null; }
  public Object remove(int i) { return i < l.size() ? l.remove(i) : null; }
  public JSONObject optJSONObject(int i) { return opt(i) instanceof JSONObject ? (JSONObject) opt(i) : null; }
  public JSONArray optJSONArray(int i) { return opt(i) instanceof JSONArray ? (JSONArray) opt(i) : null; }
  public String optString(int i) { return optString(i, ""); }
  public String optString(int i, String d) { return opt(i) == null ? d : String.valueOf(opt(i)); }
  public int optInt(int i) { return opt(i) instanceof Number ? ((Number) opt(i)).intValue() : 0; }
  public JSONObject getJSONObject(int i) throws JSONException { if (optJSONObject(i) == null) throw new JSONException("no " + i); return optJSONObject(i); }
  public JSONArray getJSONArray(int i) throws JSONException { if (optJSONArray(i) == null) throw new JSONException("no " + i); return optJSONArray(i); }
  public String getString(int i) throws JSONException { if (opt(i) == null) throw new JSONException("no " + i); return String.valueOf(opt(i)); }
  public String toString() {
    StringBuilder b = new StringBuilder("[");
    for (Object v : l) b.append(b.length() > 1 ? "," : "").append(JSONObject.text(v));
    return b.append(']').toString();
  }
}
