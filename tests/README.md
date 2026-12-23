# Kit 本地验收 · 2026-12-24

七个独立检出目录放在同一父目录中。站点本身不需要构建、Node 或服务端逻辑。测试文件不被页面引用。

1. 在 `modb-api.github.io` 下运行 `python3 tests/preview.py`。它只监听 127.0.0.1:4312，只读取七库的静态文件，不挂载其他工作区；未参与开发的 19 个入口仍指向线上。
2. 在同目录另开终端，使用可加载 Playwright 1.66.1 的 Node 环境运行 `node tests/kit.cjs`，默认使用本机 Chrome。若无依赖，可在单独临时目录安装 `playwright@1.66.1` 并用 `NODE_PATH` 指向该目录的 `node_modules`。测试不访问模型接口，拦截了出站更新请求。
3. `KIT_SHOTS` 可指向一个已有的本地目录以记录截图，`KIT_CODE` 可另存四种语言的三个协议样本供语法检查。不要把私有配置或实际密钥放进测试目录。

[配置中心](screenshots/setup.png) · [Claude Code](screenshots/claude.png) · [离线诊断](screenshots/diagnosis.png) · [换模试算](screenshots/switching.png)

`links.js` 是各库独立静态副本；模型生成器和配置工具的 `models.js`，预算和换模的 `prices.js`、报价加载逻辑也各自独立；月用量试算控件仅在月预算页使用。更新时按各库单独审核发布。静态数据不表示实时授权，UI 字段提示不表示可直接导入。测试仅到主站链接，不触发注册或写入真实统计。

## 发布检查（Python 3.9+，只读）

- `python3 tests/release.py baseline`：检查当前线上聚合站点地图及列出的所有页面，不假定新版本已发布。
- `python3 tests/release.py candidate`：核对本地 7 份站点地图的覆盖关系、21 个候选页面及静态资源、首页到全部变更页的可达性和 19 个未改动的线上页面。不会访问主站或带来源参数的链接。
- `python3 tests/release.py live`：发布后额外逐字节比对线上 21 个变更页面及脚本、样式、站点地图和文本索引。CDN 仍返回旧版本时应停止后续提交。校验不等于已提交或收录。

第二轮验收包括：10 个客户端的 12 条协议路径逐一进入代码生成器、4 种代码下载、25 组离线错误、整额预算与极小单价、工作日用量、首月迁移费用及双模型价格历史。浏览器测试不读取真实密钥。
