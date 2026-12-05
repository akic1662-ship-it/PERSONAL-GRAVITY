> 历史设计记录。当前产品统一使用 [Atlas V4 的 21 题系统](atlas/README.md)。

# PERSONAL GRAVITY · 配对 V1 上线说明

## 规则复核

互补模型版本为 `1.1`。单看七维百分比分得远，无法判断双方的差异能否提供支持。新版分别计算 A→B 和 B→A。对每个方向检查三个条件。

1. 接受方曾把同一维度选为理想方向或优先方向，分别贡献需求权重 0.65 和 0.35。
2. 提供方的近期投入是该维度时，投入权重为 1。只有优先选择是该维度时，权重为 0.65。缺少两者时为 0。
3. 同一维度的分布优势须大于 5 个百分点。从 5 到 30 个百分点线性增长，此后封顶。

每个方向按维度累加三项权重的乘积，两个方向平均后换算为 0–100。页面只解释得分大于零的支持方向，区分互补线索与单纯差异。四项指标保留独立展示，综合指数仍沿用既定加权。已有配对在读取时用脱敏快照呈现新版指标，原记录 ID、完成时间和保存内容保留。

## 接口权限

| 操作 | 公开邀请 ID | A 管理凭证 | B 参与凭证 |
| --- | --- | --- | --- |
| `GET /api/invitations/:id` 读取邀请 | 可以 | 不需要凭证 | 不需要凭证 |
| `GET /api/invitations/:id/participants` 查看列表 | 401 | 本邀请允许 | 403 |
| `POST /api/invitations/:id/close` 关闭邀请 | 401 | 本邀请允许 | 403 |
| `DELETE /api/invitations/:id/participants/:relationshipId` 删除指定记录 | 401 | 本邀请允许 | 403 |
| `POST /api/invitations/:id/participant` 加入 | 需要参与凭证及主动授权 | 拒绝作为参与者 | 允许创建或重试自己的记录 |
| `GET /api/invitations/:id/participant` 读取自己的记录 | 401 | 拒绝作为参与者 | 只可读取自己 |
| `DELETE /api/invitations/:id/participant` 撤销自己的授权 | 401 | 拒绝作为参与者 | 只可撤销自己 |

关闭邀请只拒绝新参与者，已有参与者仍可查看或撤销自己。A 删除和 B 撤销都会持久化最小撤销标记并清除关联记录中的昵称、脱敏画像、关系 ID、指数和时间。A 的可见页面每 8 秒刷新，回到页面时也刷新，撤销的条目及本机收藏随之移除。B 的个人画像保留在本机。已下载或发送的海报不会从对方设备收回。

邀请 ID 随机生成，与两种 Bearer 凭证分开。服务端只存凭证摘要。去重适用于同一邀请、同一个本机参与凭证，换浏览器后无法做跨设备身份去重。

## 单实例 HTTPS 部署

目标是一台 Linux 主机上的 Node 24+，带持久私有卷和可信 HTTPS 证书。使用 [systemd 服务](../deploy/personal-gravity.service) 与 [环境模板](../deploy/pairing.env.example)。服务的独占文件锁拒绝同一存储目录上的第二个实例。不要再启动其他进程写入该目录。

1. 在发布机运行 `npm ci`、`npm test`、`npm run test:pairing` 和 `npm run build:api`。把 `dist-server/shareServer.js` 与 `deploy/pairing_backup.py` 对应安装到 `/opt/personal-gravity`，安装文件给服务用户读权限。运行时不需要 Vite 或开发依赖。
2. 建立专用系统用户与组 `personal-gravity`，将持久卷挂到 `/var/lib/personal-gravity`。目录为 0700，数据文件为 0600。把已签发的 TLS 证书和私钥放到模板所需位置，让服务组只读访问。续期后重启 API 以加载新证书。
3. 将模板复制为 `/etc/personal-gravity/pairing.env`，`PAIRING_WEB_ORIGIN` 填完整 HTTPS Origin，包括协议和主机，省略仓库路径。现有 Pages 地址的 Origin 为 `https://akic1662-ship-it.github.io`。GitHub Pages 的同一主机下不同路径共享浏览器 Origin。若需要把本机管理凭证与其他应用隔离，应为此站点配置专用前端域名，并同步更新 CORS。
4. 安装服务及两个备份 unit，执行 `systemctl daemon-reload`，然后启用并启动 `personal-gravity.service` 和 `personal-gravity-backup.timer`。用可信 TLS 客户端检查 `/api/health`。API 默认每 IP 每分钟 180 次、全局 2400 次，使用实际 TLS 对端 IP，超限返回 429 和 `Retry-After`。服务没有请求头、请求体或 Bearer 访问日志。若额外配置日志采集，保留启动、退出和聚合错误信息即可。
5. 把已验证的 API HTTPS Origin 写入 GitHub 仓库变量 `PAIRING_API_ORIGIN`，触发 Pages 工作流。静态站点只发布前端构建目录，API 文件、私钥、私有数据与备份不进入静态目录。

示例使用 Node 直连 TLS 及 443，生产模式要求证书、精确的 CORS Origin 和三个不同的绝对数据路径。首次上线还需运营方提供域名、证书、持久磁盘和私有备份目的地。当前仓库没有这些生产资源。

## 备份和恢复

[备份工具](../deploy/pairing_backup.py) 按模板路径打包配对数据和撤销台账。每日定时器写入独立的 0700 本机备份目录，备份包使用 0600。生产环境应把包和**最新完整撤销台账**复制到受访问控制、加密且独立于 API 数据盘的目的地。不要用旧备份里的台账覆盖更新的台账。保留期应包含删除后的旧快照清理。Legacy `shares.json` 的备份另行管理，配对恢复工具的范围只包括配对。

- 本机备份使用 `python3 deploy/pairing_backup.py backup /var/lib/personal-gravity /var/lib/personal-gravity-backups`。
- 恢复使用 `python3 deploy/pairing_backup.py restore <旧备份.zip> <全新恢复目录> <最新权威撤销台账>`。程序拒绝覆盖已有目录，读不到权威台账也会停止。若历史上从未删除或撤销，需由操作者确认后提供内容为 `{}` 的台账。
- 恢复过程先应用撤销台账，再写出脱敏后的配对文件。恢复数据中的旧邀请默认全部关闭，防止灾备回滚重新开放已停用的链接。已有合法管理或参与凭证仍可查看保留的记录。
- 先以隔离实例核验恢复结果，再停止生产服务，由操作者把配置指向已核验的新目录。保留现有数据作回滚。由于服务锁位于 systemd 的 StateDirectory，同一部署仍只运行一个进程。缺少最新撤销台账时，暂停恢复到公开服务。

## 验证

- `npm test` 56 项通过，覆盖原题库、评分、画像及配对规则。
- `npm run test:pairing` 启动真实 Node HTTPS 子进程并校验证书，验证了精确 CORS、角色隔离、48 个并发提交产生 24 条独立记录、重复请求幂等、关闭后撤销、A 删除、重启后持久化、使用旧快照和最新台账恢复、拒绝覆盖、速率限制及 Bearer 不出现在日志。
- 浏览器验证用隔离的 A、B 和第二位参与者会话。Web Share 的文件传递和点击激活通过浏览器测试替身验证，系统原生分享面板未在手机上实测。
- A→B→A 流程已实测完成：同一链接接收两人，B 拒绝时没有提交，授权后刷新恢复且不重复，A 列表自动同步。A 关闭链接后，B 仍可撤销，自身个人画像保留，A 的配对和收藏条目移除。另验证 A 删除第二位参与者和访客收到已关闭提示。
