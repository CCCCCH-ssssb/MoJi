package cn.ch.rixu;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.SystemClock;
import java.time.Instant;
import java.time.format.DateTimeFormatter;

/** 仅在本机保留最近的提醒诊断。调用方只传固定阶段、时间和计数。 */
final class ReminderTrace {
    private static final int LIMIT=80;
    private static final DateTimeFormatter TIME=DateTimeFormatter.ofPattern("MM-dd HH:mm:ss").withZone(Plan.ZONE);

    private static SharedPreferences prefs(Context c){
        return c.getSharedPreferences("reminder-diagnostics",Context.MODE_PRIVATE);
    }
    // 需要保留首次漏响前的现场，默认记录，设置中可随时关闭或清除。
    static boolean enabled(Context c){return prefs(c).getBoolean("enabled",true);}
    static synchronized void enable(Context c,boolean enabled){
        prefs(c).edit().putBoolean("enabled",enabled).apply();
    }
    static synchronized void clear(Context c){prefs(c).edit().remove("events").apply();}
    static String read(Context c){return prefs(c).getString("events","");}
    // 导出时标注当前版本与开机时长，区分设备重启、应用更新和一般后台唤醒。
    static String report(Context c){
        String events=read(c);
        if(events.isEmpty())return "";
        try{
            String version=c.getPackageManager().getPackageInfo(c.getPackageName(),0).versionName;
            return "MoJi "+version+" · Android API "+Build.VERSION.SDK_INT+" · 开机 "+
                SystemClock.elapsedRealtime()/60000+" 分钟\n"+events;
        }catch(Exception ignored){return events;}
    }
    static String time(long at){return TIME.format(Instant.ofEpochMilli(at));}

    // 保持单行和固定上限，不写任务标识、业务内容、异常消息或原始 Intent。
    static synchronized void record(Context c,String event){
        try{
            if(!enabled(c))return;
            String previous=read(c);
            String line=time(System.currentTimeMillis())+"  "+event;
            String text=previous.isEmpty()?line:previous+"\n"+line;
            if(text.split("\n").length>LIMIT)text=text.substring(text.indexOf('\n')+1);
            prefs(c).edit().putString("events",text).apply();
        }catch(RuntimeException ignored){/* 记录异常不能影响响铃。 */}
    }
}
