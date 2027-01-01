package cn.ch.rixu;

import android.app.job.*;
import android.content.*;
import android.os.PersistableBundle;
import java.util.SortedSet;

/** 跨日铃声仅安排一次独立复核。系统可延迟任务，准点触发仍由 AlarmManager 负责。 */
public final class ReminderCheck extends JobService {
    // 邮件任务使用非负编号，复核任务独立占用负编号。
    private static final int JOB_ID=-4111;
    static final String ACTION="cn.ch.rixu.CHECK";

    static void update(Context c,SortedSet<Long> times,long now,boolean running,boolean clockChanged){
        try{
            JobScheduler jobs=c.getSystemService(JobScheduler.class);
            long check=Plan.nextCheck(times,now);
            JobInfo pending=jobs.getPendingJob(JOB_ID);
            if(check==0){
                if(!running&&pending!=null)jobs.cancel(JOB_ID);
                return;
            }
            if(!clockChanged&&pending!=null&&pending.getExtras().getLong("at")==check)return;
            PersistableBundle extras=new PersistableBundle();
            extras.putLong("at",check);
            long delay=check-now;
            JobInfo job=new JobInfo.Builder(JOB_ID,new ComponentName(c,ReminderCheck.class))
                .setExtras(extras).setMinimumLatency(delay).setOverrideDeadline(delay+5*60000L).build();
            boolean ok=jobs.schedule(job)==JobScheduler.RESULT_SUCCESS;
            ReminderTrace.record(c,ok?"复核已安排 "+ReminderTrace.time(check):"复核登记失败");
        }catch(RuntimeException error){ReminderTrace.record(c,"系统限制复核任务");}
    }
    @Override public boolean onStartJob(JobParameters params){
        new Thread(()->{
            try{Scheduler.sync(getApplicationContext(),ACTION);}
            finally{jobFinished(params,false);}
        },"reminder-check").start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters params){
        ReminderTrace.record(this,"系统中止复核");
        return true;
    }
}
