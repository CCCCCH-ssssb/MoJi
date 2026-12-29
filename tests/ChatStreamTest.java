package cn.ch.rixu;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

public class ChatStreamTest {
    static final String END="data: [DONE]\n\n";
    static String event(String text,String finish)throws Exception{
        JSONObject delta=new JSONObject().put("content",text).put("reasoning_content","hidden");
        JSONObject choice=new JSONObject().put("delta",delta).put("finish_reason",finish);
        return "data: "+new JSONObject().put("choices",new JSONArray().put(choice))+"\r\n\r\n";
    }
    static InputStream input(String s){
        return new ByteArrayInputStream(s.getBytes(StandardCharsets.UTF_8)){
            @Override public synchronized int read(byte[] buf,int start,int n){
                return super.read(buf,start,Math.min(n,2));
            }
        };
    }
    static void reject(String s)throws Exception{
        try{ChatStream.read(input(s),text->{});throw new AssertionError("accepted incomplete stream");}
        catch(ChatStream.Failure expected){}
    }
    public static void main(String[] args)throws Exception{
        String reply="{\"answer\":\"你好 🌱\",\"actions\":[]}";
        String first=event(reply.substring(0,12),null),last=event(reply.substring(12),"stop");
        List<String> parts=new ArrayList<>();
        String result=ChatStream.read(input(": keep-alive\n\n"+first+last+END),parts::add);
        if(parts.size()<2||!result.equals(reply)||!String.join("",parts).equals(reply))throw new AssertionError(parts);
        String tools="data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"function\":{\"name\":\"expense\",\"arguments\":\"{\\\"amount\\\":\"}}]}}]}\n\n"
            +"data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"function\":{\"arguments\":\"49.94}\"}}]},\"finish_reason\":\"tool_calls\"}]}\n\n";
        parts.clear();
        JSONObject packet=new JSONObject(ChatStream.read(input(tools+END),parts::add,true,()->parts.add("plan")));
        JSONObject call=packet.getJSONArray("calls").getJSONObject(0);
        if(!call.getString("name").equals("expense")||new JSONObject(call.getString("arguments")).getDouble("amount")!=49.94
            ||!parts.equals(Collections.singletonList("plan")))throw new AssertionError("mixed tool stream");
        reject(first+END);
        reject(first+last);
        reject(first+event("","length")+END);
        reject(first+"data: {\"error\":{\"code\":\"bad\"}}\n\n");
        String quota=ChatStream.httpError(429,input("{\"error\":{\"code\":\"insufficient_quota\",\"message\":\"sensitive\"}}")).getMessage();
        if(!quota.contains("额度")||quota.contains("sensitive")||!ChatStream.httpError(402,null).getMessage().contains("额度")||
           !ChatStream.httpError(429,null).getMessage().contains("频繁"))throw new AssertionError();
        System.out.println("SSE fragmentation, completion, truncation, quotas and rate limits passed");
    }
}
