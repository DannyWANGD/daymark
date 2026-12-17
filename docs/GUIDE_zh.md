# Daymark 中文使用与内测指南

> **欢迎加入 Daymark 内测！**  
> 这是一份 **3 分钟就能看完并上手** 的保姆级教程。Daymark 的界面刻意保持了纯英文极简杂志感，但你可以在笔记、标题和日记里**自由输入中文或中英混排**。

---

## 一、30 秒下载与第一次打开

### 1. 下载绿色便携版
前往 [**GitHub Releases**](https://github.com/DannyWANGD/daymark/releases) 下载单文件可执行程序：

- `Daymark-1.5.0-portable.exe`（Windows x64，绿色免安装，双击即用）

> **关于 Windows 安全弹窗（SmartScreen）**  
> 因为开源内测版没有购买商业代码签名证书，第一次双击 `.exe` 时 Windows Defender 可能会弹出蓝色提示框 **「Windows 已保护你的电脑」**。  
> 点击左侧的 **「更多信息 (More info)」** → 点击下方 **「仍要运行 (Run anyway)」** 即可正常启动。

### 2. 选择本地数据文件夹（Local Vault）
首次打开时，Daymark 会让你选一个本机文件夹存放数据（默认在 `文档\DaymarkVault`）：

- **第一次体验强烈推荐**：先点击 **`Explore with 14-Day Sample`**（载入 14 天示例档案），逛两分钟感受时间轴、月度 `30×24` 矩阵和复盘页长什么样。
- **准备正式记录时**：去左侧 `Settings` → `Change Folder` 新建一个干净文件夹（比如 `MyDaymarkVault`），点 **`Start Blank Archive`** 即可从零开始。

---

## 二、最舒服的一天用法：白天 3 秒顺手记 + 晚上 2 分钟收尾

Daymark **不是**让你晚上对着空白表格苦思冥想“今天都干了啥”，而是陪你在**开始做每件事的瞬间顺手记一笔**：

| 什么时候 | 怎么操作（选你最顺手的 1 种） | 为什么舒服 |
| :--- | :--- | :--- |
| **早上 / 计划安排** | 切到右侧 **`AI Plan`** 标签，用大白话告诉 AI 今天想做的事与约束，**直接一键落进左侧 `Plan` 蓝图列**；不满意随时继续对话微调 | 蓝图不污染真实记录，可随时让 AI 动态重排，自动打好主类与子类 |
| **准备开始做事** | ① 直接点左侧 `Plan` 块或 `Stream` 顶部 `Up Next` 里的 **`▶ Start`**<br>② 在任何软件里按 **`Alt + Shift + Space`** 呼出悬浮窗回车<br>③ 在右侧 `Actual` 时间轴直接**鼠标拖拽**画块 | 由你亲手启动真实计时，自动继承计划的标题、分类与子类，并自动结束上一项 |
| **工作中途有灵感 / 卡点** | 在右侧 `Stream` 顶部的 `Active` 卡片里随手敲一句回车；或点开时间块在右侧 `Inspector` 写多行 **Field Notes** | 写完 0.4 秒自动保存，**多行笔记会实时长在时间块里**（块越长显示的行数越多） |
| **离开工位忘了点结束** | 回来时点 `Active` 卡片或悬浮窗上的 **`-15m`** 按钮 | 一键“按 15 分钟前结束”，不用手动去拖拽边缘 |
| **想补录漏记的几个小时** | ① 鼠标悬停在时间轴的空白段，点 **`+ Mark gap`** 一键填满<br>② 在 **`AI Plan`** 顶部切到 **`Backfill Past`** 用大白话补录回 `Actual` | 补录零负担 |
| **晚上睡前 2 分钟** | 切到 `Review → Daily Review`，点 `+ Prompt Template` 选模板写两句，或点 **`Generate Daily Review`** 让 AI 陪你温和收尾 | 看到自己今天真实留下的痕迹，安心合上这一页 |

<p align="center">
  <img src="./assets/today-alabaster.png" alt="Today 双日时间轴与 Stream" width="100%" />
</p>

---

## 三、用上就回不去的 8 个顺手细节

1. **专注单日 `Plan | Actual` 双轨自由拖拽**：`Today` 一次只专注当下这一天，默认展开左栏 **`Plan Blueprint`（蓝图）** 与右栏 **`Actual Trace`（真实记录）**；中间分隔线与右侧边栏都可自由拖动调宽窄，双击恢复默认；按 **`[`** 还能把最左侧导航栏收成极简图标窄轨。
2. **时间块多行 Field Notes**：在 `Inspector` 写笔记时可以直接换行，时间轴里的卡片会根据时长高度自动显示 1–10+ 行，不会大片留白。
3. **右键一步改分类 & 子类**：在时间轴上**右键任意块**，不仅能切大类，下方直接展开对应**子类标签**一键点选（精准联动 `Horizons` 目标统计），还能原地改名、复制或删除。
4. **顺手粘贴截图 (`Ctrl + V`)**：选中任意时间块，直接把微信截图 / 论文图 / 实验曲线图 **`Ctrl + V`** 粘贴进去，图片保存在本地 `media/` 目录，并在 `Chronicle → Gallery` 汇成照片墙。
5. **系统托盘常驻 & 跨午夜自动切日**：点右上角关闭会静默收到右下角托盘（右键托盘就能看到当前正在做什么并一键 `Finish`）；过夜不关软件，第二天醒来自动步入新的一天。
6. **浅色 / 暖暮深色 + 3 套字体一键切换**：按 **`D`** 切换暖白纸感（Alabaster）与不刺眼的暖暮深色（Warm Dusk）；点顶栏 **`T`** 图标循环切换 3 套离线字体方案。
7. **月度 `30×24` & 年历画册**：去 `Chronicle` 切换 `Week` / `Month · 30×24h` / `Year Atlas`，一眼看清整个月的睡眠、专注与出行节奏；点击顶部某个分类标签可高亮聚焦。
8. **随时按 `?` 查看内嵌指南**：软件内随时按 **`?`**（或点左下角 `?` 图标）就能调出快速上手卡与全部快捷键。

<p align="center">
  <img src="./assets/chronicle-month.png" alt="Chronicle 月度 30x24 视图" width="100%" />
</p>

---

## 四、可选：3 分钟接入 DeepSeek AI 伙伴

> **先说清楚**：AI 功能**完全可选、默认关闭**。不配任何 API Key，Daymark 也能 100% 离线使用全部记录、图表、目标与导出功能。你的 API Key 只保存在自己电脑的 `config/settings.json` 中，不会上传到任何第三方服务器。

如果你希望在复盘时获得**不干瘪的陪伴、跨学科趣味冷知识、人物故事与阅读推荐**，可以这样配置 DeepSeek：

1. 前往 [DeepSeek 开放平台](https://platform.deepseek.com/) 注册并创建一个 API Key（充几块钱能用很久）。
2. 在 Daymark 左侧进入 **`Settings`**，滑到 **`Optional AI Reflection (BYOK)`**：
   - 打开 **Enable AI** 开关
   - **Provider** 选择 **`DeepSeek (V3 / R1)`**（Endpoint 会自动填为 `https://api.deepseek.com/v1`，Model 默认 `deepseek-chat` 即可）
   - 把你的 `sk-...` 粘贴进 **API Key**
3. 点击 **`Test Connection`**，看到绿色 `Connected` 即配置成功（内置遵循 Windows 系统代理/VPN，无需额外折腾）。

**开启后你能用到 5 个 AI 能力：**
- **Daily / Weekly / Monthly Review**（`Review` 页面）：三档独立存档的双栏复盘图书馆，每次附带 `CURIOSITY · RABBIT HOLE`、`TRUE STORY`、`BOOK`、`ESSAY` 灵感卡片。
- **Ask Archive**（`Review → Ask Archive`）：用中英文向你的历史记录提问（例如“最近两周什么时刻最让我精力恢复？”）。
- **AI Plan 对话式日程规划与微调**（`Today → AI Plan`）：根据你的精力峰值、现有记录与约束，一键把完整计划排进 `Plan` 轨，不满意直接继续对话微调；顶部切到 `Backfill Past` 还可补录过去的遗漏时间。
- **AI Title**（`Today` 标题旁）：一键为今天起一句安静有质感的英文标题。

<p align="center">
  <img src="./assets/review-studio.png" alt="Review 复盘工作室" width="100%" />
</p>

---

## 五、分类定制、目标跟踪与多设备同步

- **按自己的生活改分类**：去 **`Categories`** 页面可以随时改名、换矿物色、增删子类；我们也内置了一套为科研/学习/生活平衡设计的预设（`Research & Lab`、`Study & Reading`、`Rest & Recharge`、`Experiences & Outings`、`Unwind & Culture`、`Life & Admin`），随时可自由增删。
- **用 `Horizons` 追踪具体小方向**：比如只追踪“独立阅读”或“某门课/实验”，而不混入其他学习时间，直接绑定到具体的**子类**（还可叠加关键词如 `ROS2`）。
- **如何多电脑同步与备份**：Daymark 的所有数据都在你选的 `DaymarkVault` 文件夹里。只要把这个文件夹建在 **OneDrive / iCloud / 坚果云 / Syncthing** 同步目录下，就能天然实现免费云备份与多端同步；也可以随时去 **`Categories → Export Local Archive`** 一键导出可打印的精美年鉴（HTML → 浏览器打印存 PDF）、Markdown 日记或 CSV 表格。

---

## 六、常用快捷键速查

| 快捷键 | 功能 | 快捷键 | 功能 |
| :--- | :--- | :--- | :--- |
| **`Alt + Shift + Space`** | 全局呼出悬浮 Quick Trace | **`Ctrl + P`** | 打开全局命令与搜索面板 |
| **`1` – `6`** | 切换 6 个主页面 | **`[`** | 折叠 / 展开左侧导航栏 |
| **`←` / `→`** | 在 `Today` 切换前一天 / 后一天 | **`T`** | 一键回到今天 |
| **`S`** | 显示 / 隐藏 `Plan vs. Actual` 计划轨 | **`D`** | 切换浅色 / 暖暮深色主题 |
| **`双击时间块`** | 原地重命名 | **`右键时间块`** | 快捷切主类、子类、复制、删除 |
| **`Alt + 拖拽`** | 复制时间块到新时段 | **`Del` / `Backspace`** | 删除选中时间块（带撤销按钮） |
| **`Ctrl + Z` / `Y`** | 撤销 / 重做 | **`Ctrl + V`** | 给选中时间块粘贴本地截图 |
| **`?`** | 打开软件内 Quick Guide | **`Ctrl + K`** | 软件内打开 Quick Trace |

---

## 七、内测反馈邀请 🙏

如果你在试用过程中有任何想法，哪怕只是一个“感觉这里有点别扭”的瞬间，都非常欢迎告诉我！特别是以下 3 个观察点：

1. **前 1 分钟体感**：第一次打开后，不反复翻教程能不能顺利记下第一条时间块？
2. **白天顺手度**：用上 2–3 天后，哪个操作让你觉得多点了一下、有点打断心流？
3. **屏幕显示**：在你的显示器分辨率与 Windows 缩放比例（100% / 125% / 150%）下，文字、时间轴和深浅色模式是否清晰舒适？

可以直接微信/私信发给我，或在 [**GitHub Issues**](https://github.com/DannyWANGD/daymark/issues/new/choose) 提交反馈（反馈时请顺手附上 `Settings` 顶部显示的版本号，例如 `v1.4.0`）。感谢你陪 Daymark 一起打磨！
