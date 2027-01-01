package cn.ch.rixu;

import android.appwidget.*;
import android.content.*;
import android.os.*;
import android.view.View;
import android.widget.RemoteViews;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.json.JSONObject;
import static cn.ch.rixu.R.id.*;

final class WidgetView {
    private final Context context;
    private final WidgetModel model;
    private final RemoteViews ui;
    private final SharedPreferences prefs;
    private final int kind,id,height,width,ink,muted,pine;
    private final String selected;
    private final boolean dark;
    long boundary=Long.MAX_VALUE;

    WidgetView(Context c,WidgetModel data,int type,int widget){
        context=c;model=data;kind=type;id=widget;
        prefs=Widgets.prefs(c,id);
        selected=prefs.getString("selected","");
        Bundle size=AppWidgetManager.getInstance(c).getAppWidgetOptions(id);
        // Legacy launcher bounds describe two orientations, not one tiny rectangle.
        boolean portrait=c.getResources().getConfiguration().orientation!=android.content.res.Configuration.ORIENTATION_LANDSCAPE;
        int minH=size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT,0);
        int maxH=size.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT,0);
        int w=size.getInt(portrait?AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH:AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH,0);
        int h=portrait?Math.max(minH,maxH):minH;
        width=w>0?w:270;
        height=h>0?h:180;
        int style=prefs.getInt("style",0);
        dark=style%2==1;
        ink=dark?0xfff4faf6:0xff19372e;
        muted=dark?0xffb2cfc4:0xff58746a;
        pine=dark?0xff87e2bd:0xff10634f;
        int[] skins={R.drawable.tile_mint,R.drawable.tile_night,R.drawable.tile_glass,R.drawable.tile_smoke};
        ui=new RemoteViews(c.getPackageName(),R.layout.widget);
        ui.setInt(card,"setBackgroundResource",skins[style]);
        text(heading,Widgets.TITLES[kind],pine);
        for(int v:new int[]{previous,forward,options,more})ui.setTextColor(v,muted);
        for(int v:new int[]{options,more})bind(ui,v,"settings","","","组件设置");
        // A launcher may reapply this layout to an existing hierarchy.
        for(int v:new int[]{previous,forward,foot,highlight,chart,direct,clock,subtitle,week,quick,timer})show(v,false);
        text(counter,"",muted);
        show(compact,false);
        show(header,true);
        ui.setChronometer(timer,0,null,false);
        ui.setChronometer(clock,0,null,false);
        ui.removeAllViews(items);
    }
    private void text(int view,String value,int color){
        ui.setTextViewText(view,value);ui.setTextColor(view,color);
    }
    private void show(int view,boolean on){ui.setViewVisibility(view,on?View.VISIBLE:View.GONE);}
    private void bind(RemoteViews root,int view,String op,String value,String day,String desc){
        root.setOnClickPendingIntent(view,Widgets.link(context,Widgets.TYPES[kind],id,view,op,value,day));
        root.setContentDescription(view,desc);
    }
    private void open(int view,String route){
        ui.setOnClickPendingIntent(view,Widgets.link(context,Widgets.TYPES[kind],id,view,"open","widget:"+route,""));
    }
    RemoteViews build()throws Exception{
        show(items,kind<=2);
        switch(kind){
            case 0:case 1:case 2:list();break;
            case 3:
                show(header,false);show(quick,true);
                int[] keys={shortcut0,shortcut1,shortcut2,shortcut3};
                String[] actions={"task","expense","note","ai"};
                String[] shortcuts={"＋ 任务","¥ 记账","✎ 笔记","✦ AI"};
                for(int i=0;i<4;i++){
                    open(keys[i],actions[i]);
                    text(keys[i],width>=300?shortcuts[i]:shortcuts[i].substring(2),pine);
                }
                break;
            case 4:case 5:habit();break;
            case 6:money();break;
            case 7:case 9:countdown();break;
            case 8:rest();break;
        }
        return ui;
    }
    private void arrows(String op,String back,String next){
        show(previous,true);show(forward,true);
        bind(ui,previous,op,back,"",op.equals("page")?"上一页":"上周");
        bind(ui,forward,op,next,"",op.equals("page")?"下一页":"下周");
    }
    private LocalDate week(){
        LocalDate day=LocalDate.parse(prefs.getString("date",model.today.toString()));
        show(week,true);
        int[] days={dow0,dow1,dow2,dow3,dow4,dow5,dow6};
        for(int i=0;i<7;i++){
            LocalDate date=day.plusDays(i+1-day.getDayOfWeek().getValue());
            String name=date.equals(model.today)?"今":String.valueOf(date.getDayOfMonth());
            text(days[i],date.equals(day)?"● "+name:name,date.equals(day)?pine:muted);
            bind(ui,days[i],"date",date.toString(),"",date.toString());
        }
        arrows("date",day.minusWeeks(1).toString(),day.plusWeeks(1).toString());
        text(counter," 今天 ",pine);
        bind(ui,counter,"date",model.today.toString(),"","回到今天");
        text(heading,day.getMonthValue()+"月"+day.getDayOfMonth()+"日 · 周"+"一二三四五六日".charAt(day.getDayOfWeek().getValue()-1),pine);
        return day;
    }
    private void list()throws Exception{
        LocalDate date=kind==2?week():model.today;
        String route=kind==2?"week_"+date:kind==0?"tasks":"habits";
        open(card,route);open(heading,route);
        List<JSONObject> rows=kind==1?model.todayHabits():model.agenda(date,kind==0&&prefs.getBoolean("late",true),
            kind==2||prefs.getBoolean("done",false));
        int count=WidgetModel.rowsPerPage(height,kind==2,rows.size());
        int pages=Math.max(1,(rows.size()+count-1)/count);
        String currentDay=model.today.toString();
        if(!currentDay.equals(prefs.getString("renderDay","")))
            prefs.edit().putString("renderDay",currentDay).putInt("page",0).apply();
        int page=Math.floorMod(prefs.getInt("page",0),pages);
        if(pages>1){
            String summary=(page+1)+" / "+pages;
            if(kind==2){
                show(foot,true);
                text(foot,"日程   "+(page+1)+" / "+pages+"     下一页  ›",pine);
                bind(ui,foot,"page",""+(page+1),"","下一页");
            }else{
                text(counter,summary,muted);
                arrows("page",""+(page-1),""+(page+1));
            }
        }else if(kind!=2)text(counter,rows.size()+" 项",muted);
        if(rows.isEmpty()){
            show(items,false);summary(kind==1?(model.habits.isEmpty()?"去添加习惯  ›":"今日暂无待打卡项"):kind==2?"当天暂无安排":"今天的清单已清空",route);
        }
        for(int index=page*count;index<Math.min(rows.size(),(page+1)*count);index++){
            JSONObject item=rows.get(index);
            String key=item.getString("id"),title=item.getString("title");
            RemoteViews r=new RemoteViews(context.getPackageName(),R.layout.widget_row);
            boolean done=item.optBoolean("done");
            String caption=item.optString("time");
            boolean late=false;
            if(kind==1){
                habitAction(r,mark,item);
                caption=amount(item);
            }else{
                String day=item.getString("date");
                late=!done&&day.compareTo(model.today.toString())<0;
                if(!date.toString().equals(day))caption=(late?"逾期 ":"")+day.substring(5).replace('-','.');
                if(!late&&item.optString("due").startsWith(date.toString()))
                    caption=item.optString("due").substring(11,16)+" 截止";
                if(kind==2&&caption.isEmpty())caption="全天";
                if(item.optBoolean("pinned"))title="◆  "+title;
                r.setTextViewText(mark,done?"✓":"○");
                if(!done)bind(r,mark,"finish",key,model.today.toString(),"完成 "+title);
                r.setTextColor(mark,pine);
            }
            r.setTextViewText(label,title);r.setTextColor(label,done?muted:ink);
            r.setTextViewText(detail,caption);r.setTextColor(detail,late?(dark?0xffffb38d:0xffb34d2c):muted);
            bind(r,row,"open",(kind==1?"habit:":"task:")+key,"",title+" "+caption);
            ui.addView(items,r);
        }
    }
    private String amount(JSONObject h){
        Double amount="count".equals(h.optString("source"))?model.countTotal(h):model.values(h).get(model.day(h));
        if(amount==null)return "待记录";
        if(h.optString("source").equals("clock")||h.optString("source").equals("sleep"))return String.format(Locale.ROOT,"%02d:%02d",amount.intValue()/60,amount.intValue()%60);
        if(h.optString("source").equals("check"))return "已打卡";
        return new java.text.DecimalFormat("0.##").format(amount)+h.optString("unit");
    }
    private void habitAction(RemoteViews root,int view,JSONObject h){
        String key=h.optString("id"),day=model.day(h);
        boolean check=h.optString("source").equals("check"),checked=check&&model.values(h).containsKey(day);
        boolean fast=WidgetModel.fast(h);
        root.setTextViewText(view,checked?"✓":fast?check?"○":"＋":"✎");
        root.setTextColor(view,pine);
        bind(root,view,fast?checked?"undo":"add":"open",fast?key:"widget:hit_"+key,day,
            (fast?checked?"撤销":check?"打卡":"加一":"记录")+h.optString("title"));
    }
    private void summary(String title,String route){
        show(highlight,true);text(headline,title,ink);open(card,route);
    }
    private void caption(String hint){show(foot,true);text(foot,hint,muted);}
    private void picture(android.graphics.Bitmap bitmap,String alt){
        show(chart,true);ui.setImageViewBitmap(chart,bitmap);ui.setContentDescription(chart,alt);
    }
    private void habit(){
        JSONObject h=WidgetModel.choose(model.habits,selected);
        if(h==null){summary("选择习惯  ›","habits");bind(ui,headline,"settings","","","选择习惯");return;}
        String key=h.optString("id"),title=h.optString("title");
        if(kind==4){
            text(heading,title,pine);
            summary(amount(h),"habit_"+key);show(direct,true);habitAction(ui,direct,h);
            double value=model.values(h).getOrDefault(model.day(h),0d);
            if("day".equals(h.optString("cycle")) &&"min".equals(h.optString("rule")))
                picture(WidgetChart.progress(value/Math.max(.01,h.optDouble("target",1)),pine,false),"今日进度");
            else caption("查看记录  ›");
        }else{
            text(heading,title+"  ·  打卡轨迹",pine);
            open(card,"habit_"+key);
            picture(WidgetChart.heat(model,h,width,height,dark),"最近打卡热力图");
        }
    }
    private static String yuan(long cents){return String.format(Locale.ROOT,"¥%,.2f",cents/100.0);}
    private void subtitleLine(String hint){
        show(subtitle,true);text(subtitle,hint,muted);
    }
    private void money(){
        text(heading,"今日支出",pine);
        summary(yuan(model.spending[6]),"expenses");
        subtitleLine("本月  "+yuan(model.month));
        if(!model.spent[6])text(headline,"暂无支出",ink);
        picture(WidgetChart.bars(model.spending,model.spent,pine,width,height),"近七天支出");
    }
    private void rest(){
        String latest="";
        long[] values=new long[7];
        for(String date:model.sleep.keySet())if(date.compareTo(model.today.toString())<=0)latest=date;
        for(int i=0;i<7;i++)values[i]=model.sleep.getOrDefault(model.today.minusDays(6-i).toString(),0);
        int minutes=model.sleep.getOrDefault(latest,0);
        boolean[] logged=new boolean[7];
        int sum=0,n=0;
        for(int i=0;i<7;i++)if(values[i]>0){logged[i]=true;sum+=values[i];n++;}
        if(!latest.isEmpty())text(counter,latest.substring(5).replace('-','.'),muted);
        subtitleLine(n==0?"近七天未记录":"近七天日均  "+sum/n/60+" 时 "+sum/n%60+" 分");
        summary(latest.isEmpty()?"暂无睡眠记录":minutes/60+" 小时 "+minutes%60+" 分","sleep");
        picture(WidgetChart.bars(values,logged,dark?0xffc0bbff:0xff837bb8,width,height),"近七天睡眠");
    }
    private void countdown(){
        boolean next=kind==9;
        JSONObject t=WidgetModel.choose(model.upcoming(!next),next?"":selected);
        if(next||t==null){
            show(header,false);show(compact,true);
            text(compactOptions,"⋯",muted);
            bind(ui,compactOptions,"settings","","","组件设置");
        }
        if(t==null){
            text(compactTitle,next||selected.isEmpty()?"暂无安排":"节点已结束",muted);
            text(daysLeft,"＋ 添加任务",pine);open(card,"task");
            picture(WidgetChart.progress(0,pine,true),"等待新安排");return;
        }
        LocalDateTime at=WidgetModel.event(t,!next);
        boundary=at.toInstant(Plan.ZONE).toEpochMilli();
        long remaining=Math.max(0,boundary-System.currentTimeMillis());
        long days=ChronoUnit.DAYS.between(model.today,at.toLocalDate());
        text(heading,t.optString("title"),pine);
        summary((days==0?"今天":at.getMonthValue()+"月"+at.getDayOfMonth()+"日")+" "+at.toLocalTime().toString().substring(0,5),"tasks");
        bind(ui,card,"open","task:"+t.optString("id"),"","查看 "+t.optString("title"));
        if(next){
            show(highlight,false);text(compactTitle,t.optString("title"),ink);
            text(daysLeft,"",pine);show(timer,false);
        }
        int display=next?timer:clock;
        if(days>0)text(next?daysLeft:counter,"还有 "+days+" 天",pine);
        else{
            show(display,true);ui.setTextColor(display,pine);
            ui.setChronometerCountDown(display,true);
            ui.setChronometer(display,SystemClock.elapsedRealtime()+remaining,null,true);
        }
        picture(WidgetChart.progress(1-remaining/(next?86400000d:30*86400000d),pine,true),next?"最后一天进度":"最后三十天进度");
    }
}
