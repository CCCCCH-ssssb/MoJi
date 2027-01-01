package cn.ch.rixu;

import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.json.*;

/** No launcher dependencies: a single local snapshot, in the planner's time zone. */
final class WidgetModel {
    final JSONObject doc;
    final LocalDateTime now;
    final LocalDate today;
    final List<JSONObject> tasks=new ArrayList<>(), habits=new ArrayList<>();
    final Map<String,Map<String,Double>> history=new HashMap<>();
    final Map<String,Integer> sleep=new TreeMap<>();
    final boolean[] spent=new boolean[7];
    final long[] spending=new long[7];
    long month;

    WidgetModel(JSONObject data,LocalDateTime at)throws Exception{
        doc=data;now=at;today=at.toLocalDate();
        for(JSONObject t:rows("tasks"))if(t.optString("failedAt").isEmpty())tasks.add(t);
        tasks.sort(Comparator.comparing(t->t.optString("date")+t.optString("time")));
        for(JSONObject h:rows("habits"))if(HabitPlan.active(h,day(h)))habits.add(h);
        Map<String,JSONObject> byId=new HashMap<>();
        for(JSONObject h:habits)byId.put(h.getString("id"),h);
        for(JSONObject log:rows("logs")){
            String date=log.getString("date");
            Map<String,Double> values=history.computeIfAbsent(log.getString("habit"),k->new HashMap<>());
            JSONObject h=byId.get(log.getString("habit"));
            if(h==null||!HabitPlan.active(h,date))continue;
            if("value".equals(h.optString("source"))||"clock".equals(h.optString("source")))
                values.put(date,log.getDouble("value"));
            else values.merge(date,log.getDouble("value"),Double::sum);
        }
        for(JSONObject r:rows("sleep"))sleep.put(r.getString("date"),r.getInt("minutes"));
        for(JSONObject h:habits){
            String kind=h.optString("source");
            if(Arrays.asList("count","clock","value","check").contains(kind))continue;
            Map<String,Double> entries=history.computeIfAbsent(h.getString("id"),k->new HashMap<>());
            if(kind.equals("sleep")){
                for(JSONObject s:rows("sleep")){
                    int minutes=LocalDateTime.parse(s.getString("start")).toLocalTime().toSecondOfDay()/60;
                    entries.put(s.getString("date"),(double)minutes);
                }
            }else for(JSONObject r:rows("health")){
                String sport=r.optString("classified",r.optString("sport"));
                if(r.optString("kind").equals("exercise")&&(kind.equals("exercise")||kind.equals(sport)
                    ||kind.equals("aerobic")&&sport.equals("swim")))entries.merge(r.getString("at").substring(0,10),1d,Double::sum);
            }
        }
        for(JSONObject r:rows("expenses")){
            LocalDate date=LocalDate.parse(r.getString("at").substring(0,10));
            int back=(int)ChronoUnit.DAYS.between(date,today);
            if(back>=0&&back<7){spent[6-back]=true;spending[6-back]+=r.getLong("cents");}
            if(YearMonth.from(date).equals(YearMonth.from(today)))month+=r.getLong("cents");
        }
    }
    List<JSONObject> rows(String name)throws Exception{
        JSONArray a=doc.optJSONArray(name);
        List<JSONObject> out=new ArrayList<>();
        if(a!=null)for(int i=0;i<a.length();i++)out.add(a.getJSONObject(i));
        return out;
    }
    static int rowsPerPage(int height,boolean week,int total){
        int space=height-44-(week?32:0);
        if(week && total>space/36)space-=22;
        return Math.min(9,Math.max(1,space/36));
    }
    static JSONObject choose(List<JSONObject> list,String id){
        if(id.isEmpty())return list.isEmpty()?null:list.get(0);
        for(JSONObject row:list)if(row.optString("id").equals(id))return row;
        return null;
    }
    List<JSONObject> agenda(LocalDate date,boolean overdue,boolean completed){
        List<JSONObject> out=new ArrayList<>();
        Set<String> series=new HashSet<>();
        for(JSONObject t:tasks){
            String day=t.optString("date"),due=t.optString("due"),repeat=t.optString("series");
            boolean done=t.optBoolean("done");
            if(done&&!completed)continue;
            if(!day.equals(date.toString())&&!due.startsWith(date.toString())&&
                !(overdue&&!done&&(day.compareTo(date.toString())<0||!due.isEmpty()&&due.compareTo(date.toString())<0)))continue;
            if(overdue&&!done&&!repeat.isEmpty()&&!series.add(repeat))continue;
            out.add(t);
        }
        out.sort(Comparator.comparing((JSONObject t)->t.optBoolean("done"))
            .thenComparing(t->!t.optBoolean("pinned")).thenComparingLong(t->t.optLong("rank",Long.MAX_VALUE)));
        return out;
    }
    static LocalDateTime event(JSONObject t,boolean deadline){
        String due=t.optString("due"),time=t.optString("time");
        if(!due.isEmpty()&&(deadline||time.isEmpty()))return LocalDateTime.parse(due);
        return LocalDateTime.parse(t.optString("date")+"T"+(time.isEmpty()?"23:59":time));
    }
    List<JSONObject> upcoming(boolean deadline){
        List<JSONObject> out=new ArrayList<>();
        for(JSONObject t:tasks)if(!t.optBoolean("done")&&event(t,deadline).isAfter(now))out.add(t);
        out.sort(Comparator.comparing(t->event(t,deadline)));
        return out;
    }
    String day(JSONObject h){
        boolean dawn=h.optString("source").equals("clock")&&h.optInt("target")<360&&now.getHour()>=12;
        return (dawn?today.plusDays(1):today).toString();
    }
    Map<String,Double> values(JSONObject h){
        return history.getOrDefault(h.optString("id"),Collections.emptyMap());
    }
    // 按周期统计当前累计，保留每天的原值供热力图和增减使用。
    Double countTotal(JSONObject h){
        String from=HabitPlan.periodStart(h,today).toString(),end=today.toString();
        Double total=null;
        for(Map.Entry<String,Double> row:values(h).entrySet()){
            String date=row.getKey();
            if(date.compareTo(from)<0||date.compareTo(end)>0)continue;
            total=(total==null?0:total)+row.getValue();
        }
        return total==null?null:Math.round(total*100)/100.0;
    }
    // 只收起今日清单中已结束的累计项，单习惯组件仍可继续记录。
    List<JSONObject> todayHabits()throws Exception{
        List<JSONObject> visible=new ArrayList<>();
        for(JSONObject h:habits){
            if("count".equals(h.optString("source"))){
                Double total=countTotal(h);
                if(total!=null&&HabitPlan.countFinished(h,total))continue;
            }
            visible.add(h);
        }
        return visible;
    }
    static boolean fast(JSONObject h){
        String kind=h.optString("source");
        return kind.equals("count")||kind.equals("check")&&!h.optBoolean("withNote");
    }
    // Bind the action to the displayed day and state: a stale tap cannot undo a new check-in.
    boolean apply(String op,String id,String date)throws Exception{
        if(op.equals("finish")){
            JSONObject t=choose(tasks,id);
            if(t==null||t.optBoolean("done")||!date.equals(today.toString()))return false;
            t.put("done",true).put("finished",now.truncatedTo(ChronoUnit.MINUTES).toString());
            return true;
        }
        JSONObject h=choose(habits,id);
        if(h==null||!fast(h)||!day(h).equals(date))return false;
        boolean check=h.getString("source").equals("check");
        JSONArray logs=doc.getJSONArray("logs");
        if(check&&values(h).containsKey(date)){
            if(!op.equals("undo"))return false;
            for(int i=logs.length()-1;i>=0;i--){
                JSONObject r=logs.getJSONObject(i);
                if(id.equals(r.getString("habit"))&&date.equals(r.getString("date"))){logs.remove(i);return true;}
            }
            return false;
        }
        if(!op.equals("add"))return false;
        logs.put(new JSONObject().put("habit",id).put("date",date).put("id",UUID.randomUUID().toString())
            .put("value",1).put("memo",""));
        return true;
    }
}
