# 构建与发布 MoJi

应用使用 Android WebView。`web/` 是界面与业务逻辑，`android/` 负责本地存储、系统提醒、私密笔记和网络接口。应用包名为 `cn.ch.rixu`，最低版本为 Android 8.0。

## 本地构建

以下命令在仓库根目录执行。准备 Linux、Python 3、JDK 17、Android SDK Platform 35 和 Build Tools 35.0.0，并将 `ANDROID_HOME` 指向 SDK。构建脚本需要将工具和 `android.jar` 放在同一目录：

```bash
tools_dir=$(mktemp -d)
cp -a "$ANDROID_HOME/build-tools/35.0.0/." "$tools_dir/"
cp "$ANDROID_HOME/platforms/android-35/android.jar" "$tools_dir/"
```

首次构建个人版本时，指定一个**尚不存在**且位于仓库外的签名目录：

```bash
python3 build.py "$tools_dir" "$HOME/.moji-signing" ../MoJi.apk --init
```

更新时继续使用同一个签名目录，去掉 `--init`：

```bash
python3 build.py "$tools_dir" "$HOME/.moji-signing" ../MoJi.apk
```

请在本地妥善备份签名目录。自行生成的签名不能直接覆盖安装 GitHub Release 版本。

## 测试

使用 Node.js 20 或更新版本：

```bash
npm install --no-save --package-lock=false jsdom@26
node tests/history.cjs
node tests/interaction.cjs
```

## 版本发布

1. 在 `main` 维护源码，更新 `android/AndroidManifest.xml` 的版本名并递增版本号。
2. 执行测试，用原签名构建并核对 APK。签名材料、个人备份和 API Key 均不提交。
3. 为对应的源码提交打 `vX.Y.Z` 标签，在 GitHub Releases 发布更新说明和签名 APK。APK 只作为 Release 附件。
