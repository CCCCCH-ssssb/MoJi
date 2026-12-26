package cn.ch.rixu;

import android.app.KeyguardManager;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.*;
import android.util.Base64;
import android.view.WindowManager;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

final class NoteGate {
    static final int REQUEST=61;
    private final Main activity;
    private volatile java.util.Map<String,String> session;
    private volatile boolean unlocked;
    private String pending,request;
    private CancellationSignal signal;
    NoteGate(Main main){activity=main;}
    void secure(boolean on){
        if(on)activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }
    void start(String id,String ref,String content,boolean save){
        if(pending!=null||activity.isFinishing()||activity.isDestroyed())return;
        if(!id.matches("[a-zA-Z0-9_-]{1,80}")||!ref.matches("[a-zA-Z0-9_-]{1,80}"))return;
        if(save||!"__list__".equals(ref))return;
        lock();pending=content;request=id;
        secure(true);
        KeyguardManager km=activity.getSystemService(KeyguardManager.class);
        if(!km.isDeviceSecure()){finish(false,"请先在手机设置中启用锁屏密码");return;}
        try{
            if(Build.VERSION.SDK_INT>=30)prompt();
            else activity.startActivityForResult(km.createConfirmDeviceCredentialIntent("磨磨唧记 · 私密笔记","请验证锁屏密码"),REQUEST);
        }catch(Exception e){finish(false,"无法调起系统验证，请检查锁屏设置");}
    }
    @android.annotation.TargetApi(30)
    private void prompt(){
        final String current=request;
        signal=new CancellationSignal();
        BiometricPrompt prompt=new BiometricPrompt.Builder(activity)
            .setTitle("解锁私密笔记本")
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG|BiometricManager.Authenticators.DEVICE_CREDENTIAL).build();
        prompt.authenticate(signal,activity.getMainExecutor(),new BiometricPrompt.AuthenticationCallback(){
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){
                if(current.equals(request))finish(true,"");
            }
            @Override public void onAuthenticationError(int error,CharSequence msg){
                if(current.equals(request))finish(false,"未通过系统验证");
            }
        });
    }
    void finish(boolean ok,String error){
        if(pending==null)return;
        String result="";
        if(ok)try{
                java.util.Map<String,String> cache=new java.util.concurrent.ConcurrentHashMap<>();
                org.json.JSONArray list=new org.json.JSONArray(pending);
                JSONObject titles=new JSONObject();
                for(int i=0;i<list.length();i++){
                    JSONObject row=list.getJSONObject(i);
                    String ref=row.getString("id");
                    try{
                        byte[] ciphertext=Base64.decode(row.getString("blob"),Base64.NO_WRAP);
                        boolean v2=ciphertext[0]==2;
                        if(v2)ciphertext[0]=1;
                        byte[] bytes=Vault.open((v2?"v2:":"note:")+ref,ciphertext);
                        cache.put(ref,new String(bytes,StandardCharsets.UTF_8));
                        titles.put(ref,new JSONObject(new String(bytes,StandardCharsets.UTF_8)).getString("title"));
                    }catch(Exception invalid){titles.put(ref,"无法解密");}
                }
                result=titles.toString();
                session=cache;unlocked=true;
        }catch(Exception e){ok=false;error="无法读写私密笔记，请检查是否为原设备、原安装及原锁屏凭据";}
        String id=request;clear();
        activity.js("window.noteResult("+JSONObject.quote(id)+","+ok+","+JSONObject.quote(ok?result:error)+")");
    }
    synchronized String save(String ref,String text){
        try{
            if(!ref.matches("[A-Za-z0-9_-]{1,80}")||!activity.getSystemService(KeyguardManager.class).isDeviceSecure())return "";
            byte[] sealed=Vault.seal("v2:"+ref,text.getBytes(StandardCharsets.UTF_8));
            sealed[0]=2;
            return Base64.encodeToString(sealed,Base64.NO_WRAP);
        }catch(Exception e){return "";}
    }
    synchronized String read(String ref){return unlocked&&session!=null?session.get(ref):null;}
    synchronized void edited(String ref,String text){if(unlocked&&session!=null)session.put(ref,text);}
    synchronized void lock(){unlocked=false;if(session!=null)session.clear();session=null;}
    void screenOff(){
        if(pending!=null){CancellationSignal old=signal;finish(false,"已锁屏");if(old!=null)old.cancel();}
        background();
    }
    void background(){
        lock();
        // The system PIN screen itself can stop our activity. Keep its one-shot request alive.
        if(pending!=null)return;
        CancellationSignal cancel=signal;clear();if(cancel!=null)cancel.cancel();
        activity.js("window.lockNotes && window.lockNotes()");
    }
    private void clear(){pending=null;request=null;signal=null;}
}
