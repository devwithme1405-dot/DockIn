package com.dockin.student;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * The smallest HTTP client that does the job: one request, the status and the
 * body back, nothing cached and nothing followed across sites.
 */
final class Net {

    private static final int TIMEOUT_MS = 20_000;
    /** No answer from Camu or the LMS is ever this big; anything larger is not what we asked for. */
    private static final int MAX_BODY = 4 * 1024 * 1024;

    private Net() {}

    static final class Res {
        final int code;
        final String body;
        final Map<String, List<String>> headers;

        Res(int code, String body, Map<String, List<String>> headers) {
            this.code = code;
            this.body = body;
            this.headers = headers == null ? Collections.<String, List<String>>emptyMap() : headers;
        }

        boolean ok() {
            return code >= 200 && code < 300;
        }

        boolean redirect() {
            return code >= 300 && code < 400;
        }

        /** Every value of one header, whatever case the server wrote its name in. */
        List<String> all(String name) {
            List<String> out = new ArrayList<>();
            for (Map.Entry<String, List<String>> h : headers.entrySet()) {
                if (h.getKey() != null && h.getKey().equalsIgnoreCase(name) && h.getValue() != null) {
                    out.addAll(h.getValue());
                }
            }
            return out;
        }

        String header(String name) {
            List<String> v = all(name);
            return v.isEmpty() ? null : v.get(0);
        }
    }

    static Res get(String url, Map<String, String> headers) throws IOException {
        return send("GET", url, null, null, headers);
    }

    static Res postJson(String url, String json, Map<String, String> headers) throws IOException {
        return send("POST", url, json, "application/json", headers);
    }

    static Res postForm(String url, Map<String, String> form, Map<String, String> headers) throws IOException {
        return postForm(url, form, headers, TIMEOUT_MS);
    }

    static Res postForm(String url, Map<String, String> form, Map<String, String> headers, int timeoutMs) throws IOException {
        StringBuilder b = new StringBuilder();
        for (Map.Entry<String, String> e : form.entrySet()) {
            if (b.length() > 0) b.append('&');
            b.append(URLEncoder.encode(e.getKey(), "UTF-8")).append('=')
                    .append(URLEncoder.encode(e.getValue() == null ? "" : e.getValue(), "UTF-8"));
        }
        return send("POST", url, b.toString(), "application/x-www-form-urlencoded", headers, timeoutMs);
    }

    /** A multipart/form-data POST: text fields plus one file. */
    static Res postMultipart(String url, Map<String, String> fields, String fileField, String fileName,
                             String mime, byte[] data) throws IOException {
        String boundary = "----dockin" + Long.toHexString(System.nanoTime());
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        for (Map.Entry<String, String> e : fields.entrySet()) {
            body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + e.getKey()
                    + "\"\r\n\r\n" + (e.getValue() == null ? "" : e.getValue()) + "\r\n").getBytes(StandardCharsets.UTF_8));
        }
        String safe = fileName.replace("\"", "");
        body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + fileField + "\"; filename=\""
                + safe + "\"\r\nContent-Type: " + mime + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        body.write(data);
        body.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        byte[] bytes = body.toByteArray();

        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        boolean done = false;
        try {
            c.setRequestMethod("POST");
            c.setConnectTimeout(TIMEOUT_MS);
            c.setReadTimeout(TIMEOUT_MS * 3);
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setDoOutput(true);
            c.setRequestProperty("Accept", "application/json, text/plain, */*");
            c.setRequestProperty("Content-Type", "multipart/form-data; boundary=" + boundary);
            c.setFixedLengthStreamingMode(bytes.length);
            try (OutputStream out = c.getOutputStream()) {
                out.write(bytes);
            }
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            Res r = new Res(code, in == null ? "" : read(in), c.getHeaderFields());
            done = true;
            return r;
        } finally {
            // Read to the end, the connection goes back in the pool: the next request to the
            // same server skips the whole handshake. Only a broken one is thrown away.
            if (!done) c.disconnect();
        }
    }

    private static Res send(String method, String url, String body, String type, Map<String, String> headers) throws IOException {
        return send(method, url, body, type, headers, TIMEOUT_MS);
    }

    private static Res send(String method, String url, String body, String type, Map<String, String> headers, int timeoutMs)
            throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        boolean done = false;
        try {
            c.setRequestMethod(method);
            c.setConnectTimeout(timeoutMs);
            c.setReadTimeout(timeoutMs);
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setRequestProperty("Accept", "application/json, text/plain, */*");
            if (headers != null) {
                for (Map.Entry<String, String> h : headers.entrySet()) {
                    if (h.getValue() != null) c.setRequestProperty(h.getKey(), h.getValue());
                }
            }
            if (body != null) {
                byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                c.setDoOutput(true);
                // Not streamed: when a pooled connection has gone stale, Android can send it again by itself.
                c.setRequestProperty("Content-Type", type + "; charset=utf-8");
                try (OutputStream out = c.getOutputStream()) {
                    out.write(bytes);
                }
            }
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            Res r = new Res(code, in == null ? "" : read(in), c.getHeaderFields());
            done = true;
            return r;
        } finally {
            // Read to the end, the connection goes back in the pool: the next request to the
            // same server skips the whole handshake. Only a broken one is thrown away.
            if (!done) c.disconnect();
        }
    }

    private static String read(InputStream in) throws IOException {
        try (InputStream src = in) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = src.read(buf)) != -1) {
                out.write(buf, 0, n);
                if (out.size() > MAX_BODY) throw new IOException("Answer too large");
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
