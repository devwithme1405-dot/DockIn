package org.json;
import java.util.*;
public class JSONArray {
  private final ArrayList<Object> l = new ArrayList<>();
  public JSONArray() {}
  public JSONArray(String s) throws JSONException { l.addAll(((JSONArray) new JSONObject.Reader(s).value()).l); }
  public int length() { return l.size(); }
  public JSONArray put(Object v) { l.add(v); return this; }
  public JSONArray put(boolean v) { l.add(v); return this; }
  public JSONArray put(long v) { l.add(v); return this; }
  public Object remove(int i) { return i < l.size() ? l.remove(i) : null; }
  public Object opt(int i) { return i >= 0 && i < l.size() ? l.get(i) : null; }
  public JSONObject optJSONObject(int i) { Object v = opt(i); return v instanceof JSONObject ? (JSONObject) v : null; }
  public String optString(int i) { Object v = opt(i); return v == null ? "" : String.valueOf(v); }
  public JSONObject getJSONObject(int i) throws JSONException { return optJSONObject(i); }
  public String getString(int i) throws JSONException { return optString(i); }
  public String toString() { return l.toString(); }
}
