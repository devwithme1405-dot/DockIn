package com.getcapacitor;
public class PluginCall {
  public Integer getInt(String k) { return null; }
  public Integer getInt(String k, Integer d) { return d; }
  public void resolve(JSObject data) {}
  public void resolve() {}
  public void reject(String msg) {}
  public void reject(String msg, String code) {}
  public JSArray getArray(String name) { return null; }
  public String getString(String name) { return null; }
  public Boolean getBoolean(String name, Boolean def) { return def; }
  public JSObject getData() { return null; }
  public String getString(String name, String def) { return def; }
  public Long getLong(String name) { return null; }
  public Long getLong(String name, Long d) { return d; }
}
