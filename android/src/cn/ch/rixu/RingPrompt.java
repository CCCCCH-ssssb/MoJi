package cn.ch.rixu;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.*;
import android.widget.*;

/** Only the notification's private PendingIntent may hand alarm data to Main. */
public final class RingPrompt extends Activity {
    private static Intent pending;
    private static Dialog dialog;
    private static String key;

    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        if(Scheduler.current(this,getIntent())){
            pending=getIntent();
            startActivity(new Intent(this,Main.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP));
        }
        finish();
    }
    static boolean take(Main main){
        if(pending==null)return false;
        Intent alarm=pending;
        pending=null;
        if(!Scheduler.current(main,alarm))return false;
        show(main,alarm);
        return true;
    }
    static boolean open(){return dialog!=null&&dialog.isShowing();}
    static void close(String id){if(open()&&id.equals(key))dialog.dismiss();}
    static void destroy(Main main){if(open()&&dialog.getContext() instanceof ContextWrapper
            &&dialog.getOwnerActivity()==main)dialog.dismiss();}

    static void show(Main main,Intent alarm){
        if(main.isFinishing()||main.isDestroyed())return;
        if(open())dialog.dismiss();
        main.showHome();
        key=alarm.getStringExtra("key");
        Dialog box=new Dialog(main);
        dialog=box;
        box.setOwnerActivity(main);
        box.requestWindowFeature(Window.FEATURE_NO_TITLE);
        box.setCanceledOnTouchOutside(false);
        box.setOnDismissListener(d->{if(dialog==box)dialog=null;});
        int remaining=alarm.getIntExtra("limit",2)-alarm.getIntExtra("round",0);
        LinearLayout body=new LinearLayout(main);
        body.setOrientation(LinearLayout.VERTICAL);
        int pad=dp(main,22);
        body.setPadding(pad,pad,pad,pad);
        body.setBackground(round(main,Color.WHITE));
        text(body,"响铃提醒",14,0xff16735b);
        text(body,alarm.getStringExtra("title"),22,0xff172e28);
        text(body,remaining>0?"还可顺延 "+remaining+" 次  ·  关闭后本次不再提醒":"本次不再重复",14,0xff60756f);
        LinearLayout row=new LinearLayout(main);
        body.addView(row);
        button(main,row,box,alarm,false);
        if(remaining>0)button(main,row,box,alarm,true);
        box.setContentView(body);
        box.getWindow().setBackgroundDrawableResource(android.R.color.transparent);
        box.setOnKeyListener((d,k,event)->{
            if(!AlarmSound.volume(event))return false;
            if(event.getAction()==KeyEvent.ACTION_DOWN&&event.getRepeatCount()==0){
                ReminderTrace.record(main,"弹窗音量键");
                Scheduler.respond(main,alarm,true);
            }
            return true;
        });
        box.show();
        box.getWindow().setLayout(Math.min(dp(main,400),main.getResources().getDisplayMetrics().widthPixels-2*pad),-2);
    }
    private static int dp(Context c,int n){return Math.round(n*c.getResources().getDisplayMetrics().density);}
    private static GradientDrawable round(Context c,int color){
        GradientDrawable bg=new GradientDrawable();
        bg.setColor(color);bg.setCornerRadius(dp(c,16));return bg;
    }
    private static void text(LinearLayout parent,String label,int size,int color){
        TextView view=new TextView(parent.getContext());
        view.setText(label);view.setTextSize(size);view.setMaxLines(4);view.setTextColor(color);
        view.setPadding(0,0,0,dp(view.getContext(),12));parent.addView(view);
    }
    private static void button(Main main,LinearLayout row,Dialog box,Intent alarm,boolean defer){
        Button b=new Button(main);
        b.setText(defer?"顺延 5 分钟":"关闭");
        b.setTextColor(Color.WHITE);b.setTextSize(15);
        b.setBackground(round(main,defer?0xff15634f:0xffcb363f));
        b.setOnClickListener(v->{box.dismiss();Scheduler.respond(main,alarm,defer);});
        LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(0,dp(main,50),1);
        if(defer)p.leftMargin=dp(main,10);
        row.addView(b,p);
    }
}
