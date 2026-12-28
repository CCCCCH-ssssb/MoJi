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
        String[] parts=value.split(":");
        return new RingRound(Integer.parseInt(parts[0]),Long.parseLong(parts[1]));
    }
    String encode(){return number+":"+next;}
    boolean accepts(int round){return number==round && next==0;}
    RingRound respond(boolean defer,int limit,long now){
        return defer && number<limit ? new RingRound(number+1,now+DELAY) : null;
    }
}
