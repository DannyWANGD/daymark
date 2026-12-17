<div align="center">

<img src="./build/icon.png" alt="Daymark Emblem" width="76" height="76" />

# Daymark

**Quiet markers of a life in motion.**

*一款 100% 本地优先、纯英文瑞士杂志审美、专为 Windows 打造的每小时人生记录工具。*

<p>
  <a href="https://github.com/DannyWANGD/daymark/releases">
    <img src="https://img.shields.io/github/v/release/DannyWANGD/daymark?include_prereleases&style=flat-square&color=B85D3B&label=立即下载" alt="Latest Release" />
  </a>
  <a href="https://github.com/DannyWANGD/daymark/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/DannyWANGD/daymark/ci.yml?style=flat-square&color=5C7C66&label=CI" alt="CI Status" />
  </a>
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-4F6D8A?style=flat-square" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/平台-Windows%20x64-7C6482?style=flat-square" alt="Windows x64" />
  <img src="https://img.shields.io/badge/存储-100%25%20本地%20JSON-A8884E?style=flat-square" alt="100% Local JSON" />
</p>

<p>
  <a href="./README.md">English</a> ·
  <strong>简体中文</strong> ·
  <a href="./docs/GUIDE_zh.md">📘 3 分钟内测与使用教程（推荐先看）</a> ·
  <a href="https://github.com/DannyWANGD/daymark/releases">⬇️ 下载绿色便携版 .exe</a>
</p>

</div>

---

<p align="center">
  <img src="./docs/assets/today-alabaster.png" alt="Daymark 浅色模式 Alabaster" width="100%" />
</p>

<p align="center">
  <img src="./docs/assets/today-warm-dusk.png" alt="Daymark 深色模式 Warm Dusk" width="100%" />
</p>

---

## 为什么做 Daymark？

市面上大多数时间管理工具，要么像冰冷的企业考勤表，用刺眼的红色警告制造焦虑；要么把你的日记锁死在云端订阅库里。

**Daymark** 受到 **FluxTime 3.0** 的轻盈流式记录与生物学家 **柳比歇夫** 56 年时间统计法的启发，希望用克制、温暖的出版物美学，陪你记录每一天、每一个小时的痕迹：

- **体面而非内耗**：没有刺耳的催促和打分。即使状态低迷，打开时间轴看到自己散过步、读过几页书、认真坐下来推进过一个小问题，都是向前的实证。
- **100% 本地所有权**：每一天都以明文 JSON（`days/YYYY/MM/YYYY-MM-DD.json`）保存在你自己选择的本地文件夹，零云端、零账号、零遥测，可一键导出为 **可打印纪念年鉴（HTML → PDF）**、**Markdown** 或 **CSV**。
- **纯英文离线高质感排版**：内置离线字体组合（默认 **Editorial Journal**：`Newsreader` + `Manrope` + `IBM Plex Mono`，同时完美兼容中文笔记显示），提供 **Alabaster 暖白纸感** 与 **Warm Dusk 暖暮深色** 双主题。
- **为“白天边工作边记”打磨**：支持全局快捷键 **`Alt+Shift+Space`** 随手记录、一键开工 Horizon、工作中途追加多行 Field Notes、离开忘了停一键 `-15m` 修正，以及常驻 Windows 系统托盘。

---

## 核心界面一览

### 1. 三档尺度 `Chronicle`：周 · 月（`30×24h`）· 年度画册

<p align="center">
  <img src="./docs/assets/chronicle-month.png" alt="Chronicle 月度 30x24 视图" width="100%" />
</p>

- **Week (`7×24h`)**：一周作息与专注节奏横向对照。
- **Month (`30×24h`)**：宽幅可读的月度 24 小时色带，支持按分类聚焦高亮与点击直跳当天。
- **Year Atlas**：12 个月迷你日历热力图 + 全年各月堆叠对比，点击任意月份直接钻取至该月细节；同时内置 **照片回忆廊（Gallery）** 与全文检索。

### 2. 独立归档的 `Review & Reflection Studio`

<p align="center">
  <img src="./docs/assets/review-studio.png" alt="Review 复盘工作室" width="100%" />
</p>

- **每日复盘 / 每周复盘 / 每月复盘彻底独立存储与检索**：均采用左侧搜索目录 + 右侧杂志展开的双栏图书馆布局。
- **可选接入 DeepSeek / Ollama / OpenAI / Gemini**（默认完全关闭，零后台联网）：告别干巴巴的“睡了 X 小时、学了 Y 小时”，为你提供**跨学科趣味冷知识（Curiosity Rabbit Hole）、人物真实短故事、好书/长文推荐**与温和的能量审计。
- 无需手动打分，根据分类自动生成 **24 小时昼夜能量曲线** 与 **30 天 7 日移动平均趋势线**。

---

## 立即体验（内测绿色版）

1. 前往 [**GitHub Releases**](https://github.com/DannyWANGD/daymark/releases) 下载单文件便携版 **`Daymark-1.5.0-portable.exe`**。
2. 双击直接运行，无需安装。
   > 若 Windows 弹出蓝色的“已保护你的电脑”提示（因开源测试版未购买商业签名证书），点击 **「更多信息」→「仍要运行」** 即可。
3. 👉 第一次打开不知道怎么用？强烈推荐先花 2 分钟看 [**📘 中文内测与使用指南 (`docs/GUIDE_zh.md`)**](./docs/GUIDE_zh.md)。

---

## 参与贡献与协议

- 详细更新日志：[CHANGELOG.md](./CHANGELOG.md)
- 产品路线图：[ROADMAP.md](./ROADMAP.md)
- 内测反馈 / 提 Bug：[GitHub Issues](https://github.com/DannyWANGD/daymark/issues/new/choose)
- 开源协议：[MIT License](./LICENSE)
