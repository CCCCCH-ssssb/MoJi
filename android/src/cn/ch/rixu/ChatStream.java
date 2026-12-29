package cn.ch.rixu;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.function.Consumer;
import org.json.*;

/** Decode Chat Completions SSE. Only the content channel can reach the UI. */
final class ChatStream {
    static class Failure extends IOException {
        Failure(String message){super(message);}
    }

    static Failure failure(int status,String code){
        if(status==402||"insufficient_quota".equals(code)||"billing_hard_limit_reached".equals(code))
            return new Failure("可用额度不足｜请检查服务商的 API 余额和消费限额，补充额度后再试。");
        if(status==401||"invalid_api_key".equals(code))
            return new Failure("密钥不可用｜请在 AI 设置中检查服务商和 API Key。");
        if(status==403)return new Failure("没有访问权限｜请检查账号状态及模型访问权限。");
        if(status==429)return new Failure("请求太频繁｜请稍等片刻再试。");
        if(status==408||status==504)return new Failure("等待超时｜请检查网络，或缩短问题后重试。");
        if(status>=500)return new Failure("服务暂时不可用｜请稍后重试，或在 AI 设置中切换服务商。");
        if(status==413||"context_length_exceeded".equals(code))
            return new Failure("内容太长｜请缩小附带数据的范围，或新建会话。");
        if(status==400||status==404||status==422)
            return new Failure("模型或输入不受支持｜请核对模型名称。发送照片时需要使用视觉模型。");
        return new Failure("请求未完成｜请检查网络或服务商配置后重试。");
    }
    static String errorCode(JSONObject error){
        return error==null?"":error.isNull("code")?error.optString("type"):error.optString("code");
    }
    static Failure httpError(int status,InputStream input){
        if(input!=null)try(Reader r=new InputStreamReader(input,StandardCharsets.UTF_8)){
            char[] buf=new char[4096];
            int size=0,n;
            while(size<buf.length&&(n=r.read(buf,size,buf.length-size))>0)size+=n;
            JSONObject error=new JSONObject(new String(buf,0,size)).optJSONObject("error");
            return failure(status,errorCode(error));
        }catch(Exception ignored){}
        return failure(status,"");
    }
    static String read(InputStream input,Consumer<String> send)throws Exception{
        return read(input,send,false,()->{});
    }
    static String read(InputStream input,Consumer<String> send,boolean agent,Runnable planning)throws Exception{
        JSONArray calls=new JSONArray();
        int bytes=0;
        StringBuilder body=new StringBuilder(),event=new StringBuilder();
        boolean finished=false;
        int sent=0;
        long last=0;
        try(BufferedReader in=new BufferedReader(new InputStreamReader(input,StandardCharsets.UTF_8))){
            String line;
            while((line=in.readLine())!=null){
                if(Thread.currentThread().isInterrupted())throw new InterruptedIOException();
                if(line.startsWith("data:")){
                    event.append(line.substring(5).trim());
                    if(event.length()>262144)throw new Failure("回复过长｜请将问题分成几次提交。");
                }
                if(!line.isEmpty()||event.length()==0)continue;
                String chunk=event.toString();
                event.setLength(0);
                if(chunk.equals("[DONE]")){
                    if(!finished||body.length()==0&&calls.length()==0)break;
                    if(sent<body.length())send.accept(body.substring(sent));
                    if(agent)return new JSONObject().put("answer",body.toString()).put("calls",calls).toString();
                    return body.toString();
                }
                JSONObject part=new JSONObject(chunk);
                if(part.has("error"))throw failure(0,errorCode(part.optJSONObject("error")));
                JSONArray choices=part.optJSONArray("choices");
                if(choices==null||choices.length()==0)continue;
                JSONObject choice=choices.getJSONObject(0);
                JSONObject delta=choice.optJSONObject("delta");
                JSONArray pieces=agent&&delta!=null?delta.optJSONArray("tool_calls"):null;
                if(pieces!=null){
                    if(calls.length()==0)planning.run();
                    for(int i=0;i<pieces.length();i++){
                        JSONObject piece=pieces.getJSONObject(i);
                        int index=piece.optInt("index",0);
                        if(index<0||index>calls.length()||index>=30||(bytes+=piece.toString().length())>1048576)
                            throw new Failure("工具计划异常｜请分批操作。");
                        if(index==calls.length())calls.put(new JSONObject());
                        JSONObject call=calls.getJSONObject(index),fn=piece.optJSONObject("function");
                        if(fn==null)continue;
                        for(String field:new String[]{"name","arguments"})
                            if(!fn.isNull(field))call.put(field,call.optString(field)+fn.getString(field));
                    }
                }
                if(delta!=null&&!delta.isNull("content")){
                    body.append(delta.getString("content"));
                    if(body.length()>131072)throw new Failure("回复过长｜请将问题分成几次提交。");
                    long now=System.nanoTime();
                    if(now-last>=40000000L||sent==0){
                        send.accept(body.substring(sent));sent=body.length();last=now;
                    }
                }
                if(!choice.isNull("finish_reason")){
                    String why=choice.getString("finish_reason");
                    if("length".equals(why))throw new Failure("回复超过长度限制｜请缩小数据范围或分批操作。");
                    if(!"stop".equals(why)&&!(agent&&"tool_calls".equals(why)&&calls.length()>0))throw new Failure("回复未完成｜请调整问题后再试。");
                    finished=true;
                }
            }
        }
        throw new Failure("连接中断｜未收到完整回复，本次没有写入。请检查网络后重试。");
    }
}
