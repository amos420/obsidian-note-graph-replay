# Note Graph Replay for Obsidian · 笔记图谱回放

[English](README.md) · **简体中文**　|　Obsidian 桌面版 1.8.0 及以上 · 插件界面为英文

**Note Graph Replay** 是一款 **Obsidian 插件**，能在动态知识图谱上直接标出全文搜索结果。搜一个项目名，按时间回放相关笔记，再沿着反向链接找到当初做决定的那份会议记录。

[**从 Obsidian 社区安装**][directory] · [安装说明](#安装) · [看 35 秒演示][demo] · [试用示例库](#示例库)

![Obsidian 动态关系图按发表年回放 2012 至 2025 年的论文，逐渐形成八个簇](docs/timeline.webp)

*上图来自 Obsidian 桌面版中的[示例库][vault]。每个点代表一篇 Markdown 笔记，连线表示笔记间的链接。*

## 能用它做什么

**只记得一句话，也能找回原文。** 在仪表盘按 `Ctrl+K`，macOS 用 `Cmd+K`。给记得的原话加上英文双引号，也可以用 `path:项目` 限定目录、`tag:会议` 限定标签，用 `-草稿` 排除关键词。命中的笔记会在图上亮起。点一条结果就能看上下文，打开原文。

**回看一个想法怎样变成方案。** 搜项目名，选择回放搜索结果，就能单独查看相关笔记。拖动时间轴，看看某一阶段写了什么。仪表盘根据文件夹和笔记之间的链接分簇，跨目录的联系也能在图上看到。

**写作时核对出处。** 点一个节点，查看哪些笔记链接到它、它又指向哪里。在原文中选中一段文字，保存摘录时会一并记录来源和行号。也可以把当前笔记和相邻笔记导出成 Obsidian Canvas 画布。

## 安装

1. 打开 [Note Graph Replay 社区插件页][directory]，点击 **Add to Obsidian**。也可以在 Obsidian 桌面版的「设置 → 第三方插件 → 浏览」中搜索 **Note Graph Replay**。
2. 点击「安装」，再点击「启用」。
3. 打开命令面板，运行 `Note Graph Replay: Open dashboard`。等 Obsidian 建完索引，搜一句自己写过的话。

**手动安装**。如果客户端暂时搜不到，可以[下载插件压缩包][plugin]，解压到库内的 `.obsidian/plugins/`，确认能找到 `.obsidian/plugins/note-graph-replay/main.js`。如果自定义过配置目录，请将路径中的 `.obsidian` 换成该目录名。重启 Obsidian，在「设置 → 第三方插件」中启用 **Note Graph Replay**。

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
> 想重现页首的动图，请按下表中的英文按钮操作。收起大图后，可以试试下面两次搜索。

| 操作 | 界面文字 |
| --- | --- |
| 按发表年回放，开启分簇 | Publication year → Clusters |
| 展开图谱，从头播放 | Expand → Restart |
| 切换搜索范围 | All fields / Title or alias |
| 回放搜索结果，返回全库 | Replay results / Full graph |
| 查看直接链接，定位原文并保存摘录 | Direct links / Source / Save |

<table>
  <tr>
    <th align="left" width="45%">输入和操作</th>
    <th align="left" width="55%">实际结果 · 点击放大</th>
  </tr>
  <tr>
    <td valign="top">
      <strong>哪些论文的标题或别名里有 Transformer？</strong>
      <pre>Transformer</pre>
      <p>搜索所有字段会找到 <strong>417 篇</strong>，其中有些只在参考文献中提到这个词。</p>
      <p>只搜标题或别名，剩下 <strong>72 篇</strong>。回放这组结果，观察哪些论文先后建立了联系。</p>
    </td>
    <td valign="top">
      <a href="docs/preview.png"><img src="docs/preview.png" alt="切换到标题或别名后，关系图高亮显示命中的 72 篇论文"></a>
      <br><sub>看这 72 篇论文分布在哪些研究方向</sub>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <strong>谁引用了 Transformer 原论文？</strong>
      <pre>"Attention Is All You Need"</pre>
      <p>返回全库图谱，搜索所有字段。保留英文双引号，打开 <strong>185 条</strong>结果中的第一条。</p>
      <p>从图中的直接链接可以看到，库中有 <strong>184 篇</strong>论文引用了它，它引用了库中的 <strong>4 篇</strong>论文。</p>
    </td>
    <td valign="top">
      <a href="docs/citation.png"><img src="docs/citation.png" alt="Attention Is All You Need 的引用关系，下方是原文定位"></a>
      <br><sub>左侧是入链，右侧是出链</sub>
    </td>
  </tr>
</table>

数字仅适用于这批样本，选取时偏向高被引论文。[看 53 秒操作演示][guide] · [查看图谱全景](docs/papers.png) · [取样方法和引用来源](docs/ai-archive.md)

## 用在自己的库里

<details>
<summary><strong>时间轴上的日期和连线从哪里来？</strong></summary>

笔记时间轴优先读取兼容的历史档案，再看 `created` 等笔记属性和文件名中的日期。选中笔记就能核对日期依据。缺日期的笔记会单独标出。想看近期改过哪些笔记，可以按修改时间回放。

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

在插件设置中启用 `Open on startup`。Windows 也可以将 [Open-NoteGraphReplay.bat](extras/Open-NoteGraphReplay.bat) 放到已注册的库根目录，双击启动。多个库同名时请用插件设置。

升级前先停用插件并备份插件目录。仅替换 `main.js`、`manifest.json`、`styles.css`、`NOTICE.txt` 和 `LICENSE`，保留已有的 `data.json` 和 `history.json`，再启用插件。卸载前请先导出需要保留的摘录。

</details>

## 帮助与开发

[反馈问题](https://github.com/amos420/obsidian-note-graph-replay/issues) · [版本记录](CHANGELOG.md) · [参与开发](CONTRIBUTING.md) · [MIT 许可](LICENSE)

反馈问题时，请附上 Obsidian 和插件版本以及复现步骤。公开提交前请用示例库或虚构笔记复现，避免上传私人内容。

[directory]: https://community.obsidian.md/plugins/note-graph-replay
[plugin]: https://github.com/amos420/obsidian-note-graph-replay/releases/download/0.1.1/note-graph-replay-0.1.1.zip
[demo]: https://github.com/amos420/obsidian-note-graph-replay/releases/download/0.1.1/demo.mp4
[guide]: https://github.com/amos420/obsidian-note-graph-replay/releases/download/0.1.1/guide.mp4
[vault]: https://github.com/amos420/obsidian-note-graph-replay/releases/download/0.1.1/ai-papers.zip
