package cn.ch.rixu;

import android.app.*;

import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import org.json.JSONObject;

public final class Main extends Activity {
    static final int EXPORT=11, IMPORT=12, ASK=13;
    static final String ROOT="https://appassets.androidplatform.net/";
    final ExecutorService worker=Executors.newSingleThreadExecutor();
    WebView web;
    Assistant assistant;
    NoteGate notes;
    private final BroadcastReceiver screenLock=new BroadcastReceiver(){
        @Override public void onReceive(Context c,Intent i){if(Intent.ACTION_SCREEN_OFF.equals(i.getAction()))notes.screenOff();}
    };
    private Future<?> aiCall;
    private String callId;
    final ExecutorService network=Executors.newSingleThreadExecutor();
    volatile boolean legacy=false;
    static final int PHOTO=17;
    String captureId="";
    void reply(String id,String type,String value){
        js("window.agentReply("+JSONObject.quote(id)+","+JSONObject.quote(type)+","+JSONObject.quote(value)+")");
    }
    String exportText;
    boolean ready=false;
    String target="";
    private long loadedRevision;
    private boolean ringHome;
    void message(String text){runOnUiThread(()->Toast.makeText(this,text,Toast.LENGTH_LONG).show());}
    void js(String code){runOnUiThread(()->{if(web!=null)web.evaluateJavascript(code,null);});}
    void consume(Intent i){
        if("cn.ch.rixu.SHOW_ALARMS".equals(i.getAction()))target="alarms";
        String key=i.getStringExtra("target");
        if(key!=null && key.matches("(task|review|habit|widget):[A-Za-z0-9_-]{1,96}"))target=key;
        i.removeExtra("target");
        openTarget();
    }
    void showHome(){
        if(ready)js("window.ringHome()");else ringHome=true;
    }
    void openTarget(){
        if(RingPrompt.take(this))target="";
        if(ready&&ringHome){js("window.ringHome()");ringHome=false;}
        if(ready&&!target.isEmpty()){
            js("window.openAlert("+JSONObject.quote(target)+")");target="";
        }
    }
    @Override protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);consume(i);}
    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::onBackPressed);
        notes=new NoteGate(this);
        registerReceiver(screenLock,new IntentFilter(Intent.ACTION_SCREEN_OFF));
        assistant=new Assistant(getApplicationContext());
        Scheduler.channel(this);
        consume(getIntent());
        FrameLayout frame=new FrameLayout(this);
        frame.setBackgroundColor(Color.rgb(245,247,245));
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.WHITE);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((v,in)->{
                android.graphics.Insets a=in.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(a.left,a.top,a.right,a.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        web=new WebView(this);
        frame.addView(web,new FrameLayout.LayoutParams(-1,-1));
        setContentView(frame);
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setDomStorageEnabled(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(),"Rixu");
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                String url=r.getUrl().toString();
                if(url.startsWith(ROOT)){
                    String name=url.substring(ROOT.length());
                    if(name.matches("[a-zA-Z0-9_-]+\\.(html|js|css|svg|png|webmanifest)")){
                        String mime=name.endsWith(".js")?"text/javascript":name.endsWith(".css")?"text/css":
                            name.endsWith(".svg")?"image/svg+xml":name.endsWith(".png")?"image/png":
                            name.endsWith(".webmanifest")?"application/manifest+json":"text/html";
                        try{return new WebResourceResponse(mime,"UTF-8",getAssets().open(name));}
                        catch(IOException ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",null);
            }
            @Override public void onPageFinished(WebView v,String url){ready=true;openTarget();}
        });
        web.loadUrl(ROOT+"index.html");
    }
    void refresh(){
        worker.execute(()->{Scheduler.sync(getApplicationContext(),Scheduler.FOREGROUND);if(ready)js("window.updatePermission && updatePermission()");});
    }
    @Override protected void onStop(){
        super.onStop();notes.background();
    }
    static volatile Main visible;
    @Override public boolean dispatchKeyEvent(KeyEvent event){
        return AlarmSound.handleKey(event)||super.dispatchKeyEvent(event);
    }
    @Override protected void onPause(){
        if(visible==this)visible=null;
        super.onPause();
    }
    @Override protected void onResume(){
        super.onResume();refresh();
        visible=this;
        AlarmSound.showActive(this);
        if(ready)js("window.appResumed && appResumed()");
    }
    @Override public void onBackPressed(){
        if(web==null){super.onBackPressed();return;}
        web.evaluateJavascript("window.handleBack && handleBack()",r->{if(!"true".equals(r))moveTaskToBack(true);});
    }
    @Override protected void onDestroy(){
        RingPrompt.destroy(this);
        unregisterReceiver(screenLock);notes.lock();
        assistant.disconnect();network.shutdownNow();worker.shutdown();
        if(web!=null){web.removeJavascriptInterface("Rixu");web.destroy();web=null;}
        super.onDestroy();
    }
    void launch(Intent intent,int code){
        try{startActivityForResult(intent,code);}
        catch(ActivityNotFoundException|SecurityException e){
            exportText=null;message("系统未提供此入口，请在手机设置中操作");
            js("window.guideReturned && guideReturned()");
        }
    }
    public final class Bridge {
        @JavascriptInterface public String read(){
            try{String raw;
                synchronized(Store.class){raw=Store.load(Main.this);loadedRevision=Store.revision;}
                legacy=!raw.isEmpty()&&new JSONObject(raw).optInt("schemaVersion")<2;
                return raw;}catch(Exception e){return "!read_error";}
        }
        @JavascriptInterface public String savePrivate(String ref,String text){return notes.save(ref,text);}
        @JavascriptInterface public String readPrivate(String ref){return notes.read(ref);}
        @JavascriptInterface public void editedPrivate(String ref,String text){notes.edited(ref,text);}
        @JavascriptInterface public void secureNote(boolean on){if(!on)notes.lock();runOnUiThread(()->notes.secure(on));}
        @JavascriptInterface public void noteAuth(String id,String ref,String content,boolean write){
            runOnUiThread(()->notes.start(id,ref,content,write));
        }
        @JavascriptInterface public int restState(){return Rest.state(Main.this);}
        @JavascriptInterface public void restEnable(boolean on){
            getSharedPreferences("rest",0).edit().putBoolean("enabled",on).apply();
            if(on&&restState()==1)runOnUiThread(()->{
                Intent access=new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS,Uri.parse("package:"+getPackageName()));
                if(Build.VERSION.SDK_INT<30||access.resolveActivity(getPackageManager())==null)access.setData(null);
                launch(access,42);
            });
        }
        @JavascriptInterface public void scanRest(){
            worker.execute(()->{
                try{js("window.sleepResult && sleepResult("+Rest.scan(Main.this)+")");}
                catch(Exception ignored){message("暂时无法读取息屏记录，可手动填写");}
            });
        }
        @JavascriptInterface public String mailSettings(){return MailJob.config(Main.this);}
        @JavascriptInterface public boolean setMail(String from,String to,String key,boolean remove){
            return MailJob.configure(Main.this,from,to,key,remove);
        }
        @JavascriptInterface public void mailTest(){
            network.execute(()->message(MailJob.test(Main.this)));
        }
        @JavascriptInterface public void ringTest(){
            if(!Scheduler.ringEnabled(Main.this)){permission();return;}
            Scheduler.show(Main.this,"ring","磨磨唧记 · 铃声测试","使用系统闹钟音量","",true);
        }
        @JavascriptInterface public boolean legacy(){return legacy;}
        @JavascriptInterface public String readChats(){
            try{return ChatStore.read(Main.this);}catch(Exception e){return "!read_error";}
        }
        @JavascriptInterface public boolean saveChats(String value){
            try{ChatStore.save(Main.this,value);return true;}catch(Exception e){return false;}
        }
        private android.util.AtomicFile traceFile(){
            return new android.util.AtomicFile(new java.io.File(getNoBackupFilesDir(),"agent.trace"));
        }
        @JavascriptInterface public boolean traceEnabled(){
            return getSharedPreferences("debug",0).getBoolean("trace",false);
        }
        @JavascriptInterface public void enableTrace(boolean enabled){
            getSharedPreferences("debug",0).edit().putBoolean("trace",enabled).apply();
        }
        @JavascriptInterface public String readTrace(){
            try{return ChatStore.read(traceFile());}catch(Exception e){return "[]";}
        }
        @JavascriptInterface public void writeTrace(String raw){
            try{
                if(raw.getBytes("UTF-8").length<=1048576&&new org.json.JSONArray(raw).length()<=20)
                    ChatStore.save(traceFile(),raw);
            }catch(Exception ignored){}
        }
        @JavascriptInterface public void copyTrace(String text){
            runOnUiThread(()->{
                android.content.ClipboardManager cb=(android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE);
                cb.setPrimaryClip(android.content.ClipData.newPlainText("Agent",text));
            });
        }
        @JavascriptInterface public long chatSize(){return ChatStore.file(Main.this).getBaseFile().length();}
        @JavascriptInterface public String aiSettings(){return assistant.config();}
        @JavascriptInterface public boolean setAI(String provider,String model,String key,boolean forget){
            return assistant.setup(provider,model,key,forget);
        }
        @JavascriptInterface public synchronized void stopAI(String id){
            if(id.equals(callId)&&aiCall!=null&&!aiCall.isDone()){
                assistant.disconnect();
                aiCall.cancel(true);
            }
        }
        @JavascriptInterface public synchronized void askAI(String id,String provider,String instructions,String text,String image){
            callId=id;
            aiCall=network.submit(()->{
                try{reply(id,"answer",assistant.ask(provider,instructions,text,image,part->reply(id,"delta",part),()->reply(id,"planning","")));}
                catch(Assistant.Failure|ChatStream.Failure e){reply(id,"error",e.getMessage());}
                catch(java.net.SocketTimeoutException e){reply(id,"error","等待超时｜网络或模型响应较慢，请稍后重试。");}
                catch(org.json.JSONException e){reply(id,"error","回复格式异常｜服务商返回的内容无法解析，请检查模型设置。");}
                catch(Exception e){reply(id,"error","无法连接 "+provider+"｜请检查网络连接，稍后重试。");}
            });
        }
        @JavascriptInterface public void pickPhoto(String id){
            runOnUiThread(()->{
                captureId=id;
                launch(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"),PHOTO);
            });
        }
        @JavascriptInterface public boolean widgetChanged(){
            synchronized(Store.class){return loadedRevision!=Store.revision;}
        }
        @JavascriptInterface public boolean write(String value){
            try{
                synchronized(Store.class){
                    if(loadedRevision!=Store.revision)return false;
                    Store.save(Main.this,value);
                    loadedRevision=Store.revision;
                }
                legacy=false;
                Widgets.refresh(Main.this);
                Scheduler.sync(getApplicationContext());
                return true;
            }catch(Exception e){return false;}
        }
        @JavascriptInterface public long size(){return Store.file(Main.this).getBaseFile().length();}
        @JavascriptInterface public boolean enabled(){return Scheduler.enabled(Main.this);}
        @JavascriptInterface public String alarmState(){
            SharedPreferences st=Scheduler.state(Main.this);
            JSONObject o=new JSONObject();
            try{
                o.put("fullScreen",AlarmSound.fullScreenAllowed(Main.this))
                 .put("enabled",Scheduler.ringEnabled(Main.this)).put("next",st.getLong("next",0))
                 .put("mode",st.getString("mode","")).put("trial",st.getLong("trial",0))
                 .put("due",st.getLong("due",0)).put("backup",st.getBoolean("backup",false))
                 .put("audioAt",st.getLong("audioAt",0)).put("audio",st.getString("audio",""))
                 .put("last",st.getLong("last",0)).put("fired",st.getBoolean("fired",false))
                 .put("error",st.getBoolean("error",false))
                 .put("restricted",Build.VERSION.SDK_INT>=28&&getSystemService(ActivityManager.class).isBackgroundRestricted())
                 .put("volume",getSystemService(android.media.AudioManager.class).getStreamVolume(android.media.AudioManager.STREAM_ALARM));
            }catch(Exception ignored){}
            return o.toString();
        }
        @JavascriptInterface public void trial(boolean enable){Scheduler.trial(getApplicationContext(),enable);}
        // 只提供本机诊断的读取、开关和清除，前端不能向日志写任意文本。
        @JavascriptInterface public boolean reminderTraceEnabled(){return ReminderTrace.enabled(Main.this);}
        @JavascriptInterface public void enableReminderTrace(boolean enabled){ReminderTrace.enable(Main.this,enabled);}
        @JavascriptInterface public String readReminderTrace(){return ReminderTrace.report(Main.this);}
        @JavascriptInterface public void clearReminderTrace(){ReminderTrace.clear(Main.this);}
        @JavascriptInterface public void fullScreenSettings(){
            if(Build.VERSION.SDK_INT>=34)runOnUiThread(()->launch(new Intent(
                Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,Uri.parse("package:"+getPackageName())),15));
        }
        @JavascriptInterface public void appSettings(){
            runOnUiThread(()->launch(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())),15));
        }
        @JavascriptInterface public boolean exact(){return Scheduler.exact(Main.this);}
        @JavascriptInterface public void permission(){
            runOnUiThread(()->{
                if(Build.VERSION.SDK_INT>=33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=PackageManager.PERMISSION_GRANTED
                    && !getPreferences(MODE_PRIVATE).getBoolean("asked",false)){
                    getPreferences(MODE_PRIVATE).edit().putBoolean("asked",true).apply();
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},ASK);
                }else launch(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()),14);
            });
        }
        @JavascriptInterface public void exactSettings(){
            if(Build.VERSION.SDK_INT>=31)runOnUiThread(()->launch(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())),15));
        }
        @JavascriptInterface public void test(){
            if(!enabled()){permission();return;}
            Scheduler.show(Main.this,"test","磨磨唧记 · 测试通知","通知已开启。你的任务和复盘提醒会显示在这里。","");
        }
        @JavascriptInterface public void saveAs(String name,String value){
            if(!name.matches("[a-zA-Z0-9_-]+\\.(json|csv)"))return;
            runOnUiThread(()->{
                exportText=value;
                launch(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                  .setType(name.endsWith(".csv")?"text/csv":"application/json").putExtra(Intent.EXTRA_TITLE,name),EXPORT);
            });
        }
        @JavascriptInterface public void chooseBackup(){
            runOnUiThread(()->launch(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),IMPORT));
        }
    }
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] results){
        super.onRequestPermissionsResult(code,names,results);refresh();
        js("window.appResumed && appResumed();window.guideReturned && guideReturned()");
    }
    @Override protected void onActivityResult(int code,int status,Intent result){
        super.onActivityResult(code,status,result);
        if(code==14||code==15||code==42){
            if(web!=null)web.postDelayed(()->js("window.guideReturned && guideReturned()"),250);
            return;
        }
        if(code==NoteGate.REQUEST){notes.finish(status==RESULT_OK,"已取消系统验证");return;}
        if(code==PHOTO){
            if(status!=RESULT_OK||result==null)return;
            final String id=captureId;
            {
                Uri photo=result.getData();
                if(photo==null||!"content".equals(photo.getScheme())){reply(id,"error","请选择本机图片");return;}
                worker.execute(()->{
                    try{reply(id,"image",assistant.photo(photo));}
                    catch(Exception e){reply(id,"error","照片读取失败，请换一张图片");}
                });
            }
            return;
        }
        String value=exportText;exportText=null;
        if(status!=RESULT_OK||result==null||result.getData()==null)return;
        Uri uri=result.getData();
        if(!"content".equals(uri.getScheme()))return;
        worker.execute(()->{
            try{
                if(code==EXPORT){
                    if(value==null)throw new IOException();
                    try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                        out.write(value.getBytes(StandardCharsets.UTF_8));
                    }
                    message("导出成功");
                }else if(code==IMPORT){
                    String raw=Store.text(getContentResolver().openInputStream(uri));
                    js("window.importBackup("+JSONObject.quote(raw)+")");
                }
            }catch(Exception e){message("读写文件失败，请检查可用空间和文件格式");}
        });
    }
}
