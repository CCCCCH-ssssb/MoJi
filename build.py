"""Usage: python3 build.py /path/to/sdk /private/signing /output/MoMoJiJi-v1.10.0.apk
SDK directory: android.jar plus Android build-tools/aapt2, zipalign and lib/*.jar.
Signing folder must be private. Creation requires --init and must only happen once.
"""
import argparse
from pathlib import Path
import os, secrets, subprocess, tempfile, zipfile, shutil

ROOT = Path(__file__).resolve().parent
def build():
    p=argparse.ArgumentParser()
    p.add_argument('sdk',type=Path)
    p.add_argument('signing',type=Path)
    p.add_argument('output',type=Path)
    p.add_argument('--init',action='store_true')
    args=p.parse_args()
    sdk=args.sdk.resolve()
    keys=args.signing.resolve()
    jar=sdk/'android.jar'
    store=keys/'rixu.p12'
    passfile=keys/'private.txt'
    def run(*cmd):
        subprocess.run([str(a) for a in cmd],check=True)
    if args.init:
        keys.mkdir(mode=0o700,exist_ok=False)
        passfile.write_text(secrets.token_urlsafe(32),encoding='ascii')
        passfile.chmod(0o600)
        run('keytool','-genkeypair','-keystore',store,'-storetype','PKCS12','-alias','rixu',
            '-keyalg','RSA','-keysize','3072','-validity','20000','-dname','CN=CH Rixu Local',
            '-storepass:file',passfile)
        store.chmod(0o600)
    if not passfile.exists() or not store.exists():
        raise SystemExit('No release key. Do not generate a new one to update an existing installation.')
    with tempfile.TemporaryDirectory() as tmp:
        tmp=Path(tmp)
        gen=tmp/'gen'
        classes=tmp/'classes'
        gen.mkdir()
        classes.mkdir()
        src=ROOT/'android'
        apk=tmp/'unsigned.apk'
        run(sdk/'aapt2','compile','--dir',src/'res','-o',tmp/'res.zip')
        run(sdk/'aapt2','link','-o',apk,'-I',jar,'--manifest',src/'AndroidManifest.xml',
            '-A',ROOT/'web','--java',gen,tmp/'res.zip')
        compiler=['javac'] if shutil.which('javac') else ['java','-m','jdk.compiler/com.sun.tools.javac.Main']
        run(*compiler,'-encoding','UTF-8','-source','8','-target','8','-classpath',jar,
            '-d',classes,*sorted(src.rglob('*.java')),*gen.rglob('*.java'))
        run('java','-cp',sdk/'lib/d8.jar','com.android.tools.r8.D8','--release','--lib',jar,
            '--min-api','26','--output',tmp,*sorted(classes.rglob('*.class')))
        with zipfile.ZipFile(apk,'a',zipfile.ZIP_DEFLATED) as z:
            z.write(tmp/'classes.dex','classes.dex')
        run(sdk/'zipalign','-f','4',apk,tmp/'aligned.apk')
        signer=['java','-jar',sdk/'lib/apksigner.jar']
        run(*signer,'sign','--ks',store,'--ks-pass','file:'+str(passfile),'--ks-key-alias','rixu',
            '--v4-signing-enabled','false','--out',args.output,tmp/'aligned.apk')
        run(*signer,'verify','--verbose','--print-certs',args.output)
        run(sdk/'zipalign','-c','4',args.output)
if __name__=='__main__':
    build()
