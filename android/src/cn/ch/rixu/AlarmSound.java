package cn.ch.rixu;

import android.app.*;
import android.content.*;
import android.media.*;
import android.os.*;
import org.json.JSONObject;

/** One audio stream even if several reminders fall on the same minute. */
public final class AlarmSound extends Service {
    static final String STOP="cn.ch.rixu.STOP.", DEFER="cn.ch.rixu.DEFER.", AGAIN="cn.ch.rixu.AGAIN.";
    static final AudioAttributes ATTR=new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
    static final String FALLBACK="rixu.alarm.fallback.1";
    private final Handler timer=new Handler(Looper.getMainLooper());
    private MediaPlayer player;
    private Intent active;
    static int number(Intent i){return i.getStringExtra("key").hashCode()|1;}
    static PendingIntent action(Context c,Intent i,String action){
        Intent copy=new Intent(i).setClass(c,Scheduler.class).setAction(action+i.getStringExtra("key"));
        return PendingIntent.getBroadcast(c,0,copy,Scheduler.FLAGS);
    }
    static Notification build(Context c,Intent i,boolean playing,boolean fallback){
        String key=i.getStringExtra("key");
        Intent open=new Intent(c,Main.class).setAction("cn.ch.rixu.OPEN."+key).putExtra("target",i.getStringExtra("target"));
        Notification.Builder b=new Notification.Builder(c,fallback?FALLBACK:Scheduler.RING)
            .setSmallIcon(R.drawable.notice).setColor(0xff15634f)
            .setContentTitle(i.getStringExtra("title")).setContentText(i.getStringExtra("body"))
            .setContentIntent(PendingIntent.getActivity(c,0,open,Scheduler.FLAGS))
            .setAutoCancel(!playing).setVisibility(Notification.VISIBILITY_PRIVATE)
            .setCategory(Notification.CATEGORY_ALARM).setOnlyAlertOnce(!fallback);
        if(playing)b.addAction(new Notification.Action.Builder(null,"停止",action(c,i,STOP)).build())
                    .setDeleteIntent(action(c,i,STOP));
        b.addAction(new Notification.Action.Builder(null,"延后 5 分钟",action(c,i,DEFER)).build());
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
    static void receive(Context c,Intent i){
        String act=i.getAction();
        if(act.startsWith(AGAIN)){
            try{
                String key=i.getStringExtra("key");
                if(!"ring".equals(key)){
                    boolean valid=false;
                    for(Plan.Entry e:Plan.read(new JSONObject(Store.load(c)),System.currentTimeMillis()))
                        if(e.key.equals(key)&&"ring".equals(e.channel)){valid=true;break;}
                    if(!valid)return;
                }
                start(c,i);
            }catch(Exception ignored){}
            return;
        }
        if(act.startsWith(DEFER)){
            Scheduler.schedule(c,System.currentTimeMillis()+300000L,action(c,i,AGAIN),true);
        }
        if(instance!=null&&instance.active!=null&&number(i)==number(instance.active))instance.finish(false);
        c.getSystemService(NotificationManager.class).cancel(number(i));
    }
    private static AlarmSound instance;
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public int onStartCommand(Intent i,int flags,int startId){
        instance=this;
        if(active!=null)release(true);
        active=i;
        startForeground(number(i),build(this,i,true,false));
        audio(this,"响铃服务已启动");
        int seconds=30;
        try{seconds=new JSONObject(Store.load(this)).getJSONObject("reviewAlerts").optInt("seconds",30);}catch(Exception ignored){}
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
        timer.removeCallbacksAndMessages(null);
        if(player!=null){player.release();player=null;}
        if(active!=null){
            stopForeground(keep?STOP_FOREGROUND_DETACH:STOP_FOREGROUND_REMOVE);
            if(keep)getSystemService(NotificationManager.class).notify(number(active),build(this,active,false,false));
            active=null;
        }
    }
    private void finish(boolean keep){release(keep);stopSelf();}
    @Override public void onDestroy(){release(false);instance=null;super.onDestroy();}
}
