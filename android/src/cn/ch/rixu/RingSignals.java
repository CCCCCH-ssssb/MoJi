package cn.ch.rixu;

import android.content.*;
import android.database.ContentObserver;
import android.media.AudioManager;
import android.os.*;
import android.provider.Settings;

/** Best effort: an ordinary app cannot intercept global power/volume keys. */
final class RingSignals {
    private final Context context;
    private final java.util.function.Consumer<String> respond;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private ContentObserver observer;
    private BroadcastReceiver screen;
    private RingInput input;
    private boolean watchVolume;
    private PowerManager power;

    RingSignals(Context c,java.util.function.Consumer<String> action){context=c;respond=action;}
    private int[] levels(){
        AudioManager audio=context.getSystemService(AudioManager.class);
        return new int[]{audio.getStreamVolume(AudioManager.STREAM_ALARM),
            audio.getStreamVolume(AudioManager.STREAM_MUSIC),audio.getStreamVolume(AudioManager.STREAM_RING)};
    }
    // 有些系统调音量时不发送设置变更通知。仅播放期间检查音量，停止后移除回调。
    private final Runnable sample=new Runnable(){
        @Override public void run(){
            checkVolume();
            // 某些锁屏环境延迟投递广播，补查亮屏到息屏的变化。
            if(input!=null&&power!=null&&input.screenChanged(power.isInteractive()))respond.accept("息屏状态变化");
            if(input!=null&&(watchVolume||power!=null))handler.postDelayed(this,350);
        }
    };
    private void checkVolume(){
        if(input==null||!watchVolume)return;
        try{
            if(!input.volumeChanged(levels()))return;
        }catch(RuntimeException unavailable){
            watchVolume=false;
            ReminderTrace.record(context,"无法查询音量");
            return;
        }
        respond.accept("后台音量变化");
    }
    void start(boolean volume,boolean screenOff){
        int[] initial=null;
        if(volume)try{initial=levels();}
        catch(RuntimeException unavailable){ReminderTrace.record(context,"无法读取初始音量");}
        watchVolume=initial!=null;
        power=screenOff?context.getSystemService(PowerManager.class):null;
        input=new RingInput(initial,power!=null&&power.isInteractive());
        if(watchVolume||power!=null)handler.postDelayed(sample,350);
        if(screenOff){
            screen=new BroadcastReceiver(){
                @Override public void onReceive(Context c,Intent i){
                    if(screen!=this||input==null)return;
                    if(input.screenChanged(Intent.ACTION_SCREEN_ON.equals(i.getAction())))respond.accept("息屏广播");
                }
            };
            IntentFilter filter=new IntentFilter(Intent.ACTION_SCREEN_OFF);
            filter.addAction(Intent.ACTION_SCREEN_ON);
            try{context.registerReceiver(screen,filter);}
            catch(RuntimeException denied){screen=null;ReminderTrace.record(context,"息屏监听受限");}
        }
        if(watchVolume){
            observer=new ContentObserver(handler){
                @Override public void onChange(boolean own){
                    if(observer==this)checkVolume();
                }
            };
            try{context.getContentResolver().registerContentObserver(Settings.System.CONTENT_URI,true,observer);}
            catch(RuntimeException denied){observer=null;ReminderTrace.record(context,"仅轮询音量");}
        }
    }
    void stop(){
        handler.removeCallbacks(sample);
        input=null;power=null;watchVolume=false;
        if(screen!=null)try{context.unregisterReceiver(screen);}catch(RuntimeException ignored){}
        if(observer!=null)try{context.getContentResolver().unregisterContentObserver(observer);}catch(RuntimeException ignored){}
        screen=null;observer=null;
    }
}
