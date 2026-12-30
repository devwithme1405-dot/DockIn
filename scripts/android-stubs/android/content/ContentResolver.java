package android.content;
public class ContentResolver {
  public String getType(android.net.Uri u) { return null; }
  public android.database.Cursor query(android.net.Uri u, String[] p, String s, String[] a, String o) { return null; }
  public java.io.InputStream openInputStream(android.net.Uri u) throws java.io.FileNotFoundException { return null; }
  public java.io.OutputStream openOutputStream(android.net.Uri u) throws java.io.FileNotFoundException { return null; }
  public android.net.Uri insert(android.net.Uri u, ContentValues v) { return null; }
  public int delete(android.net.Uri u, String w, String[] a) { return 0; }
}
