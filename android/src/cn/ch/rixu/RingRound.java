package cn.ch.rixu;

/** One scheduled occurrence; a snooze never changes the task or its next occurrence. */
final class RingRound {
    static final long DELAY=5*60_000L;
    final int number;
    final long next;

    RingRound(int number,long next){
        this.number=number;
        this.next=next; // 0: ringing or awaiting a notification action
    }
    static RingRound read(String value){
        if(value==null)return null;
        // 单个历史轮次损坏不能中断其他提醒的登记。
        String[] parts=value.split(":",-1);
        if(parts.length!=2)return null;
        try{
            int number=Integer.parseInt(parts[0]);
            long next=Long.parseLong(parts[1]);
            return number<0||next<0?null:new RingRound(number,next);
        }catch(NumberFormatException malformed){return null;}
    }
    String encode(){return number+":"+next;}
    boolean accepts(int round){return number==round && next==0;}
    // 自动与手动共用上限。试铃和没有成功开始播放的轮次不自动消耗次数。
    static boolean autoDefer(boolean played,boolean trial,int number,int limit){
        return played&&!trial&&number<limit;
    }
    RingRound respond(boolean defer,int limit,long now){
        return defer && number<limit ? new RingRound(number+1,now+DELAY) : null;
    }
}
