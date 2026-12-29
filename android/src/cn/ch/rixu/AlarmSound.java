package cn.ch.rixu;

import android.app.*;
import android.content.*;
import android.media.*;
import android.os.*;
import org.json.JSONObject;
import android.view.KeyEvent;

/** One audio stream even if several reminders fall on the same minute. */
public final class AlarmSound extends Service {
    static final String STOP="cn.ch.rixu.STOP.", DEFER="cn.ch.rixu.DEFER.", AGAIN="cn.ch.rixu.AGAIN.";
    static final AudioAttributes ATTR=new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
    static final String FALLBACK="rixu.alarm.fallback.1";
    private final Handler timer=new Handler(Looper.getMainLooper());
    private MediaPlayer player;
    private Intent active;
    private final RingSignals signals=new RingSignals(this,()->{
        if(active!=null)Scheduler.respond(this,active,true);
    });
    static int number(Intent i){return i.getStringExtra("key").hashCode()|1;}
    static PendingIntent action(Context c,Intent i,String action){
        String occurrence=i.getStringExtra("key")+":"+i.getIntExtra("round",0);
        Intent copy=new Intent(i).setClass(c,Scheduler.class).setAction(action+occurrence);
        return PendingIntent.getBroadcast(c,0,copy,Scheduler.FLAGS);
    }
    static Notification build(Context c,Intent i,boolean playing,boolean fallback){
        PendingIntent controls=PendingIntent.getActivity(c,1,new Intent(c,RingPrompt.class)
            .setAction(RingActivity.intent(c,i).getAction()).putExtras(i),Scheduler.FLAGS);
        boolean more=canDefer(i);
        Notification.Builder b=new Notification.Builder(c,fallback?FALLBACK:Scheduler.RING)
            .setSmallIcon(R.drawable.notice).setColor(0xff15634f)
            .setContentTitle(i.getStringExtra("title"))
            .setContentText(more?"点此关闭或延后 5 分钟":"点此关闭 · 本次不再重复")
            .setContentIntent(controls)
            .setAutoCancel(false).setVisibility(Notification.VISIBILITY_PRIVATE)
            .setCategory(Notification.CATEGORY_ALARM).setOnlyAlertOnce(!fallback);
        if(playing&&fullScreenAllowed(c))b.setFullScreenIntent(PendingIntent.getActivity(c,0,RingActivity.intent(c,i),Scheduler.FLAGS),true);
        b.addAction(new Notification.Action.Builder(null,"关闭",action(c,i,STOP)).build())
            .setDeleteIntent(action(c,i,STOP));
        if(more)b.addAction(new Notification.Action.Builder(null,"延后 5 分钟",action(c,i,DEFER)).build());
        return b.build();
    }
    static void audio(Context c,String result){
        Scheduler.state(c).edit().putLong("audioAt",System.currentTimeMillis()).putString("audio",result).apply();
    }
    static void start(Context c,Intent i){
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        NotificationChannel ch=nm.getNotificationChannel(Scheduler.RING);
        if(!nm.areNotificationsEnabled()||ch==null||ch.getImportance()==0)return;
        audio(c,"已请求响铃服务");
        try{c.startForegroundService(i.setClass(c,AlarmSound.class));}
        catch(RuntimeException restricted){
            audio(c,"后台启动受限，转系统通知");
            // Some inexact alarms cannot start a service. Leave a system notification instead.
            NotificationChannel fallback=new NotificationChannel(FALLBACK,"受限时的响铃提醒",NotificationManager.IMPORTANCE_HIGH);
            fallback.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),ATTR);
            nm.createNotificationChannel(fallback);
            nm.notify(number(i),build(c,i,false,true));
        }
    }
    private static AlarmSound instance;
    static boolean fullScreenAllowed(Context c){
        return Build.VERSION.SDK_INT<34||c.getSystemService(NotificationManager.class).canUseFullScreenIntent();
    }
    static boolean canDefer(Intent i){
        return i.getIntExtra("round",0)<i.getIntExtra("limit",2);
    }
    static void receive(Context c,Intent i){
        if(i.getAction().startsWith(AGAIN)){
            // A pending v1.9.1 snooze arriving after an upgrade.
            try{
                for(Plan.Entry e:Plan.read(new JSONObject(Store.load(c)),System.currentTimeMillis())){
                    if(e.key.equals(i.getStringExtra("key"))&&"ring".equals(e.channel)){
                        Scheduler.alert(c,e.key,e.title,e.body,e.target,e.maxRepeats,1);
                        break;
                    }
                }
            }catch(Exception ignored){}
            return;
        }
        Scheduler.respond(c,i,i.getAction().startsWith(DEFER));
    }
    // The service, activity and hardware key handler all run on the main looper.
    static void dismiss(Context c,String key){
        Runnable stop=()->{
            if(instance!=null&&instance.active!=null&&key.equals(instance.active.getStringExtra("key")))
                instance.finish(false);
            c.getSystemService(NotificationManager.class).cancel(key.hashCode()|1);
            RingActivity.close(key);
            RingPrompt.close(key);
        };
        if(Looper.myLooper()==Looper.getMainLooper())stop.run();
        else new Handler(Looper.getMainLooper()).post(stop);
    }
    static boolean volume(KeyEvent event){
        int code=event.getKeyCode();
        return code==KeyEvent.KEYCODE_VOLUME_DOWN||code==KeyEvent.KEYCODE_VOLUME_UP;
    }
    static boolean handleKey(KeyEvent event){
        if(instance==null||instance.active==null||!volume(event))return false;
        if(event.getAction()==KeyEvent.ACTION_DOWN&&event.getRepeatCount()==0)
            Scheduler.respond(instance,instance.active,true);
        return true;
    }
    static void showActive(Main main){
        if(instance!=null&&instance.active!=null&&Scheduler.current(main,instance.active)){
            if(!RingPrompt.open())RingPrompt.show(main,instance.active);
        }
    }
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public int onStartCommand(Intent i,int flags,int startId){
        instance=this;
        if(!Scheduler.current(this,i)){
            if(active==null)stopSelf(startId);
            return START_NOT_STICKY;
        }
        if(active!=null){
            RingActivity.close(active.getStringExtra("key"));
            release(true);
        }
        active=i;
        startForeground(number(i),build(this,i,true,false));
        if(Main.visible!=null)showActive(Main.visible);
        audio(this,"响铃服务已启动");
        int seconds=30;
        try{
            JSONObject settings=new JSONObject(Store.load(this)).getJSONObject("reviewAlerts");
            seconds=settings.optInt("seconds",30);
            signals.start(settings.optBoolean("volumeKey",true),settings.optBoolean("screenOff"));
        }catch(Exception ignored){}
        timer.postDelayed(()->finish(true),Math.max(5,Math.min(180,seconds))*1000L);
        try{
            player=new MediaPlayer();
            player.setAudioAttributes(ATTR);
            player.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);
            player.setDataSource(this,RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM));
            player.setLooping(true);
            player.setOnPreparedListener(p->{
                if(player!=p)return;
                try{p.start();audio(this,"已开始播放");}
                catch(RuntimeException ex){playbackFailed();}
            });
            player.setOnErrorListener((p,w,e)->{if(p==player)playbackFailed();return true;});
            player.prepareAsync();
        }catch(Exception unavailable){playbackFailed();}
        return START_NOT_STICKY;
    }
    private void playbackFailed(){audio(this,"铃声播放失败");finish(true);}
    private void release(boolean keep){
        signals.stop();
        timer.removeCallbacksAndMessages(null);
        if(player!=null){player.release();player=null;}
        if(active!=null){
            stopForeground(keep?STOP_FOREGROUND_DETACH:STOP_FOREGROUND_REMOVE);
            if(keep)getSystemService(NotificationManager.class).notify(number(active),build(this,active,false,false));
            active=null;
        }
    }
    private void finish(boolean keep){
        if(active!=null)RingActivity.close(active.getStringExtra("key"));
        release(keep);
        stopSelf();
    }
    @Override public void onDestroy(){release(false);instance=null;super.onDestroy();}
}
