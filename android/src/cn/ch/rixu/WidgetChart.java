package cn.ch.rixu;

import android.graphics.*;
import java.time.LocalDate;
import java.util.Map;
import org.json.JSONObject;

/** Tiny bounded bitmaps for shapes that RemoteViews cannot draw. */
final class WidgetChart {
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Bitmap image;
    private final Canvas canvas;
    private WidgetChart(int width,int height){
        image=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888);
        canvas=new Canvas(image);
    }
    private void rect(float x,float y,float w,float h,float r,int color){
        paint.setColor(color);
        canvas.drawRoundRect(x,y,x+w,y+h,r,r,paint);
    }
    static Bitmap bars(long[] values,boolean[] recorded,int color,int width,int height){
        // Render in the container aspect ratio. Dots are missing days, short lines are zeros.
        int w=Math.max(160,Math.min(840,2*(width-26)));
        int h=Math.max(24,Math.min(132,2*(height-100)));
        WidgetChart plot=new WidgetChart(w,h);
        long max=1;for(long n:values)max=Math.max(n,max);
        float gap=w/7f,bar=Math.min(40,gap*.56f);
        for(int i=0;i<7;i++){
            float x=gap*(i+.5f);
            int tone=i==6?color:Color.argb(146,Color.red(color),Color.green(color),Color.blue(color));
            if(!recorded[i]){plot.rect(x-4,h-9,8,8,4,0x608da49b);continue;}
            float amount=values[i]==0?4:Math.max(9,(h-6f)*values[i]/max);
            plot.rect(x-bar/2,h-2-amount,bar,amount,Math.min(8,bar/2),tone);
        }
        return plot.image;
    }
    static Bitmap heat(WidgetModel model,JSONObject h,int width,int height,boolean dark){
        int weeks=Math.max(8,Math.min(32,(width-26)*7/Math.max(58,Math.min(108,height-47))));
        WidgetChart plot=new WidgetChart(weeks*24,168);
        Map<String,Double> values=model.values(h);
        LocalDate end=model.today.plusDays(7-model.today.getDayOfWeek().getValue());
        double max=1;
        for(double n:values.values())max=Math.max(max,n);
        for(int i=0;i<weeks*7;i++){
            LocalDate date=end.minusDays(weeks*7-1-i);
            if(date.isAfter(model.today))break;
            Double value=values.get(date.toString());
            int color=0x278ba499;
            if(value!=null){
                double fraction="check".equals(h.optString("source"))?1:Math.max(0,Math.min(1,value/max));
                if(!"check".equals(h.optString("source"))&&"max".equals(h.optString("rule")))fraction=1-fraction;
                color=Color.argb(88+(int)(167*fraction),dark?101:12,dark?227:123,dark?179:86);
            }
            plot.rect(i/7*24,i%7*24,19,19,5,color);
        }
        return plot.image;
    }
    static Bitmap progress(double fraction,int color,boolean snail){
        WidgetChart p=new WidgetChart(640,64);
        float x=38+564*(float)Math.max(0,Math.min(1,fraction));
        p.rect(6,39,628,10,5,0x388ca89c);p.rect(6,39,x-6,10,5,color);
        if(snail){
            p.rect(x-30,35,58,14,7,color);p.rect(x+16,19,14,30,7,color);
            p.paint.setStrokeWidth(3);
            for(int sign:new int[]{-1,1}){
                float eye=x+23+sign*8;
                p.canvas.drawLine(x+23,26,eye,12,p.paint);p.canvas.drawCircle(eye,12,4,p.paint);
            }
            p.canvas.drawCircle(x-6,26,21,p.paint);
            p.paint.setColor(0xffffdfa1);p.paint.setStyle(Paint.Style.STROKE);
            p.canvas.drawArc(x-19,13,x+7,39,45,290,false,p.paint);
            p.canvas.drawArc(x-13,19,x+1,33,220,220,false,p.paint);
        }
        return p.image;
    }
}
