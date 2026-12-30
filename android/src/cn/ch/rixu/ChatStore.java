package cn.ch.rixu;

import android.content.Context;
import android.util.AtomicFile;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.zip.*;
import org.json.JSONArray;

/** Text-only chat history. Kept out of planner exports and alarm scheduling. */
final class ChatStore {
    private static final int LIMIT=2*1024*1024;
    static AtomicFile file(Context c){
        return new AtomicFile(new File(c.getNoBackupFilesDir(),"conversations.v1"));
    }
    static String read(Context c)throws Exception{return read(file(c));}
    static synchronized String read(AtomicFile f)throws Exception{
        if(!f.getBaseFile().exists()&&!new File(f.getBaseFile()+".bak").exists())return "[]";
        byte[] sealed=f.readFully();
        try(GZIPInputStream in=new GZIPInputStream(new ByteArrayInputStream(Vault.open("chats",sealed)))){
            return Store.text(in);
        }
    }
    static void save(Context c,String value)throws Exception{save(file(c),value);}
    static synchronized void save(AtomicFile f,String value)throws Exception{
        byte[] raw=value.getBytes(StandardCharsets.UTF_8);
        if(raw.length>LIMIT)throw new IOException();
        if(new JSONArray(value).length()==0){
            f.delete();
            if(f.getBaseFile().exists()||new File(f.getBaseFile()+".bak").exists())throw new IOException();
            return;
        }
        ByteArrayOutputStream buf=new ByteArrayOutputStream();
        try(GZIPOutputStream gzip=new GZIPOutputStream(buf)){gzip.write(raw);}
        byte[] sealed=Vault.seal("chats",buf.toByteArray());
        FileOutputStream out=f.startWrite();
        try{out.write(sealed);f.finishWrite(out);}
        catch(IOException e){f.failWrite(out);throw e;}
    }
}
