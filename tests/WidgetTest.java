package cn.ch.rixu;

import java.time.*;
import org.json.*;

public class WidgetTest {
    public static void main(String[] args)throws Exception{
        assert WidgetModel.rowsPerPage(160,false,3)>=3;
        assert WidgetModel.rowsPerPage(184,true,3)==3;
        assert WidgetModel.rowsPerPage(184,true,4)==2;
        assert WidgetModel.rowsPerPage(0,false,99)==1;
        LocalDateTime now=LocalDateTime.parse("2027-02-01T22:31:48");
        JSONObject data=new JSONObject().put("tasks",new JSONArray()).put("habits",new JSONArray())
            .put("logs",new JSONArray()).put("expenses",new JSONArray());
        for(int i=0;i<3;i++){
            data.getJSONArray("tasks").put(new JSONObject().put("id","t"+i).put("pinned",i==2)
                .put("date",i==0?"2027-01-31":"2027-02-01").put("time",i==1?"22:45":"23:30"));
            data.getJSONArray("habits").put(new JSONObject().put("id","h"+i).put("start","2027-01-01")
                .put("pauses",new JSONArray()).put("source",i==0?"check":i==1?"count":"clock").put("target",90));
        }
        data.getJSONArray("expenses").put(new JSONObject().put("at","2027-02-01T12:33").put("cents",4994))
            .put(new JSONObject().put("at","2027-01-31T12:33").put("cents",1250));
        WidgetModel model=new WidgetModel(data,now);
        String date=model.today.toString();
        assert model.month==4994&&model.spending[5]==1250;
        assert model.agenda(model.today,true,false).get(0).optString("id").equals("t2");
        assert model.upcoming(false).get(0).optString("id").equals("t1");
        assert model.apply("finish","t1",date);
        assert !model.apply("finish","t1",date);
        assert model.agenda(model.today,false,false).size()==1;
        assert model.tasks.get(1).getString("finished").equals("2027-02-01T22:31");
        assert model.day(model.habits.get(2)).equals("2027-02-02");
        assert model.apply("add","h0",date);
        model=new WidgetModel(data,now);
        assert !model.apply("add","h0",date);
        assert model.apply("undo","h0",date);
        assert model.apply("add","h1",date)&&model.apply("add","h1",date);
        assert !model.apply("add","h1","2027-01-31");
        assert data.getJSONArray("logs").length()==2;
        // 今日打卡保留刚好等于上限的计数，下一次跨过上限才收起。
        JSONObject count=data.getJSONArray("habits").getJSONObject(1);
        count.put("cycle","week").put("rule","max").put("target",3);
        model=new WidgetModel(data,now);
        assert model.countTotal(count)==2&&model.todayHabits().contains(count);
        assert model.apply("add","h1",date);
        model=new WidgetModel(data,now);
        assert model.countTotal(count)==3&&model.todayHabits().contains(count);
        assert model.apply("add","h1",date);
        model=new WidgetModel(data,now);
        assert !model.todayHabits().contains(count)&&model.habits.contains(count);
        assert !new WidgetModel(data,now.plusDays(1)).todayHabits().contains(count);
        assert new WidgetModel(data,now.plusWeeks(1)).todayHabits().contains(count);
        count.put("rule","min").put("target",4);
        assert !model.todayHabits().contains(count);
        System.out.println("Widget list ordering, task changes, check-in, undo, countdown and month rollover passed");
    }
}
