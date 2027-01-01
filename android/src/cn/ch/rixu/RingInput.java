package cn.ch.rixu;

import java.util.Arrays;

/** 每轮响铃只接受第一次变化。初始息屏或音量未变时不触发顺延。 */
final class RingInput {
    private final int[] levels;
    private boolean interactive;
    private boolean handled;

    RingInput(int[] initial,boolean awake){
        levels=initial;
        interactive=awake;
    }
    boolean volumeChanged(int[] current){
        if(handled||levels==null||Arrays.equals(levels,current))return false;
        handled=true;
        return true;
    }
    boolean screenChanged(boolean awake){
        boolean off=interactive&&!awake;
        interactive=awake;
        if(handled||!off)return false;
        handled=true;
        return true;
    }
}
