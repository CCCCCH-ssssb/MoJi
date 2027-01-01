package cn.ch.rixu;
import java.time.Instant;
import java.util.*;
import org.json.*;

public class PlanTest {
  static long utc(String stamp){return Instant.parse(stamp+"Z").toEpochMilli();}
  static void expect(JSONObject doc,String stamp,String... names)throws Exception{
    long at=utc(stamp);
    List<String> found=new ArrayList<>();
    for(Plan.Entry e:Plan.read(doc,at-30*60000))if(e.at==at)found.add(e.target);
    Collections.sort(found);Arrays.sort(names);
    if(!found.equals(Arrays.asList(names)))throw new AssertionError(found+" vs "+Arrays.toString(names));
  }
  public static void main(String[] args)throws Exception{
    checkRingControls();
    // 北京时间跨年。今晚的响铃不能掩盖次日的独立复核，零点附近不安排迟到任务。
    long evening=utc("2026-12-31T14:00:00"),midnight=utc("2026-12-31T16:00:00");
    SortedSet<Long> rings=new TreeSet<>();
    assert Plan.nextCheck(rings,evening)==0;
    rings.add(evening+60000);rings.add(midnight+60000);
    assert Plan.nextCheck(rings,evening)==0;
    rings.add(midnight+8*Plan.HOUR);
    assert Plan.nextCheck(rings,evening)==midnight+7*Plan.HOUR+30*60000;
    assert Plan.nextCheck(rings,midnight)==0;
    rings.add(midnight+15*60000);
    assert Plan.nextCheck(rings,evening)==midnight;
    JSONArray tasks=new JSONArray();
    for(String id:new String[]{"a","b","failed","done","silent"}){
      tasks.put(new JSONObject().put("id",id).put("title","练习").put("done",id.equals("done"))
        .put("failedAt",id.equals("failed")?"2026-12-24T09:35":"")
        .put("date","2026-12-31").put("time","20:40").put("due","2027-01-01T20:30")
        .put("lead",id.equals("b")?1440:10).put("remind",id.equals("b")?"due":id.equals("silent")?"":"start"));
    }
    JSONObject notes=new JSONObject();
    JSONObject doc=new JSONObject().put("tasks",tasks).put("notes",notes)
      .put("reviewAlerts",new JSONObject().put("month",true).put("quarter",true).put("year",true));
    String yearEnd="2026-12-31T12:30:00";
    expect(doc,yearEnd,"task:a","task:b","review:2026-12","review:2026-Q4","review:2026");
    notes.put("2026-Q4","已完成");
    expect(doc,yearEnd,"task:a","task:b","review:2026-12","review:2026");
    expect(doc,"2028-02-28T12:30:00");
    expect(doc,"2028-02-29T12:30:00","review:2028-02");
    tasks.getJSONObject(0).put("channel","ring");
    tasks.getJSONObject(0).put("maxRepeats",0);
    Plan.Entry first=Plan.read(doc,utc(yearEnd)).get(0);
    if(first.maxRepeats!=0)throw new AssertionError("Explicit zero must be preserved");
    RingRound round=new RingRound(0,0);
    if(round.respond(true,first.maxRepeats,0)!=null)throw new AssertionError("No repeats");
    for(int i=0;i<2;i++){
      long now=utc(yearEnd)+300000L*i;
      if(!round.accepts(i)||round.accepts(i-1))throw new AssertionError("Stale button");
      if(round.respond(false,2,now)!=null)throw new AssertionError("Close means stop");
      RingRound snooze=RingRound.read(round.respond(true,2,now).encode());
      if(snooze.accepts(i)||snooze.next!=now+300000L||snooze.number!=i+1)
        throw new AssertionError("Wrong snooze");
      round=new RingRound(snooze.number,0);
    }
    if(round.respond(true,2,0)!=null)throw new AssertionError("Third press must stop");
    doc.getJSONObject("reviewAlerts").put("channel","email");
    for(Plan.Entry e:Plan.read(doc,utc(yearEnd))){
      String channel=e.target.startsWith("review:")?"email":e.target.equals("task:a")?"ring":"message";
      if(!channel.equals(e.channel))throw new AssertionError(e.target+" "+e.channel);
    }
    // 即使上级未配置提醒，也要调度孙任务，直至任一上级结束。
    JSONObject leaf=new JSONObject(tasks.getJSONObject(0).toString()).put("id","leaf");
    JSONObject child=new JSONObject().put("subs",new JSONArray().put(leaf));
    JSONObject root=tasks.getJSONObject(4).put("subs",new JSONArray().put(child));
    expect(doc,yearEnd,"task:a","task:b","task:leaf","review:2026-12","review:2026");
    child.put("done",true);
    expect(doc,yearEnd,"task:a","task:b","review:2026-12","review:2026");
    child.put("done",false);
    root.put("failedAt","2026-12-30T08:30");
    expect(doc,yearEnd,"task:a","task:b","review:2026-12","review:2026");
    JSONObject h=new JSONObject().put("title","有氧").put("id","h").put("source","aerobic").put("cycle","week")
        .put("start","2027-01-01").put("rule","min").put("target",1).put("remind","21:00").put("pauses",new JSONArray());
    JSONArray sessions=new JSONArray();
    doc.put("habits",new JSONArray().put(h)).put("health",sessions);
    expect(doc,"2027-01-02T13:00:00","habit:h");
    sessions.put(new JSONObject().put("kind","exercise").put("classified","swim").put("at","2027-01-02T10:00"));
    expect(doc,"2027-01-02T13:00:00");
    expect(doc,"2027-01-03T13:00:00");
    expect(doc,"2027-01-04T13:00:00","habit:h");
    h.getJSONArray("pauses").put(new JSONObject().put("from","2027-01-04").put("to","2027-01-06"));
    expect(doc,"2027-01-05T13:00:00");
    expect(doc,"2027-01-06T13:00:00","habit:h");
    h.put("source","clock").put("rule","max").put("target",90).put("cycle","day");
    JSONObject hit=new JSONObject().put("date","2027-01-07").put("habit","h").put("value",1420);
    doc.put("logs",new JSONArray().put(hit));
    expect(doc,"2027-01-06T13:00:00");
    expect(doc,"2027-01-07T13:00:00","habit:h");
    h.put("remind","01:00");
    expect(doc,"2027-01-06T17:00:00");
    h.put("remind","21:00");
    hit.put("value",92);
    expect(doc,"2027-01-06T13:00:00");
    h.put("source","check").put("cycle","week").put("rule","min").put("target",3);
    hit.put("value",1);
    expect(doc,"2027-01-07T13:00:00");
    expect(doc,"2027-01-08T13:00:00","habit:h");
    // 累计上限和区间仍需核对当日用量，超过上限后不再提醒。
    h.put("source","count").put("cycle","day").put("rule","max").put("target",3);
    for(int cups=0;cups<=4;cups++){
      hit.put("value",cups);
      assert HabitPlan.finishedForToday(doc,h,java.time.LocalDate.parse("2027-01-07"))==(cups>3);
    }
    hit.put("value",3);
    expect(doc,"2027-01-07T13:00:00","habit:h");
    h.put("rule","range").put("target",1).put("upper",3);
    expect(doc,"2027-01-07T13:00:00","habit:h");
    hit.put("value",3.01);
    expect(doc,"2027-01-07T13:00:00");
    h.put("cycle","week").put("rule","min").put("target",3);
    expect(doc,"2027-01-08T13:00:00");
    h.put("source","value");
    expect(doc,"2027-01-08T13:00:00","habit:h");
    hit.put("value",1);
    h.put("source","clock").put("rule","max").put("target",90).put("cycle","day");
    expect(doc,"2027-01-07T13:00:00","habit:h");
    RestWindow w=new RestWindow();
    w.event(utc("2026-12-25T17:05:20"),false);
    w.event(utc("2026-12-25T23:02:00"),false);
    w.event(utc("2026-12-26T05:05:00"),true);
    w.event(utc("2026-12-26T06:05:00"),false);
    w.event(utc("2026-12-26T08:20:00"),true);
    w.event(utc("2026-12-26T14:20:00"),false);
    w.reset();
    w.event(utc("2026-12-26T22:20:00"),true);
    if(w.results().length()!=1||w.results().getJSONObject(0).getInt("minutes")!=720)throw new AssertionError(w.results());
    System.out.println("Reminder, channel and sleep checks passed");
  }
  // 真实通知与按键由 Android 分发，这里只验证事件处理策略和时间计算。
  static void checkRingControls(){
    for(String broken:new String[]{"","0","0:-1","NaN:1","1:2:3"})assert RingRound.read(broken)==null;
    RingInput locked=new RingInput(null,false);
    assert !locked.screenChanged(false)&&!locked.volumeChanged(new int[]{2,3,4});
    assert !locked.screenChanged(true)&&locked.screenChanged(false)&&!locked.screenChanged(false);
    RingInput awake=new RingInput(new int[]{2,3,4},true);
    assert !awake.volumeChanged(new int[]{2,3,4})&&awake.volumeChanged(new int[]{2,4,4});
    assert !awake.screenChanged(false)&&!awake.volumeChanged(new int[]{2,2,4});

    long end=utc("2026-12-31T15:59:30");
    assert !RingRound.autoDefer(false,false,0,2)&&!RingRound.autoDefer(true,true,0,2);
    for(int limit=0;limit<=10;limit++){
      for(int n=0;n<=limit;n++){
        RingRound current=new RingRound(n,0);
        assert current.respond(false,limit,end)==null;
        boolean repeat=RingRound.autoDefer(true,false,n,limit);
        assert repeat==(n<limit);
        RingRound next=current.respond(repeat,limit,end);
        if(!repeat){assert next==null;continue;}
        assert next.number==n+1&&next.next==utc("2026-12-31T16:04:30");
        assert !next.accepts(n)&&!next.accepts(n+1);
        // 自动顺延后再次手动延后，仍受原上限约束。
        assert (new RingRound(next.number,0).respond(true,limit,next.next)!=null)==(n+1<limit);
      }
    }
  }
}
