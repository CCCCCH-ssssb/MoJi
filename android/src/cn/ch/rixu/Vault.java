package cn.ch.rixu;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import java.security.KeyStore;
import java.util.Arrays;
import java.nio.charset.StandardCharsets;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;

final class Vault {
    private static synchronized SecretKey key(String purpose,boolean create) throws Exception {
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        boolean note=purpose.startsWith("note:");
        String alias="cn.ch.rixu."+(note?"private-notes":purpose.startsWith("v2:")?"private-v2":purpose)+".1";
        if(ks.containsAlias(alias))return (SecretKey)ks.getKey(alias,null);
        if(!create)throw new java.io.IOException("Missing device key");
        KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        KeyGenParameterSpec.Builder spec=new KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE);
        if(note){
            spec.setUserAuthenticationRequired(true);
            if(android.os.Build.VERSION.SDK_INT>=30)spec.setUserAuthenticationParameters(30,KeyProperties.AUTH_BIOMETRIC_STRONG|KeyProperties.AUTH_DEVICE_CREDENTIAL);
            else spec.setUserAuthenticationValidityDurationSeconds(30);
        }
        gen.init(spec.build());
        return gen.generateKey();
    }
    static byte[] seal(String purpose,byte[] input) throws Exception{
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,key(purpose,true));
        cipher.updateAAD(purpose.getBytes(StandardCharsets.UTF_8));
        byte[] iv=cipher.getIV(), body=cipher.doFinal(input);
        if(iv.length!=12)throw new java.io.IOException();
        byte[] result=new byte[13+body.length];result[0]=1;
        System.arraycopy(iv,0,result,1,12);
        System.arraycopy(body,0,result,13,body.length);
        return result;
    }
    static byte[] open(String purpose,byte[] input) throws Exception{
        if(input.length<29||input[0]!=1)throw new java.io.IOException();
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,key(purpose,false),new GCMParameterSpec(128,Arrays.copyOfRange(input,1,13)));
        cipher.updateAAD(purpose.getBytes(StandardCharsets.UTF_8));
        return cipher.doFinal(input,13,input.length-13);
    }
}
