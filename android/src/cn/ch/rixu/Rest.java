package cn.ch.rixu;

import android.app.AppOpsManager;
import android.app.usage.*;
import android.content.*;
import android.os.Build;
import org.json.JSONArray;

final class Rest {
    static int state(Context c){
        if(Build.VERSION.SDK_INT<28)return -1;
        if(!c.getSharedPreferences("rest",0).getBoolean("enabled",false))return 0;
        try{
            int op=c.getSystemService(AppOpsManager.class).checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,android.os.Process.myUid(),c.getPackageName());
            return op==AppOpsManager.MODE_ALLOWED?2:1;
        }catch(Exception e){return 1;}
    }
    static JSONArray scan(Context c) throws Exception {
        RestWindow window=new RestWindow();
        if(state(c)!=2)return window.results();
        long now=System.currentTimeMillis();
        UsageEvents stream=c.getSystemService(UsageStatsManager.class).queryEvents(now-96*Plan.HOUR,now);
        UsageEvents.Event event=new UsageEvents.Event();
        while(stream!=null&&stream.hasNextEvent()){
            stream.getNextEvent(event);
            switch(event.getEventType()){
                case UsageEvents.Event.SCREEN_NON_INTERACTIVE:window.event(event.getTimeStamp(),false);break;
                case UsageEvents.Event.KEYGUARD_HIDDEN:window.event(event.getTimeStamp(),true);break;
                case UsageEvents.Event.DEVICE_SHUTDOWN:
                case UsageEvents.Event.DEVICE_STARTUP:window.reset();break;
            }
        }
        return window.results();
    }
}
