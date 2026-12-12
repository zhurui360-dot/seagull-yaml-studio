# 🕊️ Seagull YAML Studio

mihomo / Clash.Meta 配置生成器。纯前端，打开即用，生成的 YAML 可直接交给内核运行。

多机场订阅 · 自定义节点组 · 自定义策略组 · DNS 防泄漏 · TUN 全局接管

---

## 功能

| 模块 | 说明 |
|---|---|
| **一键生成** | 只填一个订阅链接，直接产出可跑配置；provider / inline 双模式，地区组按实际节点自动裁剪 |
| 多机场订阅 | 支持 **Provider 模式**（核心自己拉取，绕过浏览器 CORS，可自动更新）与 **内联模式**（浏览器解析后写入 `proxies`） |
| 订阅格式 | Clash / mihomo YAML、JSON、base64 订阅、`ss://` `vmess://` `trojan://` `vless://` `hysteria2://` `tuic://` 分享链接 |
| 节点管理 | 逐节点启停、按来源过滤、搜索、手动粘贴导入 |
| 节点组 | 正则筛选 + 排除 + 排序，自动生成 `use + filter`（provider）或 `proxies`（内联） |
| 策略组 | select / url-test / fallback / load-balance，成员支持 `@node-groups` 占位、组嵌套、循环引用检测 |
| DNS 防泄漏 | Fake-IP + DoH 国内外分流 + `respect-rules` + `proxy-server-nameserver` + TUN 劫持 53 端口 |
| 分流规则 | 4 套预设（均衡 / 极简 / 全局 / 流媒体），可完全自定义，缺 `MATCH` 自动补 |
| 配置校验 | 组名重复、逗号、循环引用、空组、规则指向不存在的组、非法正则，全部在生成前拦下 |
| 其他 | 配置实时预览、分享链接、工程导入导出、localStorage 自动保存 |

## 快速开始

### 一键生成（新手路径，30 秒）

不想看那 8 个设置页？点右上角 **⚡ 一键生成**：

1. 粘一个机场订阅链接
2. 选拉取方式（默认 `provider`，推荐）
3. 点「下载 config.yaml」

出来就是完整可用配置：`mixed-port` / `mode` / `tun` / `dns`（防泄漏）/ 6 个地区节点组 / 12 个策略组 / 均衡规则，全部按最稳的默认值填好了。

两种拉取方式的区别：

| 方式 | 谁去拉订阅 | 生成的 YAML | 适用 |
|---|---|---|---|
| `provider` | 内核运行时自己拉 | 有 `proxy-providers`，**`proxies` 段为空** | 默认选它。不受浏览器 CORS 限制，机场换节点自动跟上 |
| `inline` | 浏览器先解析一遍 | 节点直接写进 `proxies` | 想先看到具体节点名再决定时用。跨域会被拦 |

> `provider` 模式下 YAML 里 `proxies` 是空的 —— **这是正常的**，节点由 `proxy-providers` 在运行时拉取。别以为生成失败。
>
> `inline` 模式下地区组只建"真的解析到节点"的那几个，不会硬造空组。节点名里的「剩余流量」「到期时间」「官网」这类行会被自动排除。

生成后可以点「应用到编辑器」继续微调，也可以直接下载走人。

### 在线使用

访问 GitHub Pages 地址即可，无需安装。

### 本地运行

ES Module 未使用，但 `file://` 下浏览器对部分 API 有限制，建议起个静态服务器：

```bash
python -m http.server 8080
# 打开 http://127.0.0.1:8080
```

### 部署到 GitHub Pages

仓库已包含 `.github/workflows/pages.yml`：

1. 推到 `main` 分支
2. Settings → Pages → Source 选择 **GitHub Actions**（首次 `configure-pages` 会自动尝试开启）
3. Actions 跑完即可访问 `https://<user>.github.io/<repo>/`

## 生成结果示例

```yaml
mixed-port: 7890
mode: rule
tun:
  enable: true
  stack: mixed
  dns-hijack:
    - any:53
    - tcp://any:53
dns:
  enable: true
  enhanced-mode: fake-ip
  respect-rules: true
  default-nameserver:
    - 223.5.5.5
    - 119.29.29.29
  proxy-server-nameserver:
    - https://doh.pub/dns-query
  nameserver:
    - https://doh.pub/dns-query
  nameserver-policy:
    "geosite:cn,private":
      - https://doh.pub/dns-query
    "geosite:geolocation-!cn":
      - https://dns.google/dns-query
proxy-providers:
  Airport-A:
    type: http
    url: https://sub.example.com/api/v1/client/subscribe?token=...
    interval: 3600
    path: ./providers/Airport-A.yaml
proxy-groups:
  - name: 🇭🇰 香港
    type: url-test
    use:
      - Airport-A
    filter: (?i)香港|HK
    url: https://www.gstatic.com/generate_204
    interval: 300
  - name: 🚀 节点选择
    type: select
    proxies:
      - ♻️ 自动选择
      - 🇭🇰 香港
      - DIRECT
rules:
  - GEOSITE,cn,🎯 全球直连
  - GEOIP,CN,🎯 全球直连,no-resolve
  - MATCH,🐟 漏网之鱼
```

## DNS 防泄漏做了什么

1. `enhanced-mode: fake-ip` —— 域名解析结果由内核接管，避免真实 IP 泄漏给系统解析器
2. `nameserver` 全部走 DoH，不使用运营商 DNS
3. `respect-rules: true` —— DNS 请求本身也按规则走代理
4. `proxy-server-nameserver` —— 代理服务器域名用国内 DoH 解析，防止 respect-rules 死锁
5. `default-nameserver` 只放纯 IP，用于引导解析 DoH 域名
6. TUN `dns-hijack: any:53` —— 拦截所有发往 53 端口的明文 DNS
7. `fake-ip-filter` 排除局域网 / NTP / 游戏主机 / 部分国内服务，避免误伤

## 项目结构

```
index.html                 页面骨架
assets/css/app.css         样式
assets/js/generator.js     配置生成核心（纯函数，可单测）
assets/js/subscribe.js     订阅解析（YAML / base64 / 分享链接）
assets/js/store.js         默认状态、预设、持久化、分享编码
assets/js/app.js           UI 绑定
vendor/js-yaml.min.js      YAML 解析（本地化，无 CDN 依赖）
test/run.cjs               生成器回归测试
test/quick.cjs             一键生成（applyQuickSetup）测试
test/ui.cjs                jsdom UI 冒烟测试（需要 jsdom）
```

## 测试

```bash
node test/run.cjs     # 生成器逻辑，22 条
node test/quick.cjs   # 一键生成逻辑，18 条
node test/ui.cjs      # UI 冒烟，27 条（无 jsdom 时自动 SKIP）
```

`ui.cjs` 需要 jsdom：

```bash
npm i jsdom --prefix "$TMPDIR/uitest"
node test/ui.cjs
```

> `generate()` 有 180ms 防抖，改完 state 必须等一帧再断言 YAML，否则读到上一帧 —— 这个坑踩过，测试里统一用 `settle()`。

覆盖：默认配置可解析、DNS 防泄漏字段、节点组正则筛选、provider `use+filter`、策略组展开、循环引用断开、组名特殊字符、订阅解析（YAML / base64 / vmess）、一键生成两种模式、向导完整交互、策略组 id 缺失导致编辑丢失的回归等。

## 说明

- 所有数据只存在浏览器 `localStorage`，不上传任何订阅或节点。
- 目标内核：**mihomo (Clash.Meta) 1.18+**。Clash Premium 不支持 `filter` / `use` / `rule-providers` 等特性。
- 生成的配置里 `GEOSITE` / `GEOIP` 规则需要内核的 geo 数据库，首次启动会自动下载。
