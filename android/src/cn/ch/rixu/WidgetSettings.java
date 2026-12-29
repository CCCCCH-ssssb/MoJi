package cn.ch.rixu;

import android.app.*;
import android.appwidget.*;
import android.content.*;
import android.os.Bundle;
import android.view.*;
import android.widget.*;
import java.util.*;
import org.json.JSONObject;

public final class WidgetSettings extends Activity {
    private LinearLayout body;
    private int id;
    private SharedPreferences prefs;
    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        id=getIntent().getIntExtra("widget",-1);
        AppWidgetProviderInfo info=AppWidgetManager.getInstance(this).getAppWidgetInfo(id);
        if(info==null){finish();return;}
        prefs=Widgets.prefs(this,id);
        String kind=info.provider.getClassName();
        ScrollView scroll=new ScrollView(this);
        body=new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        int pad=(int)(20*getResources().getDisplayMetrics().density);
        body.setPadding(pad,pad,pad,pad);
        scroll.addView(body);
        setContentView(scroll);
        getWindow().setLayout((int)(getResources().getDisplayMetrics().widthPixels*.9),-2);
        heading(info.loadLabel(getPackageManager()).toString()+"  ·  外观");
        Spinner style=choice(Arrays.asList("薄荷白","松墨绿","半透 · 浅色","半透 · 深色"),prefs.getInt("style",0));
        boolean today=kind.equals(Widgets.Today.class.getName());
        CheckBox overdue=option("显示此前待办",today,prefs.getBoolean("late",true));
        CheckBox done=option("显示已完成",today,prefs.getBoolean("done",false));
        boolean event=kind.equals(Widgets.Moment.class.getName());
        boolean habit=kind.equals(Widgets.Single.class.getName())||kind.equals(Widgets.Heat.class.getName());
        List<String> keys=new ArrayList<>(Collections.singletonList(""));
        List<String> names=new ArrayList<>(Collections.singletonList(event?"最近的节点":"首个进行中的习惯"));
        if(event||habit){
            try{
                WidgetModel model;
                model=Widgets.snapshot(this);
                for(JSONObject row:event?model.upcoming(true):model.habits){
                    keys.add(row.getString("id"));
                    names.add((event?WidgetModel.event(row,true).toString().replace('T',' ')+"  ":"")+row.getString("title"));
                }
            }catch(Exception error){finish();return;}
            heading(event?"关联任务 · 截止时间优先":"关联习惯");
        }
        Spinner selected=event||habit?choice(names,Math.max(0,keys.indexOf(prefs.getString("selected","")))):null;
        Button save=new Button(this);
        save.setText("应用到这个组件");save.setTextColor(0xffffffff);save.setBackgroundColor(0xff15634f);
        save.setOnClickListener(v->{
            prefs.edit().putInt("style",style.getSelectedItemPosition()).putBoolean("late",overdue.isChecked())
                .putBoolean("done",done.isChecked()).putInt("page",0)
                .putString("selected",selected==null?"":keys.get(selected.getSelectedItemPosition())).apply();
            Widgets.refresh(this);finish();
        });
        body.addView(save);
    }
    private CheckBox option(String title,boolean show,boolean checked){
        CheckBox b=new CheckBox(this);b.setText(title);b.setChecked(checked);if(show)body.addView(b);return b;
    }
    private void heading(String text){
        TextView t=new TextView(this);t.setText(text);t.setTextSize(16);t.setTextColor(0xff15634f);body.addView(t);
    }
    private Spinner choice(List<String> titles,int pos){
        Spinner s=new Spinner(this);
        ArrayAdapter<String> list=new ArrayAdapter<>(this,android.R.layout.simple_spinner_item,titles);
        list.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        s.setAdapter(list);s.setSelection(pos);
        body.addView(s,-1,(int)(58*getResources().getDisplayMetrics().density));return s;
    }
}
