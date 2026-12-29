package com.dockin.student;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Attendance of the semesters before this one.
 *
 * DockIn's own sync asks MyCamu about one semester: the one the student was in
 * when they signed in. MyCamu knows the others too, and this learns them while
 * the student has MyCamu's own attendance page open inside DockIn, in two ways:
 *
 * 1. Every semester MyCamu's page knows about carries its ids. With them, the
 *    request DockIn already makes is made once more for each earlier one.
 * 2. When the student picks an older semester on that page, the answer the page
 *    gets is kept.
 *
 * Read-only, only the signed-in student's own figures, and kept on the phone.
 */
final class CamuSems {

    private CamuSems() {}

    /** {items: [{sem, name, n, present, total, subjects}], known: how many earlier semesters MyCamu named} */
    private static final String KEY = "camu.sems";
    private static final Object LOCK = new Object();

    /**
     * Runs in MyCamu's page. Tells DockIn which semesters the page knows (any saved
     * or answered object with a semester id and a programme id), and hands over an
     * attendance answer when one arrives. It never sends or changes anything.
     */
    static final String WATCH =
            "(function(){if(window.__dockinSem)return;window.__dockinSem=1;var told={};"
                    + "function pick(o){return {InId:o.InId,PrID:o.PrID,CrID:o.CrID,DeptID:o.DeptID,SemID:o.SemID,AcYr:o.AcYr,"
                    + "CmProgID:o.CmProgID||o._id,StuID:o.StuID,isFE:!!o.isFE,name:String(o.SemName||o.SemNm||o.semName||'')};}"
                    + "function walk(o,d,out){if(!o||d>7||out.length>40)return;if(typeof o==='string'){if(d<4&&o.length>40&&o.indexOf('SemID')>=0&&(o[0]==='{'||o[0]==='[')){try{walk(JSON.parse(o),d+1,out);}catch(e){}}return;}"
                    + "if(typeof o!=='object')return;if(typeof o.SemID==='string'&&o.SemID&&(o.CmProgID||o._id)&&o.PrID)out.push(pick(o));"
                    + "for(var k in o){try{walk(o[k],d+1,out);}catch(e){}}}"
                    + "function tell(o){var out=[];walk(o,0,out);out=out.filter(function(x){if(told[x.SemID])return false;told[x.SemID]=1;return true;});"
                    + "if(out.length)DockInSems.known(JSON.stringify(out));}"
                    + "function saved(){try{for(var i=0;i<localStorage.length;i++){var v=localStorage.getItem(localStorage.key(i));if(v&&v.indexOf('SemID')>=0)tell(v);}}catch(e){}}"
                    + "var RE=/sem(?:ester)?[\\s\\-_:]*(\\d|viii|vii|vi|iv|v|iii|ii|i)\\b/i;"
                    // What the page says is chosen: a select, or the text of a chosen item.
                    + "function shown(){try{var s=[].slice.call(document.querySelectorAll('select')).map(function(x){return x.selectedIndex>=0?x.options[x.selectedIndex].text:'';});"
                    + "[].slice.call(document.querySelectorAll('[aria-selected=\"true\"],[class*=\"singleValue\"],[class*=\"selection-item\"],[class*=\"Select-select\"],[class*=\"active\"]')).forEach(function(x){var t=(x.textContent||'').trim();if(t.length<60)s.push(t);});"
                    + "for(var i=0;i<s.length;i++)if(RE.test(s[i]))return s[i];}catch(e){}return '';}"
                    + "function got(u,b,t){try{if(!t||typeof t!=='string'||t.length>2000000)return;if(t.indexOf('SemID')>=0)tell(t);"
                    + "if(t.indexOf('OvrAllCnt')<0)return;setTimeout(function(){DockInSems.answer(JSON.stringify({body:typeof b==='string'?b:'',shown:shown(),answer:t}));},350);}catch(e){}}"
                    + "var O=XMLHttpRequest.prototype.open,S=XMLHttpRequest.prototype.send;"
                    + "XMLHttpRequest.prototype.open=function(m,u){this.__su=u;return O.apply(this,arguments);};"
                    + "XMLHttpRequest.prototype.send=function(b){var x=this;x.addEventListener('load',function(){try{"
                    + "if(x.responseType===''||x.responseType==='text')got(x.__su,b,x.responseText);else if(x.responseType==='json')got(x.__su,b,JSON.stringify(x.response));}catch(e){}});return S.apply(this,arguments);};"
                    + "if(window.fetch){var F=window.fetch;window.fetch=function(i,o){var p=F.apply(this,arguments);p.then(function(r){r.clone().text().then(function(t){got('',o&&o.body,t);});}).catch(function(){});return p;};}"
                    + "saved();setTimeout(saved,2500);setTimeout(saved,7000);})()";

    /** Something new was learned: {found: how many are kept now}. */
    interface Heard {
        void found(int n);
    }

    /** What {@link #WATCH} calls. */
    static final class Bridge {
        private final Context app;
        /** The semester the student was asked to pick (0: none). */
        private final int want;
        private final Heard heard;

        Bridge(Context app, int want, Heard heard) {
            this.app = app;
            this.want = want;
            this.heard = heard;
        }

        @android.webkit.JavascriptInterface
        public void known(final String json) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    int n = fetch(app, json);
                    if (n > 0) heard.found(n);
                }
            }, "dockin-camu-sems").start();
        }

        @android.webkit.JavascriptInterface
        public void answer(String json) {
            try {
                if (learn(app, new JSONObject(json), want)) heard.found(count(app));
            } catch (JSONException ignored) {
                // Not an attendance answer after all.
            }
        }
    }

    /** Asks MyCamu for each earlier semester the page named. Returns how many are kept, or 0 when none is new. */
    private static int fetch(Context c, String json) {
        JSONObject now = Camu.ids(c);
        if (now == null) return 0;
        boolean any = false;
        try {
            JSONArray list = new JSONArray(json);
            for (int i = 0; i < list.length(); i++) {
                JSONObject id = list.optJSONObject(i);
                if (id == null || id.optString("SemID").isEmpty() || id.optString("SemID").equals(now.optString("SemID"))) continue;
                // Only this student's own.
                String stu = id.optString("StuID", "");
                if (!stu.isEmpty() && !stu.equals(now.optString("StuID"))) continue;
                for (String k : new String[] {"InId", "PrID", "CrID", "DeptID", "AcYr", "CmProgID", "StuID"})
                    if (id.optString(k, "").isEmpty()) id.put(k, now.optString(k));
                try {
                    JSONObject att = Camu.attendance(c, id);
                    if (att != null && keep(c, id.optString("SemID"), id.optString("name"), numberIn(id.optString("name")), att)) any = true;
                } catch (IOException | JSONException e) {
                    // This one can't be read this way; the page itself still can.
                }
            }
        } catch (Camu.Expired | JSONException e) {
            return 0;
        }
        return any ? count(c) : 0;
    }

    /** An attendance answer MyCamu's own page got. This semester's is not news. */
    private static boolean learn(Context c, JSONObject note, int want) throws JSONException {
        JSONObject att = find(new JSONObject(note.optString("answer")), 0);
        JSONObject now = Camu.ids(c);
        if (att == null || now == null) return false;
        JSONObject body = new JSONObject();
        try {
            body = new JSONObject(note.optString("body", "{}"));
        } catch (JSONException ignored) {
            // Sent some other way.
        }
        String sem = body.optString("SemID", "");
        int n = numberIn(note.optString("shown"));
        if (sem.isEmpty() ? n == 0 : sem.equals(now.optString("SemID"))) return false;
        return keep(c, sem.isEmpty() ? "n" + n : sem, note.optString("shown"), n > 0 ? n : want, att);
    }

    /** The object that holds the totals, wherever MyCamu wrapped it. */
    static JSONObject find(JSONObject o, int depth) {
        if (o == null || depth > 4) return null;
        if (o.has("OvrAllCnt")) return o;
        java.util.Iterator<String> k = o.keys();
        while (k != null && k.hasNext()) {
            JSONObject in = find(o.optJSONObject(k.next()), depth + 1);
            if (in != null) return in;
        }
        return null;
    }

    private static final Pattern NUMBER = Pattern.compile("(?i)sem(?:ester)?[\\s\\-_:]*(\\d|viii|vii|vi|iv|v|iii|ii|i)\\b|\\b(\\d)(?:st|nd|rd|th)\\s+sem");
    private static final String[] ROMAN = {"", "i", "ii", "iii", "iv", "v", "vi", "vii", "viii"};

    /** "Semester II" → 2, "SEM-1" → 1, "3rd Sem" → 3; 0 when it doesn't say. */
    static int numberIn(String name) {
        Matcher m = NUMBER.matcher(name == null ? "" : name);
        if (!m.find()) return 0;
        String s = (m.group(1) != null ? m.group(1) : m.group(2)).toLowerCase(java.util.Locale.ROOT);
        if (Character.isDigit(s.charAt(0))) return s.charAt(0) - '0';
        for (int i = 1; i < ROMAN.length; i++) if (ROMAN[i].equals(s)) return i;
        return 0;
    }

    private static boolean keep(Context c, String sem, String name, int n, JSONObject att) throws JSONException {
        int total = att.optInt("OvrAllCnt", 0);
        if (total <= 0) return false;
        JSONObject one = new JSONObject()
                .put("sem", sem)
                .put("name", name)
                .put("n", n)
                .put("present", att.optInt("OvrAllPCnt", 0))
                .put("total", total)
                .put("subjects", College.subjects(att));
        synchronized (LOCK) {
            JSONArray had = items(c), out = new JSONArray();
            for (int i = 0; i < had.length(); i++) {
                JSONObject x = had.optJSONObject(i);
                if (x != null && !sem.equals(x.optString("sem"))) out.put(x);
            }
            out.put(one);
            Camu.prefs(c).edit().putString(KEY, out.toString()).apply();
        }
        return true;
    }

    static JSONArray items(Context c) {
        try {
            return new JSONArray(Camu.prefs(c).getString(KEY, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    static int count(Context c) {
        return items(c).length();
    }

    static void forget(Context c) {
        Camu.prefs(c).edit().remove(KEY).apply();
    }
}
