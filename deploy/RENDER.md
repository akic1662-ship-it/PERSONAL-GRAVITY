# Vercel 前端 + Render 托管后端

当前前端：`https://personal-gravity-weld.vercel.app`。

本方案保留现有 Node API、单进程 JSON 私有存储和邀请权限协议。无需购买或维护 VPS，也无需自行配置证书。

## 费用与开通

Render 持久磁盘需要付费服务。参考 Starter 服务约 US$7/月，1 GB 磁盘约 US$0.25/月；税费、额外流量和平台实际报价以开通页面为准。

仓库中的 `render.yaml` **只是待部署配置，不会自动购买资源**。在 Render 中审核费用后再手动创建服务。不要改成不带磁盘的 Free 实例。

官方资料：[持久磁盘](https://render.com/docs/disks)、[Web Services](https://render.com/docs/web-services)、[托管 TLS](https://render.com/docs/tls)、[价格](https://render.com/pricing)。

## 创建后端

1. 用 GitHub 登录 https://dashboard.render.com/ ，授权本仓库。
2. 选择 New → Blueprint，选择 `akic1662-ship-it/PERSONAL-GRAVITY`、`main` 和根目录 `render.yaml`。
3. 核对服务 `personal-gravity-api`，单实例，Starter，Singapore，1 GB 磁盘挂载到 `/var/data`。
4. 核对允许来源精确为 `https://personal-gravity-weld.vercel.app`，不带结尾 `/`。
5. 确认平台显示的费用后创建服务。后台自动执行 `npm ci --include=dev && npm run build:api`，然后 `npm run start:api`。
6. 复制 Render 生成的实际 HTTPS 地址，访问其 `/healthz`，应返回 `{"status":"ok"}`。

平台自动提供 `PORT`、`RENDER=true`、`RENDER_EXTERNAL_URL`。不要自己填这些平台标识，不要填旧 VPS 的证书和私钥路径。

Render 在边缘终止 TLS，经私有上游连接向应用转发 HTTP。API 仅在显式 `SHARE_TLS_TERMINATION=render` 且 Render HTTPS 环境有效时启用该模式；业务请求要求 `X-Forwarded-Proto: https`。健康检查只返回存活状态，不公开数据。原直接 HTTPS 部署仍要求证书与私钥。

## 连接 Vercel

在 Vercel 项目 Settings → Environment Variables 中添加：

```
VITE_PAIRING_API_ORIGIN=Render 实际生成的 HTTPS 根地址
```

只勾选 Production，然后重新部署 Production。这里填写根地址，不加 `/api`，不要填示例地址。客户端会自行拼接 `/api/invitations`。

Preview 域名不在后端来源允许列表中，不能用来验证正式配对；用固定正式前端域名验证。

## 数据、备份与恢复

- 邀请和参与者：`/var/data/pairing.json`。
- 撤销索引：`/var/data/pairing.json.removals`。
- 旧版分享存储路径：`/var/data/shares.json`，旧分享 API 继续返回失效。
- 仅 `/var/data` 为持久盘，不得把数据放到仓库或 `/tmp`，不得增加静态文件服务公开此目录。
- 保持 1 个实例；不启用集群和多进程。Render 带磁盘服务本身不支持多实例扩容。
- Render 的磁盘快照每日生成，按其现行文档保留七天。快照恢复会回滚整个盘；恢复前须保留最新撤销索引，沿用 `deploy/pairing_backup.py` 的撤销合并恢复方式，不得把已撤销关系恢复成可见数据。生产恢复应先在空白私有目录验证。
- 不在日志中记录请求头、Bearer 凭证或画像正文。

## 上线验证

用两个独立浏览器，验证创建邀请、B 授权配对、A 看到记录、复用同一链接多人参与、刷新不重复、关闭邀请、B 撤销及 A 同步移除；在 Render 重启服务后确认仍可读取未删除的记录。

本地验证：`npm run test:pairing` 包含原 HTTPS/权限/并发/备份测试，以及 Render 代理模式与重启持久化测试。实际 Render 创建和支付尚需在用户账号中完成。
