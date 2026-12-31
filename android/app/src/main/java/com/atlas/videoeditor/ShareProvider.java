package com.atlas.videoeditor;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.provider.OpenableColumns;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.webkit.MimeTypeMap;

import java.io.File;
import java.io.FileNotFoundException;

/** Cache dir-er file onno app-ke (Gemini/ChatGPT/Claude) porar jonno
 *  content URI diye dey — FileProvider-er moto, androidx charai. */
public class ShareProvider extends ContentProvider {
    @Override public boolean onCreate() { return true; }

    private File fileFor(Uri uri) {
        String name = uri.getLastPathSegment();
        if (name == null) return null;
        name = new File(name).getName(); // path traversal bondho
        File f = new File(new File(getContext().getCacheDir(), "shared"), name);
        if (f.exists()) return f;
        // Update APK app-er external Downloads-e thake — installer-ke
        // ekhan thekei content URI diye porano hoy.
        File ext = getContext().getExternalFilesDir(
                android.os.Environment.DIRECTORY_DOWNLOADS);
        if (ext != null) {
            File apk = new File(ext, name);
            if (apk.exists()) return apk;
        }
        return f;
    }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode)
            throws FileNotFoundException {
        File f = fileFor(uri);
        if (f == null || !f.exists()) throw new FileNotFoundException(uri.toString());
        int m = mode != null && mode.contains("w")
                ? ParcelFileDescriptor.MODE_WRITE_ONLY | ParcelFileDescriptor.MODE_CREATE
                        | ParcelFileDescriptor.MODE_TRUNCATE
                : ParcelFileDescriptor.MODE_READ_ONLY;
        return ParcelFileDescriptor.open(f, m);
    }

    @Override public String getType(Uri uri) {
        String name = uri.getLastPathSegment();
        if (name != null) {
            int dot = name.lastIndexOf('.');
            if (dot > 0) {
                if (name.toLowerCase().endsWith(".wav")) return "audio/wav";
                if (name.toLowerCase().endsWith(".txt")) return "text/plain";
                if (name.toLowerCase().endsWith(".apk"))
                    return "application/vnd.android.package-archive";
                String mime = MimeTypeMap.getSingleton()
                        .getMimeTypeFromExtension(name.substring(dot + 1).toLowerCase());
                if (mime != null) return mime;
            }
        }
        return "application/octet-stream";
    }

    @Override public Cursor query(Uri uri, String[] projection, String sel,
                                  String[] args, String order) {
        // Gemini/ChatGPT file-er naam+size query kore — null dile
        // attachment fele dite pare, tai proper cursor.
        File f = fileFor(uri);
        MatrixCursor c = new MatrixCursor(new String[]{
                OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE, "mime_type"});
        if (f != null && f.exists()) {
            c.addRow(new Object[]{f.getName(), f.length(), getType(uri)});
        }
        return c;
    }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
