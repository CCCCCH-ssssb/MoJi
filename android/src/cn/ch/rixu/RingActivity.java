package cn.ch.rixu;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.view.*;
import android.widget.*;

/** The notification body always opens these controls, even if the ROM hides actions. */
public final class RingActivity extends Activity {
    private static final int PINE=0xff16634f, MINT=0xffedf6f1;
    private static RingActivity showing;
    private LinearLayout column;
    private boolean handled;

    static Intent intent(Context c,Intent source){
        return new Intent(c,RingActivity.class)
            .setAction("cn.ch.rixu.CONTROL."+source.getStringExtra("key")+":"+source.getIntExtra("round",0))
            .putExtras(source).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }
    static void close(String key){
        if(showing!=null&&!showing.isFinishing()&&key.equals(showing.getIntent().getStringExtra("key")))showing.finish();
    }
    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        showing=this;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        if(Build.VERSION.SDK_INT<27)getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                |WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        render();
    }
    @Override protected void onNewIntent(Intent i){
        super.onNewIntent(i);
        setIntent(i);
        render();
    }
    @Override protected void onResume(){
        super.onResume();
        if(!Scheduler.current(this,getIntent()))finish();
    }
    @Override protected void onStop(){
        super.onStop();
        // Never resume a previously visible task title over a newly locked device.
        if(!isFinishing())finish();
    }
    @Override protected void onDestroy(){
        if(showing==this)showing=null;
        super.onDestroy();
    }
    private void render(){
        Intent alarm=getIntent();
        if(!Scheduler.current(this,alarm)){finish();return;}
        handled=false;
        boolean locked=getSystemService(KeyguardManager.class).isKeyguardLocked();
        int remaining=alarm.getIntExtra("limit",2)-alarm.getIntExtra("round",0);
        ScrollView page=new ScrollView(this);
        page.setFillViewport(true);
        page.setBackgroundColor(MINT);
        column=new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setGravity(Gravity.CENTER);
        column.setPadding(dp(32),dp(48),dp(32),dp(48));
        page.addView(column);
        label("磨磨唧记   ·   响铃提醒",15,false);
        label(locked?"时间到了":alarm.getStringExtra("title"),28,true);
        if(!locked)label(alarm.getStringExtra("body"),16,false);
        String trigger=AlarmSound.autoDefer(alarm,true)?"超时或按音量键":"按音量键";
        label(remaining>0?trigger+"延后 5 分钟 · 剩余 "+remaining+" 次":"按音量键即可停铃",14,false);
        action("关闭 · 本次不再提醒",false);
        if(remaining>0)action("延后 5 分钟",true);
        setContentView(page);
    }
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private void label(String value,int size,boolean bold){
        TextView text=new TextView(this);
        text.setText(value);
        text.setGravity(Gravity.CENTER);
        text.setTextColor(bold?PINE:0xff506c63);
        if(bold)text.setTypeface(Typeface.DEFAULT_BOLD);
        text.setTextSize(size);
        text.setPadding(0,dp(9),0,dp(9));
        column.addView(text);
    }
    private void action(String label,boolean defer){
        Button button=new Button(this);
        button.setText(label);
        button.setTextColor(defer?PINE:Color.WHITE);
        button.setTextSize(17);
        button.setPadding(dp(12),dp(15),dp(12),dp(15));
        GradientDrawable bg=new GradientDrawable();
        bg.setCornerRadius(dp(22));
        bg.setColor(defer?Color.WHITE:0xffcb363f);
        button.setBackground(bg);
        button.setOnClickListener(v->respond(defer));
        LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(-1,-2);
        params.topMargin=dp(16);
        column.addView(button,params);
    }
    private void respond(boolean defer){
        if(handled)return;
        handled=true;
        Scheduler.respond(this,getIntent(),defer);
        finish();
    }
    @Override public boolean dispatchKeyEvent(KeyEvent e){
        if(!AlarmSound.volume(e))return super.dispatchKeyEvent(e);
        if(e.getAction()==KeyEvent.ACTION_DOWN&&e.getRepeatCount()==0){
            ReminderTrace.record(this,"响铃页音量键");
            respond(true);
        }
        return true;
    }
    @Override public void onBackPressed(){respond(false);}
}
