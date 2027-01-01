package cn.ch.rixu;

import android.app.*;
import android.os.Build;
import android.content.*;
import java.util.*;
import org.json.JSONObject;

public final class Scheduler extends BroadcastReceiver {
    static final String CHANNEL="rixu.planner.v1";
    static final String RING="rixu.alarm.v2";
    static final String ALARM="cn.ch.rixu.FIRE";
    static final String FOREGROUND="cn.ch.rixu.FOREGROUND";
    static final int FLAGS=PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT;

    static void channel(Context c){
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL,"任务与复盘",NotificationManager.IMPORTANCE_DEFAULT));
        NotificationChannel ring=new NotificationChannel(RING,"铃声提醒",NotificationManager.IMPORTANCE_HIGH);
        ring.setSound(null,null);
        nm.createNotificationChannel(ring);
    }
    static boolean enabled(Context c) {
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        NotificationChannel ch=nm.getNotificationChannel(CHANNEL);
        return nm.areNotificationsEnabled() && ch!=null && ch.getImportance()!=NotificationManager.IMPORTANCE_NONE;
    }
    static boolean exact(Context c) {
        return Build.VERSION.SDK_INT<31||c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }
    static void show(Context c,String key,String title,String body,String target){
        show(c,key,title,body,target,false);
    }
    static void show(Context c,String key,String title,String body,String target,boolean ring){
        if(ring){
            alert(c,key,title,body,target,2,0);
            return;
        }
        Intent open=new Intent(c,Main.class).setAction("cn.ch.rixu.OPEN."+key).putExtra("target",target);
        PendingIntent pi=PendingIntent.getActivity(c,0,open,FLAGS);
        Notification notice=new Notification.Builder(c,CHANNEL)
            .setSmallIcon(R.drawable.notice).setColor(0xff15634f)
            .setContentTitle(title).setContentText(body).setContentIntent(pi)
            .setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE)
            .setCategory(Notification.CATEGORY_REMINDER).build();
        c.getSystemService(NotificationManager.class).notify(key,1,notice);
    }
    private static SharedPreferences rounds(Context c){
        return c.getSharedPreferences("ring-rounds",Context.MODE_PRIVATE);
    }
    static void alert(Context c,String key,String title,String body,String target,int limit,int round){
        rounds(c).edit().putString(key,new RingRound(round,0).encode()).commit();
        AlarmSound.start(c,new Intent().putExtra("key",key).putExtra("title",title)
            .putExtra("body",body).putExtra("target",target).putExtra("limit",limit).putExtra("round",round));
    }
    static boolean current(Context c,Intent i){
        String key=i.getStringExtra("key");
        if(key==null)return false;
        RingRound state=RingRound.read(rounds(c).getString(key,null));
        return state!=null && state.accepts(i.getIntExtra("round",0));
    }
    // Reuse the same system alarm slots for snoozes, including after a reboot.
    static synchronized void respond(Context c,Intent i,boolean defer){
        String key=i.getStringExtra("key");
        if(!current(c,i)){ReminderTrace.record(c,"忽略过期操作");return;}
        RingRound round=RingRound.read(rounds(c).getString(key,null));
        RingRound next=round.respond(defer,i.getIntExtra("limit",2),System.currentTimeMillis());
        rounds(c).edit().putString(key,next==null?null:next.encode()).commit();
        AlarmSound.dismiss(c,key);
        ReminderTrace.record(c,next==null?"本次已关闭":"顺延第 "+next.number+" 次 · "+ReminderTrace.time(next.next));
        if(next!=null)sync(c);
    }
    private static void reconcile(Context c,List<Plan.Entry> entries,long now,Set<Long> times,boolean enabled,
                                  SharedPreferences.Editor status,String action){
        Map<String,Plan.Entry> active=new HashMap<>();
        for(Plan.Entry e:entries)if("ring".equals(e.channel))active.put(e.key,e);
        for(Map.Entry<String,?> item:rounds(c).getAll().entrySet()){
            String key=item.getKey();
            RingRound round=RingRound.read(item.getValue() instanceof String?(String)item.getValue():null);
            if(round==null){
                ReminderTrace.record(c,"忽略无效轮次");
                continue;
            }
            Plan.Entry e=active.get(key);
            boolean test="ring".equals(key);
            if(!enabled || (!test && (e==null || round.next>0 && round.number>e.maxRepeats))){
                rounds(c).edit().remove(key).apply();
                AlarmSound.dismiss(c,key);
            }else if(round.next>now){
                times.add(round.next);
            }else if(round.next>0){
                ReminderTrace.record(c,"顺延到期 · 延迟 "+(now-round.next)/1000+" 秒");
                triggered(status,round.next,now,action);
                if(test)alert(c,key,"磨磨唧记 · 铃声测试","使用系统闹钟音量","",2,round.number);
                else alert(c,key,e.title,e.body,e.target,e.maxRepeats,round.number);
            }
        }
    }
    static final String BELL="cn.ch.rixu.BELL";
    static final String BACKUP="cn.ch.rixu.BACKUP";
    static final int SLOTS=4;
    static SharedPreferences state(Context c){return c.getSharedPreferences("alarm-state",Context.MODE_PRIVATE);}
    static boolean ringEnabled(Context c){
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        NotificationChannel ch=nm.getNotificationChannel(RING);
        return nm.areNotificationsEnabled() && ch!=null && ch.getImportance()!=NotificationManager.IMPORTANCE_NONE;
    }
    static String schedule(Context c,long at,PendingIntent pi,boolean ring){
        AlarmManager am=c.getSystemService(AlarmManager.class);
        if(at==Long.MAX_VALUE){am.cancel(pi);return "";}
        if(exact(c)){
            try{
                if(ring){
                    Intent open=new Intent(c,Main.class).setAction("cn.ch.rixu.SHOW_ALARMS");
                    PendingIntent show=PendingIntent.getActivity(c,10,open,FLAGS);
                    am.setAlarmClock(new AlarmManager.AlarmClockInfo(at,show),pi);
                    return "系统闹钟";
                }
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,pi);
                return "精确定时";
            }catch(SecurityException denied){ReminderTrace.record(c,"精确定时受限，使用普通定时");}
        }
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,pi);
        return "普通定时";
    }
    static synchronized void trial(Context c,boolean enabled){
        state(c).edit().putLong("trial",enabled?System.currentTimeMillis()+60000L:0L).commit();
        sync(c);
    }
    // Ring alarms must stay registered even if an earlier ordinary alarm is deferred.
    static synchronized void sync(Context c){sync(c,null);}
    static synchronized void sync(Context c,String action) {
        SharedPreferences state=state(c);
        boolean check=ReminderCheck.ACTION.equals(action);
        String source=check?"跨日复核":BELL.equals(action)?"响铃广播":BACKUP.equals(action)?"备用广播":
            ALARM.equals(action)?"普通广播":Intent.ACTION_BOOT_COMPLETED.equals(action)?"开机":
            FOREGROUND.equals(action)?"前台刷新":action==null?"本机刷新":"系统变更";
        try {
            // 刷新会覆盖上轮登记结果，先留下旧时间，便于定位隔夜后才补响的情况。
            long previous=state.getLong("next",0);
            ReminderTrace.record(c,source+(previous==0?" · 开始":" · 上次计划 "+ReminderTrace.time(previous)));
            channel(c);
            PendingIntent pi=PendingIntent.getBroadcast(c,7,new Intent(c,Scheduler.class).setAction(ALARM),FLAGS);
            TreeSet<Long> times=new TreeSet<>();
            String raw=Store.load(c);
            if(raw.isEmpty())raw="{\"tasks\":[]}";
            long now=System.currentTimeMillis(),next=Long.MAX_VALUE;
            boolean notifications=enabled(c),rings=ringEnabled(c);
            if(!rings)ReminderTrace.record(c,"响铃通知未开启");
            SharedPreferences seen=c.getSharedPreferences("recent-alerts",Context.MODE_PRIVATE);
            SharedPreferences.Editor edit=seen.edit(),status=state.edit().remove("error");
            for(Map.Entry<String,?> h:seen.getAll().entrySet()){
                if((long)h.getValue()<now-25*Plan.HOUR)edit.remove(h.getKey());
            }
            long trial=state.getLong("trial",0);
            if(trial>now&&rings)times.add(trial);
            else if(trial>0){
                status.remove("trial");
                if(rings&&trial>=now-300000){
                    show(c,"ring","磨磨唧记 · 定时测试","锁屏或后台响铃测试","",true);
                    triggered(status,trial,now,action);
                }
            }
            List<Plan.Entry> entries=Plan.read(new JSONObject(raw),now);
            reconcile(c,entries,now,times,rings,status,action);
            for(Plan.Entry e:entries) {
                boolean ring="ring".equals(e.channel),mail="email".equals(e.channel);
                if(seen.contains(e.key)||(!mail&&!(ring?rings:notifications)))continue;
                if(e.at>now){
                    if(ring)times.add(e.at);
                    else next=Math.min(next,e.at);
                }else{
                    if(mail){
                        if(!MailJob.queue(c,e.key))show(c,e.key,"邮件未排入队列",e.title,e.target);
                    }else{
                        if(ring){
                            ReminderTrace.record(c,"铃声到期 · 延迟 "+(now-e.at)/1000+" 秒");
                            alert(c,e.key,e.title,e.body,e.target,e.maxRepeats,0);
                            triggered(status,e.at,now,action);
                        }else show(c,e.key,e.title,e.body,e.target);
                    }
                    edit.putLong(e.key,now);
                }
            }
            // Persist deduplication before releasing the receiver to the system.
            edit.commit();
            status.commit();
            registerRings(c,times);
            ReminderCheck.update(c,times,now,check,Intent.ACTION_TIME_CHANGED.equals(action));
            schedule(c,next,pi,false);
        }catch(Exception e){
            state.edit().putBoolean("error",true).apply();
            ReminderTrace.record(c,"调度失败 · "+e.getClass().getSimpleName());
            android.util.Log.w("Rixu","Reminder refresh: "+e.getClass().getSimpleName());
        }
    }
    // Register distinct upcoming times, not task content. A late or stale wake-up
    // always re-reads the current plan, including cancellations and completed tasks.
    static void registerRings(Context c,SortedSet<Long> times){
        Iterator<Long> it=times.iterator();
        String mode="";
        boolean error=false;
        long first=times.isEmpty()?0:times.first();
        for(int i=0;i<SLOTS;i++){
            PendingIntent pi=PendingIntent.getBroadcast(c,8+i,new Intent(c,Scheduler.class).setAction(BELL),FLAGS);
            long at=it.hasNext()?it.next():Long.MAX_VALUE;
            try{
                String result=schedule(c,at,pi,true);
                if(i==0)mode=result;
            }catch(RuntimeException denied){error=true;}
        }
        // A second delivery path is armed only for the nearest alarm. A normal
        // delivery replaces/cancels it, so it does not cause periodic wakeups.
        PendingIntent backup=PendingIntent.getBroadcast(c,12,new Intent(c,Scheduler.class).setAction(BACKUP),FLAGS);
        try{
            if(first!=0&&exact(c)){
                schedule(c,first+60000L,backup,false);
                mode=mode.isEmpty()?"备用定时":mode+" + 备用";
            }else c.getSystemService(AlarmManager.class).cancel(backup);
        }catch(RuntimeException denied){error=true;}
        ReminderTrace.record(c,(error?"响铃登记异常":"响铃登记")+" · 计划 "+Math.min(times.size(),SLOTS)+" 个"+
            (first==0?"":" · "+mode+" · "+ReminderTrace.time(first)));
        state(c).edit().putBoolean("error",error).putLong("next",first).putString("mode",mode).apply();
    }
    static void triggered(SharedPreferences.Editor status,long due,long now,String action){
        boolean backup=BACKUP.equals(action);
        status.putLong("last",now).putLong("due",due).putBoolean("backup",backup)
            .putBoolean("fired",backup||ALARM.equals(action)||BELL.equals(action));
    }
    @Override public void onReceive(Context context,Intent intent) {
        String action=intent.getAction();
        if(action!=null&&(action.startsWith(AlarmSound.STOP)||action.startsWith(AlarmSound.DEFER)||action.startsWith(AlarmSound.AGAIN))){
            AlarmSound.receive(context,intent);return;
        }
        if(action!=null&&(action.equals(Intent.ACTION_BOOT_COMPLETED)||action.equals(Intent.ACTION_MY_PACKAGE_REPLACED)
                ||action.equals(Intent.ACTION_TIME_CHANGED)||action.equals(Intent.ACTION_TIMEZONE_CHANGED)))Widgets.refresh(context);
        PendingResult job=goAsync();
        Context app=context.getApplicationContext();
        new Thread(()->{try{sync(app,action);}finally{job.finish();}}).start();
    }
}
