package cn.ch.rixu;

import java.time.*;
import java.util.*;
import org.json.*;

// Fixed civil time, including when a phone travels to another time zone.
final class Plan {
    static final ZoneOffset ZONE=ZoneOffset.ofHours(8);
    static final long HOUR=3600000L;
    // 北京时间跨日后、首个铃声前复核。零点附近没有安全窗口时保留原定时。
    static long nextCheck(SortedSet<Long> rings,long now){
        LocalDate today=Instant.ofEpochMilli(now).atOffset(ZONE).toLocalDate();
        for(long due:rings){
            LocalDate day=Instant.ofEpochMilli(due).atOffset(ZONE).toLocalDate();
            if(!day.isAfter(today))continue;
            long midnight=day.atStartOfDay().toInstant(ZONE).toEpochMilli();
            long check=Math.max(midnight,due-HOUR/2);
            if(due-check>=10*60000L)return check;
        }
        return 0;
    }
    static final class Entry {
        final long at;
        String channel="message";
        int maxRepeats=2;
        final String key,target,title,body;
        Entry(LocalDateTime time, String target, String title, String body) {
            this.at=time.toInstant(ZONE).toEpochMilli();
            this.key=target+":"+at;
            this.target=target;
            this.title=title;
            this.body=body;
        }
    }
    static List<Entry> read(JSONObject doc,long now) throws Exception {
        List<Entry> entries=new ArrayList<>();
        appendTasks(entries,doc.getJSONArray("tasks"),now);
        HabitPlan.append(entries,doc,now);
        JSONObject cfg=doc.optJSONObject("reviewAlerts");
        if(cfg==null)return entries;
        LocalTime time=LocalTime.parse(cfg.optString("time","20:30"));
        YearMonth current=YearMonth.from(Instant.ofEpochMilli(now).atOffset(ZONE));
        JSONObject notes=doc.getJSONObject("notes");
        for(int i=-1;i<=12;i++){
            YearMonth month=current.plusMonths(i);
            int n=month.getMonthValue();
            LocalDateTime at=month.atEndOfMonth().atTime(time);
            if(at.toInstant(ZONE).toEpochMilli()<now-24*HOUR)continue;
            if(cfg.optBoolean("month"))review(entries,notes,at,month.toString(),n+" 月复盘");
            if(cfg.optBoolean("quarter") && n%3==0)review(entries,notes,at,month.getYear()+"-Q"+(n/3),"第 "+(n/3)+" 季度复盘");
            if(cfg.optBoolean("year")&&n==12)review(entries,notes,at,String.valueOf(month.getYear()),month.getYear()+" 年度复盘");
        }
        for(Entry e:entries)if(e.target.startsWith("review:"))e.channel=cfg.optString("channel","message");
        return entries;
    }
    // 只调度仍在进行的任务树。父任务结束时保留子任务状态，重新打开后恢复调度。
    private static void appendTasks(List<Entry> entries,JSONArray tasks,long now) throws Exception {
        for(int i=0;i<tasks.length();i++) {
            JSONObject t=tasks.getJSONObject(i);
            String mode=t.optString("remind");
            if (t.optBoolean("done") || !t.optString("failedAt").isEmpty()) continue;
            JSONArray children=t.optJSONArray("subs");
            if(children!=null)appendTasks(entries,children,now);
            if(mode.isEmpty())continue;
            boolean start="start".equals(mode);
            String date=start?t.getString("date")+"T"+t.getString("time"):t.getString("due");
            LocalDateTime when=LocalDateTime.parse(date).minusMinutes(t.optInt("lead",0));
            Entry e=new Entry(when,"task:"+t.getString("id"),t.getString("title"),
                    (start?"开始 · ":"截止 · ")+date.replace('T',' '));
            e.channel=t.optString("channel","message");
            e.maxRepeats=Math.min(10,Math.max(0,t.optInt("maxRepeats",2)));
            if(e.at>=now-2*HOUR)entries.add(e);
        }
    }
    private static void review(List<Entry> out,JSONObject notes,LocalDateTime at,String key,String title){
        if(notes.optString(key).trim().isEmpty())
            out.add(new Entry(at,"review:"+key,title,"回顾任务和目标，写下这段时间的收获。"));
    }
}
