# USB 真机只读快照。先取证，不启动应用，不在手机上创建文件，不导出原始日志。
param([string]$AdbPath = (Join-Path $PSScriptRoot '..\build\usb-debug\platform-tools\adb.exe'))
$ErrorActionPreference = 'Stop'
if (!$env:ADB_USB_LEGACY) { $env:ADB_USB_LEGACY = '1' }
if (-not (Test-Path -LiteralPath $AdbPath)) {
    $AdbPath = (Get-Command adb.exe).Source
}

# 仅允许唯一的 USB 设备，避免读错设备。输出限定在调度、进程与播放状态。
if ((& $AdbPath -d get-state) -ne 'device') { throw '请连接手机并授权 USB 调试。' }
$package = 'cn.ch.rixu'
$info = & $AdbPath -d shell dumpsys package $package
$uidLine = $info | Select-String '^\s*(appId|userId)=(\d+)' | Select-Object -First 1
if (-not $uidLine) { throw '未找到正式版应用的用户编号。' }
$appUid = $uidLine.Matches[0].Groups[2].Value
$version = [regex]::Match(($info -join ' '), 'versionName=([\d.]+)').Groups[1].Value
$alarms = & $AdbPath -d shell dumpsys alarm
if ($LASTEXITCODE -ne 0 -or !$alarms) { throw '无法读取系统闹钟，不能判断是否已登记。' }
$services = & $AdbPath -d shell dumpsys activity services $package
$audio = & $AdbPath -d shell dumpsys audio
$process = & $AdbPath -d shell pidof $package
$time = & $AdbPath -d shell date
$uptime = [regex]::Match((& $AdbPath -d shell cat /proc/uptime), '^\d+').Value
$notification = [regex]::Match(($info -join ' '), 'android.permission.POST_NOTIFICATIONS: granted=(true|false)').Groups[1].Value
$idle = [regex]::Match((& $AdbPath -d shell dumpsys deviceidle get deep | Out-String).Trim(), '^[A-Z_]+$').Value
$bucket = [regex]::Match((& $AdbPath -d shell am get-standby-bucket $package | Out-String).Trim(), '^\d+$').Value
"MoJi $version · $time"
"开机秒数=$uptime  通知授权=$notification  深度待机=$idle  应用待机分组=$bucket"
"进程存在=$([bool]$process)  响铃服务=$([bool]($services -match 'ServiceRecord.*AlarmSound'))  闹钟播放=$([bool]($audio -match ('u/pid:'+$appUid+'/.*state:started.*USAGE_ALARM')))"

# 区分当前队列和历史取消项，不把快照里的 BELL 计作待响闹钟。
$count = 0
foreach ($line in $alarms) {
    if ($line -match 'RTC_WAKEUP #.*origWhen (\d+).*?windowLength (\d+).*?action cn\.ch\.rixu\.(BELL|BACKUP|FIRE)\b') {
        $due = [DateTimeOffset]::FromUnixTimeMilliseconds([long]$Matches[1]).ToOffset([TimeSpan]::FromHours(8))
        "北京时间 $($due.ToString('MM-dd HH:mm:ss'))  $($Matches[3])  窗口 $($Matches[2]) ms"
        $count++
    }
}
if (!$count) { '未匹配到待触发项，需结合系统输出格式和本机诊断判断。' }
foreach ($operation in 'SCHEDULE_EXACT_ALARM','RUN_ANY_IN_BACKGROUND','USE_FULL_SCREEN_INTENT') {
    $result = & $AdbPath -d shell cmd appops get $package $operation
    $mode = [regex]::Match(($result -join ' '), ':\s*(allow|deny|ignore|default|foreground)\b')
    "$operation = $(if ($mode.Success) {$mode.Groups[1].Value} else {'unknown'})"
}

# 只列出应用进程和前台服务的时间、事件类别，不保留 Activity 参数或其他应用信息。
$events = & $AdbPath -d logcat -b events -d -v time -s am_proc_start am_proc_died am_kill am_crash am_anr am_foreground_service_start am_foreground_service_stop
foreach ($line in $events) {
    if ($line -match 'cn\.ch\.rixu\b' -and $line -match '^(\d\d-\d\d \d\d:\d\d:\d\d).*?(am_\w+)') {
        $stamp = $Matches[1]
        $event = $Matches[2]
        $kind = if ($line -match 'AlarmSound') {'响铃服务'} elseif ($line -match 'broadcast') {'广播'} elseif ($line -match 'ReminderCheck') {'复核'} else {''}
        "$stamp  $event  $kind"
    }
}
