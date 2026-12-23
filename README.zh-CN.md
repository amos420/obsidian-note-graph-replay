# 图谱搜索与时间轴 · Graph Search and Timeline

[English](README.md) · **简体中文** · Obsidian 桌面版 1.8.0 及以上

**搜一个项目名，看它如何从想法变成方案。** 全文搜索会在关系图谱上高亮命中的笔记。用时间轴只回放这些笔记，再沿反向链接找到当初的会议纪要。全程可离线使用，无需 API 密钥。

[**从 Obsidian 社区安装**][directory] · [35 秒演示][demo] · [试用示例库](#示例库) · [手动安装](#手动安装)

## 安装

1. 在「设置 → 第三方插件 → 浏览」中搜索 **Graph Search and Timeline**，认准作者 **amos420**，安装并启用。
2. **默认使用英文**，与 Obsidian 的界面语言无关。打开「设置 → Graph Search and Timeline → Language」，选择「简体中文」。切回时在「界面语言」中选择 English。每个库分别记住选择。
3. 点击左侧的轨道图标，或打开命令面板搜索「图谱搜索」。英文界面运行 `Graph Search and Timeline: Search notes on the graph`。
4. 输入项目名，或用英文双引号搜索原话。点击「回放结果」按时间查看命中的笔记。双击节点即可打开原文。

原名 **Note Graph Replay（笔记图谱回放）**。已安装的用户直接更新即可，设置、快捷键和插件目录不变。演示和截图沿用旧版。从 0.2.0 升级时也会默认使用英文。

![搜索 Transformer 后，Obsidian 图谱高亮显示标题或别名匹配的 72 篇论文，旁边可查看选中笔记的链接和原文](docs/preview.png)

*在[示例库](#示例库)中搜索 `Transformer`，会找到 417 篇笔记。只搜标题或别名，就剩下图中高亮的 72 篇。*

## 能用它做什么

**只记得一句话，也能找回原文。** 在仪表盘按 `Ctrl+K`，macOS 用 `Cmd+K`。给记得的原话加上英文双引号，也可以用 `path:项目` 限定目录、`tag:会议` 限定标签，用 `-草稿` 排除关键词。命中的笔记会在图上亮起。点一条结果就能看上下文，打开原文。

**回看一个想法怎样变成方案。** 搜项目名，选择回放搜索结果，就能单独查看相关笔记。拖动时间轴，看看某一阶段写了什么。仪表盘根据文件夹和笔记之间的链接分簇，跨目录的联系也能在图上看到。

**写作时核对出处。** 点一个节点，查看哪些笔记链接到它、它又指向哪里。在原文中选中一段文字，保存摘录时会一并记录来源和行号。导出到 Obsidian Canvas 时，画布会包含当前笔记及最多 3 条入链和 3 条出链。

## 手动安装

1. [下载插件压缩包][plugin]，解压到库内的 `.obsidian/plugins/`。如果自定义过配置目录，请将路径中的 `.obsidian` 换成该目录名。
2. 确认能找到 `.obsidian/plugins/note-graph-replay/main.js`。重启 Obsidian，在「设置 → 第三方插件」中启用 **Graph Search and Timeline**。
3. 打开命令面板，搜索「打开知识库仪表盘」，英文界面选择 `Graph Search and Timeline: Open dashboard`。

插件直接读取库里的 Markdown 和已有链接。日常搜索和回放无需 API 密钥、独立数据库或其他插件。还没建立双链的笔记也能搜到。

## 隐私与文件访问

插件免费开源，无需账号，不包含广告、遥测或内置网络请求。搜索和回放在本地读取当前库的 Markdown、链接、属性和图谱颜色规则，离线也能使用。

- **本地存储**。收藏的查询、摘录和偏好设置保存在插件目录的 `data.json` 中。同步或备份配置时可能包含这个文件。搜索历史和阅读位置默认不保存。
- **可选工具**。本地索引、技能文件检测和 Vault Curate 都是可选功能。启用 Vault Curate 后，插件会把查询交给它的本地 WASM 后端。请先检查该插件自己的网络设置。复制任务会把笔记路径放入剪贴板，分享前请检查。
- **文件写入**。确认剪藏或导出画布后会新建文件。选择 `Save Markdown` 导出摘录时，文件会保存到指定位置或下载目录，可能位于库外。剪藏在本地转换粘贴的内容，不下载网页或图片。

详见[数据与安全](SECURITY.md)和[可选集成](docs/integrations.md)。

## 示例库

下载并解压 [AI Archive][vault]，在 Obsidian 中将 `AI Archive` 文件夹作为独立的库打开，再在这个库里[安装插件](#安装)。库里有 **1,517 篇公开 AI 论文的题录**和 **14,631 条样本内引用**，覆盖八个研究方向。

> [!TIP]
> 搜索前先选择 **Publication year**。这个示例库只记录了发表年份，同一年发表的论文会一起出现。

**重现页首的搜索。** 在 **All fields**（所有字段）中搜索 `Transformer`，会找到 **417 篇**，其中有些只在参考文献中提到这个词。切换到 **Title or alias**（标题或别名），点击 **回放结果（Replay results）**，只回放命中的 **72 篇**。

**谁引用了 Transformer 原论文？** 选择 **完整图谱（Full graph）** 返回全库图谱，切回 **All fields**，搜索 `"Attention Is All You Need"`，保留英文双引号。点击 **185 条**结果中排在首位的原论文。在 **直接链接（Direct links）** 中，点击左侧的 **Backlinks** 可查看引用它的 **184 篇**论文，点击右侧的 **Outgoing** 可查看它引用的 **4 篇**样本论文。

![选中 Transformer 原论文后，图中显示入链、出链，下方的 Source 面板定位到原文](docs/citation.png)

**只看一小组论文。** 在 **All fields** 中搜索 `"Attention Is All You Need" arxiv`，点击 **回放结果（Replay results）**。这组结果有 **28 篇**论文，彼此之间有 **55 条**引用。**直接链接（Direct links）** 的计数仍以全库为准。

**回放整个示例库。** 清空搜索，选择 **Publication year**，保持 **Clusters**（分簇）开启，点击 **Expand** 展开图谱，再点击 **Restart** 从头回放。

![Obsidian 时间轴按发表年回放 2012 至 2025 年的 1,517 篇论文笔记](docs/timeline.webp)

*每个点代表一篇论文。连线表示样本中现有的引用，两端都出现后才显示，无法据此判断链接的添加时间。*

数字仅适用于这批样本，选取时偏向高被引论文。[看 53 秒操作演示][guide] · [查看图谱全景](docs/papers.png) · [取样方法和引用来源](docs/ai-archive.md)

## 用在自己的库里

<details>
<summary><strong>时间轴上的日期和连线从哪里来？</strong></summary>

**Note history** 优先读取兼容的历史档案，再看 `created`、`created_at`、`date` 等笔记属性和文件名中的日期。选中笔记，点击 **Date source** 就能核对日期依据。缺日期的笔记归入 **Undated**。想看近期改过哪些笔记，可以选择 **Last modified** 按最后修改时间回放。

笔记时间轴按有记录的日期逐日推进。同一天的笔记如果有时分秒，还能按时间先后出现。想只看某个月，可以搜索 `after:2024-05-01 before:2024-06-01`，再点击 **回放结果（Replay results）**。插件没有按月分组的选项。**Publication year** 即使读到完整发表日期，也只按年份分组。

如果想按发表年看论文，先在笔记属性里填 `type: paper` 和 `publication_year: 2020`，年份换成实际发表年。按发表年回放时，如果搜索结果中有普通笔记或缺少年份的文献，仪表盘会切回库的默认时间轴。

两篇笔记都出现后，图上才会显示它们之间的连线。回放依据当前链接，无法还原链接的实际添加日期。

</details>

<details>
<summary><strong>搜索覆盖哪些内容？数据存在哪里？</strong></summary>

默认搜索本地 Markdown，包括笔记属性。例如，`path:项目 "设计评审" -草稿` 会在路径含「项目」的笔记中查找「设计评审」，排除含「草稿」的笔记。`after:2024-01-01 before:2025-01-01` 按笔记溯源日期筛选，和论文发表年分开计算。PDF 和图片里的文字不参与搜索。已有 SQLite 全文索引、社群数据或本地向量索引时，可查看[接入说明](docs/integrations.md)。

搜索、回放和收集摘录不会改写原笔记。检索历史与向量接入默认关闭。收藏的查询、摘录副本和设置保存在插件目录的 `data.json` 中，同步配置目录时也可能同步此文件。确认剪藏或导出画布后会新建文件。详见[数据与安全](SECURITY.md)。

</details>

<details>
<summary><strong>怎样随库启动、升级或卸载？</strong></summary>

在插件设置中启用 `Open on startup`。Windows 也可以将 [Open-GraphSearch.bat](extras/Open-GraphSearch.bat) 放到已注册的库根目录，双击启动。多个库同名时请用插件设置。

升级前先停用插件并备份插件目录。仅替换 `main.js`、`manifest.json`、`styles.css`、`NOTICE.txt` 和 `LICENSE`，保留已有的 `data.json` 和 `history.json`，再启用插件。卸载前请先导出需要保留的摘录。

</details>

## 帮助与开发

[反馈问题](https://github.com/amos420/obsidian-note-graph-replay/issues) · [版本记录](CHANGELOG.md) · [参与开发](CONTRIBUTING.md) · [MIT 许可](LICENSE)

反馈问题时，请附上 Obsidian 和插件版本以及复现步骤。公开提交前请用示例库或虚构笔记复现，避免上传私人内容。

[directory]: https://community.obsidian.md/plugins/note-graph-replay
[plugin]: https://github.com/amos420/obsidian-note-graph-replay/releases/download/0.2.1/note-graph-replay-0.2.1.zip
[demo]: https://github.com/amos420/obsidian-note-graph-replay/releases/download/0.1.1/demo.mp4
[guide]: https://github.com/amos420/obsidian-note-graph-replay/releases/download/0.1.1/guide.mp4
[vault]: https://github.com/amos420/obsidian-note-graph-replay/releases/download/0.1.1/ai-papers.zip
