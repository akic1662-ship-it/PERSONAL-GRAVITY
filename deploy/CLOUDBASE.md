# PERSONAL GRAVITY · CloudBase 后端

## 当前状态

- 国内站 / 上海：`eniaui-d3gnq236m526c2046`，现有个人版套餐。
- PostgreSQL 私有表与 RPC 的迁移已应用：`20261205093000_pairing_private_store`。
- 已验证 `anon`、`authenticated` 无表读取权限，`anon` 无 RPC 执行权限。
- 专用运行密钥名称：`personal-gravity-pairing-api`，仅用于后端。
- HTTP 函数 `personal-gravity-api` 已部署，状态 Active，HTTPS `/api/health` 返回 200。
- 真实 PostgreSQL SDK 读取，以及 A→B/C→A 同意授权、并发参与、重复提交、关闭邀请、撤销与列表同步均已通过。
- 已验证函数重新部署后记录仍存在；合成测试邀请已撤销，公开读取返回 404。
- Vercel 使用仓库 `vercel.json` 的 `/api/:path*` 同源转发到上海 CloudBase；正式发布与站点检查随本次提交记录。没有改动题库、评分、UI、宇宙渲染或邀请协议。

## 数据模型和权限

`public.pg_pairing_invitations` 每份邀请一行：

- `id`：原公开 invitationId；
- `revision`：原子写入版本；
- `payload.rows`：现有脱敏邀请快照、管理凭证哈希、参与者凭证哈希、已授权关系数据；
- `payload.removals`：不可重放的撤销/删除墓碑；
- `updated_at`：数据库更新时间。

原始答案不上传。数据库无客户端策略：浏览器角色不能读取或写入；只有后端 `service_role` 可操作。后端继续执行原有 Bearer 能力凭证检查。运行密钥绝不可放入 `VITE_*`、公开环境配置、客户端或 Git。

`pg_pairing_cas` 通过 `WHERE revision = expected_revision` 原子更新。并发失败会重新读取状态并重新校验权限、关闭状态和墓碑后重试，最多 64 次；极端竞争时返回 503，客户端可用原参与者凭证重试。每份邀请单独竞争，不同邀请不共用全局 JSON 文件。此布局会随单份邀请的参与者数量增长；如未来需要高并发大规模邀请，应拆分参与者表并保留事务权限检查。

B 撤销与 A 删除会在同一次原子提交中移除对应昵称、快照和关系结果，仅保留哈希墓碑。A 撤销整份邀请后，邀请者与参与者画像全部移除。A 关闭邀请只阻止新参与者，B 仍可撤销。

## 构建、部署

```sh
npm ci
npm run build:cloudbase
# 按环境迁移记录核实，不重复或覆盖现有表
 tcb db pg migration up --dry-run
```

`cloudbaserc.json` 是无密钥配置，HTTP 9000、`/healthz`、Nodejs20.19（已核实当前环境函数后端为 SCF）。SDK 内联为 CommonJS，避免 CLI 自动排除 node_modules 导致运行时缺包。包中不含前端素材、字体和 Shader。`scf_bootstrap` 使用对应 Node20 解释器。

实际部署使用 Git 忽略的 `cloudbaserc.production.local.json`，从无密钥配置复制，安全注入专用 `CLOUDBASE_APIKEY`。不可打印或提交配置内容。云端若已有函数，先读取并安全合并全部环境变量后再部署，不能全量覆盖遗失已有密钥。

```sh
tcb fn deploy personal-gravity-api --httpFn --runtime Nodejs20.19 \
  --install-dependency false --config-file cloudbaserc.production.local.json
```

已完成部署与实际 API 验证。发布后删除本地私有配置。单实例上限设置尚未成功（见下），不能宣称此项已完成。

## 上线剩余检查

1. Cloud 网络允许 `scf.tencentcloudapi.com`、`eniaui-d3gnq236m526c2046.api.tcloudbasegateway.com`、`eniaui-d3gnq236m526c2046-1308309903.ap-shanghai.app.tcloudbase.com`；若平台上传返回额外的 COS 域名，按实际错误仅增加所需主机。
2. **待平台处理：单实例上限尚未生效。** `PutReservedConcurrencyConfig` 两次返回 `FailedOperation.UpdateFunctionConfiguration`，请求 ID：`d1f3e2d0-7a94-4d34-8643-7a21a19977bd`、`085f784a-3da8-4a29-881f-1926c2c3e179`。当前单实例内并发数 20 已回读确认，不等于最大实例 1；没有启用常驻预置并发。需在 SCF 控制台确认并设置最大独占配额，或向腾讯云提交以上请求 ID 处理。数据库 CAS 本身允许多个实例安全工作，但不应据此声称已限制实例数。
3. 已复用环境系统 HTTPS 服务域名；系统域名不能直接编辑，在默认 `domain: "*"` 的 `/api` 路由上配置 `WEB_SCF` 和完整路径透传；不开 CloudBase 用户登录要求（应用已有独立能力凭证）；不开数据库公开访问。仅暴露业务 API。
4. HTTPS 在网关终止；应用仅接受 `x-forwarded-proto: https` 的业务请求。健康检查返回固定 `{status:'ok'}`。必须验证网关的可信转发头。
5. 应用精确 CORS：`https://personal-gravity-weld.vercel.app`。网关不得添加重复或通配 CORS 头；同源 Vercel `/api` 代理可避免跨站浏览器请求。原始客户端仍须满足应用能力权限。
6. 应用每地址每分钟 180 次、全局 2400 次（每实例计数）；网关已设全局 100 QPS、每客户端 IP 5 QPS（平台全局 QPS 最小值为 100）。禁止记录 Authorization、完整请求头、`x-cloudbase-context` 或环境密钥。
7. SDK 真实读取和写入验证通过后，再连接 Vercel。保持 API 根路径 `/api/invitations`，不修改邀请 URL 或分享协议。
8. 上线合成数据验证：A 创建 → B/C 并发参与 → 重复提交 ID 一致 → A 独立列表 → 关闭后拒绝新参与者 → B 撤销 → A 列表移除 → 实例重启后数据存在；最后撤销合成邀请，不触碰真实用户。

## 备份、恢复和密钥轮换

数据库备份须在 CloudBase PostgreSQL 控制台确认实际保留周期和恢复能力；当前 CLI `db pg` 不提供备份子命令，不要使用 MySQL/NoSQL 的备份命令冒充 PG 备份。

恢复到新实例/隔离表，不覆盖生产表。先导出最新 `payload.removals`，恢复历史数据后合并最新撤销墓碑，并移除对应关系数据；整份邀请的 `id:*` 墓碑必须阻止整份历史邀请恢复。否则旧备份可能恢复已撤销的授权。核验权限、记录数和撤销状态后才切换。数据库运维备份中历史副本的保留和到期删除遵循实际云备份策略，不将在线删除描述成已立即抹除全部备份。

密钥所有者为本站维护者：在环境 API Key 列表找到 `personal-gravity-pairing-api`，创建替代专用密钥，安全合并云函数全部环境变量后重新部署，验证数据库操作，再撤销旧 KeyId。不要从本机登录缓存复制临时凭证。临时部署配置需以 0600 保存，交付完成后删除本地明文副本。

## 验证记录

已通过：前端构建、API 构建、完整 Atlas 测试、原有生产配对测试和 Render 兼容测试、CloudBase 48 次并发 / 24 位参与者 CAS 测试、异步 HTTP 响应及权限错误测试、后端 TypeScript 检查、git diff 空白检查。

已完成云端：SDK 网关读取、HTTP 函数启动、HTTPS 健康检查、两位参与者同时提交、重复提交身份稳定、主动同意、私有列表权限、关闭邀请与撤销同步、精确 CORS；网关路由和限流已回读验证。

仍需处理：单实例上限、云端备份恢复演练。不得将本地仓库恢复测试声称为真实云端备份恢复验证。

## 双站并存：Vercel + CloudBase 静态托管

保留 Vercel 正式网址 `https://personal-gravity-weld.vercel.app/` 及其 `/api` 同源代理。
新增静态站点地址为 `https://eniaui-d3gnq236m526c2046-1308309903.tcloudbaseapp.com/`，上传完成并验证前不得声称已可使用。
默认静态域名受平台开发测试用途限制，不能据此承诺国内所有网络均可访问或保证生产稳定性。

构建命令：

```sh
npm run build:cloudbase:web
# 上传前先检查已有文件，保留不属于本项目的内容，不批量清空桶
 tcb hosting list -e eniaui-d3gnq236m526c2046 --json
 tcb hosting deploy ./dist-cloudbase -e eniaui-d3gnq236m526c2046 --json
```

独立输出 `dist-cloudbase` 内的前端使用现有上海 HTTPS API 根域名，不依赖 Vercel 转发。Vercel 的正常构建未设置该变量，继续走同源 `/api`。
后端主来源 `PAIRING_WEB_ORIGIN` 保留 Vercel，新增 `PAIRING_ADDITIONAL_WEB_ORIGINS` 为静态站点精确 HTTPS origin；可逗号分隔多个精确来源，不允许通配或路径。请求响应只返回当前匹配的单个 origin，伪造后缀来源会被拒绝。

两个站点共用配对数据库，但浏览器本地答题、画像和能力凭证按 origin 隔离；在一个域名创建的邀请，默认分享链接仍使用那个域名。不要自动跨域传送管理凭证。
CloudBase 静态托管目前采用 CLI 手动发布；Git 推送仍自动更新 Vercel，不能声称 CloudBase 前端也会同步自动部署。

### 2026-12-05 静态站点发布验证

CloudBase 前端已实际部署：`https://eniaui-d3gnq236m526c2046-1308309903.tcloudbaseapp.com/`。
本次 `hosting deploy --safe --verify` 上传 19 个文件，成功 19、失败 0，远端校验通过；首页 HTTP 200 / `text/html`，公开 JS、CSS 与本地构建逐字节一致，JS 使用上海 API 根地址。
以新站点 origin 执行真实配对 API 流程通过：主动同意、两位参与者并发、重复提交、管理列表权限、关闭邀请、B 撤销及 A 列表同步。
Vercel 站点继续保留，`/api/health` 返回 200。CloudBase 默认域名仍只作为开发测试入口，不据此承诺国内所有网络可达。
上传所需 COS 实际主机为 `ece6-static-eniaui-d3gnq236m526c2046-1308309903.cos.ap-shanghai.tencentcos.cn`。
