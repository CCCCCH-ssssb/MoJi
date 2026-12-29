package cn.ch.rixu;

import android.content.*;
import android.database.ContentObserver;
import android.media.AudioManager;
import android.os.*;
import android.provider.Settings;
import java.util.Arrays;

/** Best effort: an ordinary app cannot intercept global power/volume keys. */
final class RingSignals {
    private final Context context;
    private final Runnable respond;
    private ContentObserver observer;
    private BroadcastReceiver screen;
    private int[] last;

    RingSignals(Context c,Runnable action){context=c;respond=action;}
    private int[] levels(){
        AudioManager audio=context.getSystemService(AudioManager.class);
        return new int[]{audio.getStreamVolume(AudioManager.STREAM_ALARM),
            audio.getStreamVolume(AudioManager.STREAM_MUSIC),audio.getStreamVolume(AudioManager.STREAM_RING)};
    }
    void start(boolean volume,boolean screenOff){
        if(screenOff){
            screen=new BroadcastReceiver(){
                @Override public void onReceive(Context c,Intent i){
                    if(screen==this&&Intent.ACTION_SCREEN_OFF.equals(i.getAction()))respond.run();
                }
            };
            context.registerReceiver(screen,new IntentFilter(Intent.ACTION_SCREEN_OFF));
        }
        if(volume){
            last=levels();
            observer=new ContentObserver(new Handler(Looper.getMainLooper())){
                @Override public void onChange(boolean own){
                    if(observer==this&&!Arrays.equals(last,levels()))respond.run();
                }
            };
            context.getContentResolver().registerContentObserver(Settings.System.CONTENT_URI,true,observer);
        }
    }
    void stop(){
        if(screen!=null)try{context.unregisterReceiver(screen);}catch(RuntimeException ignored){}
        if(observer!=null)try{context.getContentResolver().unregisterContentObserver(observer);}catch(RuntimeException ignored){}
        screen=null;observer=null;
    }
}
