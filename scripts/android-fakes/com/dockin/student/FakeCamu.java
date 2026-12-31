package com.dockin.student;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLConnection;
import java.net.URLStreamHandler;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** MyCamu, pretended: every https request of this program ends here. It can be made to fail in every way MyCamu does. */
final class FakeCamu {
    /** What to answer: {status, body}. Throwing is a dead line. */
    interface Answer { Object[] to(String path, String body, String cookie) throws IOException; }

    static final List<String[]> asked = Collections.synchronizedList(new ArrayList<>());
    static volatile Answer answer;

    static long count(String path) {
        synchronized (asked) { return asked.stream().filter(a -> a[0].contains(path)).count(); }
    }
    static String last(String path) {
        synchronized (asked) {
            for (int i = asked.size() - 1; i >= 0; i--) if (asked.get(i)[0].contains(path)) return asked.get(i)[1];
        }
        return "";
    }

    static void install() {
        URL.setURLStreamHandlerFactory(scheme -> !scheme.equals("https") ? null : new URLStreamHandler() {
            @Override protected URLConnection openConnection(URL u) { return new Conn(u); }
        });
    }

    private static final class Conn extends HttpURLConnection {
        private final Map<String, String> sent = new HashMap<>();
        private final ByteArrayOutputStream body = new ByteArrayOutputStream();
        private Object[] got;
        Conn(URL u) { super(u); }
        @Override public void setRequestProperty(String k, String v) { sent.put(k.toLowerCase(), v); }
        @Override public OutputStream getOutputStream() { return body; }
        @Override public void connect() {}
        @Override public void disconnect() {}
        @Override public boolean usingProxy() { return false; }
        private Object[] go() throws IOException {
            if (got != null) return got;
            String b = new String(body.toByteArray(), StandardCharsets.UTF_8);
            asked.add(new String[] {url.getPath(), b});
            return got = answer.to(url.getPath(), b, sent.getOrDefault("cookie", ""));
        }
        @Override public int getResponseCode() throws IOException { return (Integer) go()[0]; }
        @Override public InputStream getInputStream() throws IOException { return new ByteArrayInputStream(((String) go()[1]).getBytes(StandardCharsets.UTF_8)); }
        @Override public InputStream getErrorStream() { return new ByteArrayInputStream(((String) got[1]).getBytes(StandardCharsets.UTF_8)); }
        @Override public Map<String, List<String>> getHeaderFields() {
            return got.length > 2 ? Collections.singletonMap("set-cookie", Collections.singletonList((String) got[2])) : new HashMap<>();
        }
    }
}
