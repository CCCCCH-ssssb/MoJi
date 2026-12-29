package cn.ch.rixu;

import android.content.*;
import android.util.Base64;
import android.net.Uri;
import android.graphics.*;
import android.media.ExifInterface;
import java.io.*;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.nio.charset.StandardCharsets;
import org.json.*;

final class Assistant {
    final SharedPreferences prefs;
    final Context context;
    Assistant(Context c){context=c;prefs=c.getSharedPreferences("providers",Context.MODE_PRIVATE);}
    String provider(){return prefs.getString("active","DeepSeek");}
    String model(String p){return prefs.getString("model"+p,p.equals("OpenAI")?"gpt-4.1-mini":"deepseek-flash");}
    String config(){
        JSONObject o=new JSONObject();
        try{
            o.put("active",provider());
            for(String p:new String[]{"DeepSeek","OpenAI"})o.put(p,new JSONObject()
                .put("model",model(p)).put("ready",prefs.contains("secret"+p)));
        }catch(Exception ignored){}
        return o.toString();
    }
    boolean setup(String p,String model,String token,boolean clear){
        if(!("OpenAI".equals(p)||"DeepSeek".equals(p))||!model.matches("[a-zA-Z0-9._:-]{1,100}"))return false;
        try{
            SharedPreferences.Editor ed=prefs.edit().putString("active",p).putString("model"+p,model);
            if(clear)ed.remove("secret"+p);
            else if(!token.isEmpty()){
                if(!token.matches("[!-~]{8,1024}"))return false;
                ed.putString("secret"+p,Base64.encodeToString(Vault.seal(p,token.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP));
            }
            return ed.commit();
        }catch(Exception e){return false;}
    }
    static class Failure extends Exception {Failure(String text){super(text);}}
    private volatile HttpsURLConnection active;
    void disconnect(){
        HttpsURLConnection conn=active;
        if(conn!=null)new Thread(conn::disconnect).start();
    }
    String ask(String expected,String system,String query,String photo,java.util.function.Consumer<String> send,Runnable planning) throws Exception {
        String p=provider();
        if(!p.equals(expected)||!prefs.contains("secret"+p))throw new Failure("请先在用户中心配置当前服务的 API Key");
        String token=new String(Vault.open(p,Base64.decode(prefs.getString("secret"+p,""),Base64.NO_WRAP)),StandardCharsets.UTF_8);
        boolean open=p.equals("OpenAI");
        String endpoint=open?"https://api.openai.com/v1/chat/completions":"https://api.deepseek.com/chat/completions";
        HttpsURLConnection conn=(HttpsURLConnection)new URL(endpoint).openConnection();
        active=conn;
        try{
            if(Thread.currentThread().isInterrupted())throw new InterruptedIOException();
            conn.setConnectTimeout(18000);conn.setReadTimeout(85000);conn.setInstanceFollowRedirects(false);
            conn.setRequestMethod("POST");conn.setDoOutput(true);conn.setUseCaches(false);
            conn.setRequestProperty("Authorization","Bearer "+token);
            conn.setRequestProperty("Content-Type","application/json; charset=utf-8");
            conn.setRequestProperty("Accept","text/event-stream");
            JSONObject request=new JSONObject().put("model",model(p)).put("stream",true)
                .put("response_format",new JSONObject().put("type","json_object"));
            if(open)request.put("store",false).put("max_completion_tokens",4096);
            else request.put("thinking",new JSONObject().put("type","disabled")).put("max_tokens",4096);
            JSONArray messages=new JSONArray().put(new JSONObject().put("role","system").put("content",system));
            JSONObject envelope=new JSONObject(query);
            JSONArray tools=envelope.optJSONArray("tools");
            if(tools!=null){
                envelope.remove("tools");
                request.remove("response_format");
                request.put("tools",tools).put("tool_choice","auto");
                query=envelope.toString();
            }
            JSONArray history=envelope.optJSONArray("history");
            if(history!=null){
                envelope.remove("history");
                if(history.length()>16||history.toString().length()>32000)throw new Failure("会话过长，请新建会话");
                for(int i=0;i<history.length();i++){
                    JSONObject turn=history.getJSONObject(i);
                    String role=turn.getString("role");
                    if(!role.equals(i%2==0?"user":"assistant"))throw new Failure("会话顺序有误");
                    messages.put(new JSONObject().put("role",role).put("content",turn.getString("content")));
                }
                query=envelope.toString();
            }
            Object content=query;
            if(!photo.isEmpty()){
                if(!photo.startsWith("data:image/jpeg;base64,")||photo.length()>4000000)throw new Failure("请重新选择一张较小的照片");
                content=new JSONArray().put(new JSONObject().put("type","text").put("text",query))
                    .put(new JSONObject().put("type","image_url").put("image_url",new JSONObject().put("url",photo)));
            }
            request.put("messages",messages.put(new JSONObject().put("role","user").put("content",content)));
            byte[] bytes=request.toString().getBytes(StandardCharsets.UTF_8);
            conn.setFixedLengthStreamingMode(bytes.length);
            try(OutputStream out=conn.getOutputStream()){out.write(bytes);}
            int code=conn.getResponseCode();
            if(code!=200)throw ChatStream.httpError(code,conn.getErrorStream());
            return ChatStream.read(conn.getInputStream(),send,tools!=null,planning);
        }finally{active=null;conn.disconnect();}
    }
    String photo(Uri uri)throws Exception{
        ContentResolver cr=context.getContentResolver();
        BitmapFactory.Options opt=new BitmapFactory.Options();opt.inJustDecodeBounds=true;
        try(InputStream in=cr.openInputStream(uri)){BitmapFactory.decodeStream(in,null,opt);}
        if(opt.outWidth<1||opt.outHeight<1)throw new IOException();
        opt.inSampleSize=1;while(Math.max(opt.outWidth,opt.outHeight)/opt.inSampleSize>1920)opt.inSampleSize*=2;
        opt.inJustDecodeBounds=false;
        Bitmap src;
        try(InputStream in=cr.openInputStream(uri)){src=BitmapFactory.decodeStream(in,null,opt);}
        if(src==null)throw new IOException();
        int o=1;
        try(InputStream in=cr.openInputStream(uri)){o=new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION,1);}catch(Exception ignored){}
        Matrix matrix=new Matrix();float scale=Math.min(1f,1280f/Math.max(src.getWidth(),src.getHeight()));
        matrix.postScale(scale,scale);matrix.postRotate(o==6?90:o==3?180:o==8?270:0);
        Bitmap result=Bitmap.createBitmap(src,0,0,src.getWidth(),src.getHeight(),matrix,true);
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        result.compress(Bitmap.CompressFormat.JPEG,82,bytes);result.recycle();if(src!=result)src.recycle();
        return "data:image/jpeg;base64,"+Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP);
    }
}
