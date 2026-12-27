# MoJi · 磨磨唧记

这个项目是一个纯vibe的记录app。

给总想「等会儿再记」的自己做的。把今天要做的事排进日历，顺手记笔开销、打个卡，月底再看看时间和钱都花在哪儿了。

[下载 Android 安装包](https://github.com/CCCCCH-ssssb/MoJi/releases/latest) · [历史版本](https://github.com/CCCCCH-ssssb/MoJi/releases) · [本地构建](docs/BUILD.md)

> **[仅限非商业使用](LICENSE.md)** · 可以学习、自用、修改和免费分享。严禁任何形式的商用，包括广告变现、收费服务、商业集成和企业内部业务使用。再分发须遵守许可条款。

## 功能预览

| 任务与日历 | 支出趋势 |
| :---: | :---: |
| <img src="docs/screenshots/tasks.png" alt="今日任务与月目标进度" width="300"> | <img src="docs/screenshots/money.png" alt="按类别堆叠的支出趋势和区间明细" width="300"> |
| **习惯与健康** | **打卡热力图** |
| <img src="docs/screenshots/health.png" alt="饮食、运动、睡眠和习惯记录" width="300"> | <img src="docs/screenshots/heat.png" alt="点击小方块查看每天的阅读时长" width="300"> |

截图使用示例数据。还可以写笔记、设目标、做月度 / 季度 / 年度复盘，或接入 DeepSeek、OpenAI 辅助录入。

## 安装与数据

Android 8.0 及以上。下载 Release 中的 APK 安装。升级前建议导出备份，直接覆盖安装即可。

日常记录保存在手机本地。JSON 用于备份和恢复，CSV 用于分析。私密笔记的密钥绑定原设备，换机或卸载前请先解密并导出。AI 和邮件提醒按需配置。
