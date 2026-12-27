package cn.ch.rixu;

import java.time.*;
import java.util.*;
import org.json.*;

final class HabitPlan {
    static boolean active(JSONObject h,String d) throws Exception {
        if(h.getString("start").compareTo(d)>0||(!h.optString("end").isEmpty()&&h.getString("end").compareTo(d)<0))return false;
        JSONArray pauses=h.getJSONArray("pauses");
        for(int j=0;j<pauses.length();j++){
            JSONObject p=pauses.getJSONObject(j);
            if(p.getString("from").compareTo(d)<=0&&(p.optString("to").isEmpty()||p.getString("to").compareTo(d)>0))return false;
        }
        return true;
    }
    static boolean achieved(JSONObject doc,JSONObject h,LocalDate day)throws Exception{
        LocalDate from=day;
        switch(h.getString("cycle")){
            case "week":from=day.minusDays(day.getDayOfWeek().getValue()-1);break;
            case "month":from=day.withDayOfMonth(1);break;
            case "year":from=day.withDayOfYear(1);break;
        }
        String kind=h.getString("source"),latest="";
        boolean sleep=kind.equals("sleep"),manual=Arrays.asList("check","value","count","clock").contains(kind);
        JSONArray rows=doc.getJSONArray(manual?"logs":sleep?"sleep":"health");
        double value=0;
        for(int i=0;i<rows.length();i++){
            JSONObject r=rows.getJSONObject(i);
            if(manual&&!h.getString("id").equals(r.getString("habit")))continue;
            String date;
            if(!manual&&!sleep){
                String sport=r.optString("classified",r.optString("sport"));
                if(!"exercise".equals(r.getString("kind"))||!(kind.equals("exercise")||kind.equals(sport)||kind.equals("aerobic")&&sport.equals("swim")))continue;
                date=r.getString("at").substring(0,10);
            }else date=r.getString("date");
            if(date.compareTo(from.toString())<0||date.compareTo(day.toString())>0||!active(h,date))continue;
            if(sleep)value=(LocalDateTime.parse(r.getString("start")).toLocalTime().toSecondOfDay()/60+720)%1440;
            else if(kind.equals("value")||kind.equals("clock")){if(date.compareTo(latest)>=0)value=r.getDouble("value");}
            else value+=manual?r.getDouble("value"):1;
            if(date.compareTo(latest)>=0)latest=date;
        }
        if(latest.isEmpty())return false;
        // Once-a-day entries cannot be repeated to fill a weekly or monthly quota.
        if(day.toString().equals(latest)&&(kind.equals("check")||kind.equals("value")||
                kind.equals("clock")||sleep||kind.equals("count")&&h.getString("rule").equals("max")))return true;
        double target=h.getDouble("target");
        value=Math.round(value*100)/100.0;
        if(kind.equals("clock"))return value<=target||(target<360&&value>=720);
        switch(h.getString("rule")){
            case "max":return value<=target;
            case "range":return value>=target&&value<=h.getDouble("upper");
            default:return value>=target;
        }
    }
    static void append(List<Plan.Entry> out,JSONObject doc,long now)throws Exception{
        JSONArray habits=doc.optJSONArray("habits");
        if(habits==null)return;
        LocalDate today=Instant.ofEpochMilli(now).atOffset(Plan.ZONE).toLocalDate();
        for(int i=0;i<habits.length();i++){
            JSONObject h=habits.getJSONObject(i);
            if(h.optString("remind").isEmpty())continue;
            LocalDate start=LocalDate.parse(h.getString("start"));
            LocalTime remind=LocalTime.parse(h.getString("remind"));
            boolean eve="clock".equals(h.getString("source")) && h.getDouble("target")<360 && remind.getHour()>=12;
            if(eve)start=start.minusDays(1);
            LocalDate first=start.isAfter(today)?start:today;
            for(LocalDate day=first;day.isBefore(first.plusDays(2));day=day.plusDays(1)){
                LocalDate due=eve?day.plusDays(1):day;
                if(!active(h,due.toString()))continue;
                Plan.Entry entry=new Plan.Entry(day.atTime(remind),"habit:"+h.getString("id"),h.getString("title"),"习惯提醒 · "+due);
                // Always schedule tomorrow's wake-up, re-evaluate at delivery.
                if(entry.at>=now-2*Plan.HOUR&&(day.isAfter(today)||!achieved(doc,h,due)))out.add(entry);
            }
        }
    }
}
