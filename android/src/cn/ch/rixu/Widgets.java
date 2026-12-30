package cn.ch.rixu;

import android.app.*;
import android.appwidget.*;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.widget.Toast;
import java.time.*;
import java.util.concurrent.*;
import org.json.JSONObject;

/** All providers share a serial worker, one snapshot and one next-boundary alarm. */
public class Widgets extends AppWidgetProvider {
    public static final class Today extends Widgets {}
    public static final class Check extends Widgets {}
    public static final class Week extends Widgets {}
    public static final class Quick extends Widgets {}
    public static final class Single extends Widgets {}
    public static final class Heat extends Widgets {}
    public static final class Money extends Widgets {}
    public static final class Moment extends Widgets {}
    public static final class Sleep extends Widgets {}
    public static final class Next extends Widgets {}
    static final Class<?>[] TYPES={Today.class,Check.class,Week.class,Quick.class,Single.class,Heat.class,Money.class,Moment.class,Sleep.class,Next.class};
    static final String[] TITLES={"今日待办","今日打卡","本周日程","快捷记录","单习惯打卡","习惯热力图","开销速览","重点倒计时","睡眠趋势","下一件事"};
    static final String ACTION="cn.ch.rixu.WIDGET";
    static final ExecutorService worker=Executors.newSingleThreadExecutor();

    static SharedPreferences prefs(Context c,int id){
        return c.getSharedPreferences("tile-"+id,Context.MODE_PRIVATE);
    }
    static WidgetModel snapshot(Context c)throws Exception{
        String raw=Store.load(c);
        return new WidgetModel(raw.isEmpty()?new JSONObject():new JSONObject(raw),LocalDateTime.now(Plan.ZONE));
    }
    static void refresh(Context c){
        Context app=c.getApplicationContext();
        worker.execute(()->render(app));
    }
    @Override public void onReceive(Context c,Intent i){
        if(AppWidgetManager.ACTION_APPWIDGET_DELETED.equals(i.getAction()))
            for(int id:i.getIntArrayExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS))c.deleteSharedPreferences("tile-"+id);
        PendingResult pending=goAsync();
        Context app=c.getApplicationContext();
        worker.execute(()->{
            try{
                if(ACTION.equals(i.getAction()))act(app,i);
                render(app);
            }catch(Exception e){notice(app,"桌面操作未保存，请打开磨磨唧记检查");}
            finally{pending.finish();}
        });
    }
    private static void notice(Context c,String text){
        new Handler(Looper.getMainLooper()).post(()->Toast.makeText(c,text,Toast.LENGTH_SHORT).show());
    }
    private static void act(Context c,Intent i)throws Exception{
        int id=i.getIntExtra("widget",-1);
        if(AppWidgetManager.getInstance(c).getAppWidgetInfo(id)==null)return;
        SharedPreferences p=prefs(c,id);
        String op=i.getStringExtra("op"),value=i.getStringExtra("value");
        switch(op){
            case "page": p.edit().putInt("page",Integer.parseInt(value)).apply();return;
            case "date":
                String today=LocalDate.now(Plan.ZONE).toString();
                p.edit().putString("date",today.equals(value)?null:value).putInt("page",0).apply();return;
            case "finish":case "add":case "undo":
                synchronized(Store.class){
                    WidgetModel model=snapshot(c);
                    String day=i.getStringExtra("date");
                    if(!model.apply(op,value,day)){
                        notice(c,model.today.toString().equals(day)?"状态已变化，未重复保存":"日期已切换，本次未保存，请重新点击");
                        return;
                    }
                    Store.save(c,model.doc.toString());
                }
                notice(c,op.equals("undo")?"已撤销":op.equals("finish")?"任务已完成":"打卡已保存");
                try{Scheduler.sync(c);}catch(Exception e){notice(c,"记录已保存，请打开应用检查提醒");}
                new Handler(Looper.getMainLooper()).post(()->{
                    Main main=Main.visible;
                    if(main!=null&&main.ready)main.js("window.syncWidgetChanges()");
                });
        }
    }
    private static void render(Context c){
        AppWidgetManager manager=AppWidgetManager.getInstance(c);
        WidgetModel model=null;
        long boundary=Long.MAX_VALUE;
        for(int k=0;k<TYPES.length;k++){
            for(int id:manager.getAppWidgetIds(new ComponentName(c,TYPES[k]))){
                try{
                    if(model==null){
                        synchronized(Store.class){model=snapshot(c);}
                        boundary=model.today.plusDays(1).atStartOfDay().toInstant(Plan.ZONE).toEpochMilli();
                    }
                    WidgetView view=new WidgetView(c,model,k,id);
                    manager.updateAppWidget(id,view.build());
                    boundary=Math.min(boundary,view.boundary);
                }catch(Exception error){android.util.Log.w("MoJi","Widget refresh failed: "+TITLES[k]);}
            }
        }
        AlarmManager alarms=c.getSystemService(AlarmManager.class);
        PendingIntent tick=PendingIntent.getBroadcast(c,0,new Intent(c,Today.class).setAction(ACTION+".TICK"),Scheduler.FLAGS);
        if(boundary==Long.MAX_VALUE){alarms.cancel(tick);return;}
        try{
            if(Build.VERSION.SDK_INT<31||alarms.canScheduleExactAlarms()){
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,boundary,tick);return;
            }
        }catch(SecurityException ignored){}
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,boundary,tick);
    }

    static PendingIntent link(Context c,Class<?> provider,int id,int view,String op,String value,String day){
        boolean launch=op.equals("open"),settings=op.equals("settings");
        Intent i=new Intent(c,launch?Main.class:settings?WidgetSettings.class:provider);
        i.setData(new Uri.Builder().scheme("moji").authority("tile").appendPath(""+id).appendPath(""+view)
            .appendPath(op).appendPath(value).appendPath(day).build());
        i.putExtra("widget",id);
        if(launch)i.putExtra("target",value);
        if(launch||settings)return PendingIntent.getActivity(c,0,i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),Scheduler.FLAGS);
        i.setAction(ACTION).putExtra("op",op).putExtra("value",value).putExtra("date",day);
        return PendingIntent.getBroadcast(c,0,i,Scheduler.FLAGS);
    }
}
