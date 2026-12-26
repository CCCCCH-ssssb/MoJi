package cn.ch.rixu;

import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.json.*;

final class RestWindow {
    private LocalDateTime off;
    private final Map<LocalDate,JSONObject> best=new TreeMap<>();
    void reset(){off=null;}
    void event(long ms,boolean unlock) throws Exception{
        LocalDateTime t=Instant.ofEpochMilli(ms).atOffset(Plan.ZONE).toLocalDateTime().truncatedTo(ChronoUnit.MINUTES);
        // A screen wake followed by another screen-off without an unlock (e.g. alarm)
        // does not split a night. A long preceding daytime idle isn't a sleep onset.
        if(!unlock){
            if(off==null && (t.getHour()>=19 || t.getHour()<7))off=t;
            return;
        }
        if(off==null)return;
        LocalDateTime start=off;reset();
        long minutes=Duration.between(start,t).toMinutes();
        if(minutes<120||minutes>1080||t.getHour()<4||t.getHour()>=19)return;
        LocalDate date=t.toLocalDate();
        JSONObject prior=best.get(date);
        if(prior!=null&&prior.getLong("minutes")>=minutes)return;
        best.put(date,new JSONObject().put("date",date.toString()).put("start",start.toString())
            .put("end",t.toString()).put("minutes",minutes).put("auto",true));
    }
    JSONArray results(){return new JSONArray(best.values());}
}
