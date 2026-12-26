package cn.ch.rixu;

import android.app.job.*;
import android.content.*;
import android.os.PersistableBundle;
import android.util.Base64;
import org.json.*;
import java.io.*;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.nio.charset.StandardCharsets;

public final class MailJob extends JobService {
    private static SharedPreferences prefs(Context c){return c.getSharedPreferences("delivery",0);}
    private static JSONObject load(Context c)throws Exception{
        String blob=prefs(c).getString("mail","");
        if(blob.isEmpty())return new JSONObject();
        return new JSONObject(new String(Vault.open("mail",Base64.decode(blob,Base64.NO_WRAP)),StandardCharsets.UTF_8));
    }
    static String config(Context c){
        try{
            JSONObject p=load(c);
            boolean ready=p.has("key");p.remove("key");
            return p.put("ready",ready).put("status",prefs(c).getString("last","")).toString();
        }catch(Exception e){return "{}";}
    }
    static boolean configure(Context c,String from,String to,String key,boolean clear){
        try{
            if(clear)return prefs(c).edit().clear().commit();
            if(key.isEmpty())key=load(c).optString("key");
            if(!key.matches("[a-zA-Z0-9_.-]{8,512}")||
              !android.util.Patterns.EMAIL_ADDRESS.matcher(from).matches()||
              !android.util.Patterns.EMAIL_ADDRESS.matcher(to).matches())return false;
            String json=new JSONObject().put("from",from).put("to",to).put("key",key).toString();
            byte[] encrypted=Vault.seal("mail",json.getBytes(StandardCharsets.UTF_8));
            return prefs(c).edit().putString("mail",Base64.encodeToString(encrypted,Base64.NO_WRAP)).remove("last").commit();
        }catch(Exception e){return false;}
    }
    static boolean queue(Context c,String key){
        try{
            JobScheduler jobs=c.getSystemService(JobScheduler.class);
            PersistableBundle extra=new PersistableBundle();extra.putString("ref",key);
            int id=key.hashCode()&0x7fffffff;
            while(jobs.getPendingJob(id)!=null&&!key.equals(jobs.getPendingJob(id).getExtras().getString("ref")))id++;
            JobInfo job=new JobInfo.Builder(id,new ComponentName(c,MailJob.class)).setExtras(extra)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build();
            return jobs.schedule(job)==JobScheduler.RESULT_SUCCESS;
        }catch(Exception e){return false;}
    }
    private static int send(Context c,String ref,String title,String text)throws Exception{
        JSONObject cfg=load(c);
        if(!cfg.has("key"))return 401;
        byte[] body=new JSONObject().put("from",cfg.getString("from")).put("to",new JSONArray().put(cfg.getString("to")))
            .put("subject","磨磨唧记 · "+title.replaceAll("[\\r\\n]"," ")).put("text",text).toString().getBytes(StandardCharsets.UTF_8);
        HttpsURLConnection h=(HttpsURLConnection)new URL("https://api.resend.com/emails").openConnection();
        try{
            h.setConnectTimeout(7000);h.setReadTimeout(8000);h.setInstanceFollowRedirects(false);
            h.setRequestMethod("POST");h.setDoOutput(true);
            h.setRequestProperty("Authorization","Bearer "+cfg.getString("key"));
            h.setRequestProperty("Content-Type","application/json");
            h.setRequestProperty("Idempotency-Key","rixu-"+ref);
            try(OutputStream stream=h.getOutputStream()){stream.write(body);}
            return h.getResponseCode();
        }finally{h.disconnect();}
    }
    static String test(Context c){
        try{
            int status=send(c,"test-"+System.currentTimeMillis(),"测试通知","邮件提醒已连通。");
            return status/100==2?"测试邮件已提交，请查收":"邮件服务返回 "+status+"，请检查发件地址和密钥";
        }catch(Exception e){return "邮件未发送，请检查网络和邮件设置";}
    }
    @Override public boolean onStartJob(JobParameters params){
        new Thread(()->{
            boolean retry=false;
            try{
                String key=params.getExtras().getString("ref");
                long now=System.currentTimeMillis();
                for(Plan.Entry e:Plan.read(new JSONObject(Store.load(this)),now)){
                    if(!e.key.equals(key)||!"email".equals(e.channel)||e.at>now)continue;
                    int code;
                    try{code=send(this,key,e.title,e.body);}catch(Exception ignored){code=0;}
                    boolean ok=code/100==2;
                    retry=(code==0||code>=500||code==429)&&now-e.at<30*60000L;
                    prefs(this).edit().putString("last",ok?"已提交":retry?"网络异常，等待重试":"发送失败："+code).apply();
                    if(!ok&&!retry&&Scheduler.enabled(this))Scheduler.show(this,key,"邮件发送失败 · "+e.title,e.body,e.target);
                    break;
                }
            }catch(Exception ignored){retry=true;}
            finally{jobFinished(params,retry);}
        }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters params){return true;}
}
