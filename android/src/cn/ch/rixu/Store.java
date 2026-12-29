package cn.ch.rixu;

import android.content.Context;
import android.util.AtomicFile;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.zip.*;
import org.json.JSONObject;

final class Store {
    static final int LIMIT = 32 * 1024 * 1024;
    static AtomicFile file(Context c) {
        return new AtomicFile(new File(c.getFilesDir(), "planner.json.gz"));
    }
    static String text(InputStream in) throws IOException {
        if (in == null) throw new IOException();
        try (InputStream src = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int size;
            while ((size = src.read(buf)) != -1) {
                if (size + out.size() > LIMIT) throw new IOException("too large");
                out.write(buf,0,size);
            }
            return out.toString("UTF-8");
        }
    }
    static synchronized String load(Context c) throws Exception {
        AtomicFile f = file(c);
        if (!f.getBaseFile().exists() && !new File(f.getBaseFile()+".bak").exists()) return "";
        try (FileInputStream in = f.openRead()) {
            BufferedInputStream buf=new BufferedInputStream(in);
            buf.mark(2);
            boolean legacy=buf.read()==31 && buf.read()==139;
            buf.reset();
            if (legacy) return text(new GZIPInputStream(buf));
            ByteArrayOutputStream binary=new ByteArrayOutputStream();
            byte[] chunk=new byte[16384];int size;
            while((size=buf.read(chunk))!=-1){
                if(binary.size()+size>LIMIT+65536)throw new IOException();
                binary.write(chunk,0,size);
            }
            return text(new GZIPInputStream(new ByteArrayInputStream(Vault.open("planner",binary.toByteArray()))));
        }
    }
    static long revision;
    static synchronized void save(Context c, String body) throws Exception {
        JSONObject next = new JSONObject(body);
        if (next.getInt("schemaVersion") != 2 || next.getJSONArray("tasks")==null) throw new IOException();
        byte[] raw=body.getBytes(StandardCharsets.UTF_8);
        if(raw.length > LIMIT) throw new IOException();
        ByteArrayOutputStream buf=new ByteArrayOutputStream();
        try(GZIPOutputStream gzip=new GZIPOutputStream(buf)){gzip.write(raw);}
        byte[] blob=Vault.seal("planner",buf.toByteArray());
        AtomicFile file=file(c);
        FileOutputStream out=file.startWrite();
        try {
            out.write(blob);
            out.getFD().sync();
            file.finishWrite(out);
            revision++;
        } catch (Exception e) {
            file.failWrite(out);
            throw e;
        }
    }
}
